import type { Character } from '../types/character';
import { effectiveHp, effectiveTempHp } from './hit-points-state';

/**
 * Names the kind of change between two character snapshots so the shell can
 * show an "Undo" toast after the changes that are easy to mis-tap on a phone
 * (UX report P9): Hit Points, spell slots, resources, conditions and rests, and (UX report P16, P17)
 * coins and items added or used.
 *
 * Presentation only, no game mechanics. Returns `null` for every other edit
 * (names, notes, removing an item, ...) so the shell does not show a toast for them.
 */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * True when an item was added, or a stack got smaller (Use, UX report P17). Removing an item is not listed:
 * the Inventory page has its own Undo toast for that.
 */
function inventoryGainedOrUsed(prev: Character, next: Character): boolean {
  const before = new Map((prev.inventory ?? []).map((i) => [i.id, i.quantity]));
  return (next.inventory ?? []).some((i) => {
    const was = before.get(i.id);
    return was === undefined || i.quantity < was;
  });
}
/** "Hit points 44 to 35", "Temp HP 5" or both joined by a comma; null when the numbers cannot be shown (no maximum). */
function describeHitPointChange(prev: Character, next: Character): string | null {
  const hpBefore = effectiveHp(prev);
  const hpAfter = effectiveHp(next);
  const tempBefore = effectiveTempHp(prev);
  const tempAfter = effectiveTempHp(next);
  const pieces: string[] = [];
  if (hpBefore !== undefined && hpAfter !== undefined && hpBefore !== hpAfter) pieces.push(`Hit points ${hpBefore} to ${hpAfter}`);
  if (tempBefore !== tempAfter) pieces.push(`Temp HP ${tempAfter}`);
  return pieces.length > 0 ? pieces.join(', ') : null;
}
export function describeUndoableChange(prev: Character, next: Character): string | null {
  if (prev.lastLongRestAt !== next.lastLongRestAt && next.lastLongRestAt !== undefined) {
    return 'Long rest taken';
  }

  const parts: string[] = [];
  if (
    prev.currentHp !== next.currentHp ||
    prev.tempHp !== next.tempHp ||
    !same(prev.deathSaves, next.deathSaves)
  ) {
    parts.push('hit points');
  }
  if (
    !same(prev.spellcasting?.slotsExpended, next.spellcasting?.slotsExpended) ||
    prev.spellcasting?.pactSlotsExpended !== next.spellcasting?.pactSlotsExpended
  ) {
    parts.push('spell slots');
  }
  if (!same(prev.resourcesSpent, next.resourcesSpent)) parts.push('resources');
  if (prev.hitDiceSpent !== next.hitDiceSpent) parts.push('Hit Dice');
  if (!same(prev.conditions, next.conditions) || prev.exhaustionLevel !== next.exhaustionLevel) {
    parts.push('conditions');
  }

  if (!same(prev.coins, next.coins)) parts.push('coins');
  if (inventoryGainedOrUsed(prev, next)) parts.push('inventory');
  if (parts.length === 0) return null;
  // Audit I-3: a plain Hit Point or Temp HP edit says what changed ("Hit points 44 to 35", "Temp HP 5"). Anything mixed stays generic.
  if (parts.length === 1 && parts[0] === 'hit points') {
    const specific = describeHitPointChange(prev, next);
    if (specific) return specific;
  }
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} changed`;
}