import type { Character } from '../types/character';

/**
 * Names the kind of change between two character snapshots so the shell can
 * show an "Undo" toast after the changes that are easy to mis-tap on a phone
 * (UX report P9): Hit Points, spell slots, resources, conditions and rests.
 *
 * Presentation only, no game mechanics. Returns `null` for every other edit
 * (names, notes, inventory, ...) so the shell does not show a toast for them.
 */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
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

  if (parts.length === 0) return null;
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} changed`;
}