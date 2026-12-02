/**
 * Limited-use abilities of a stat block (Legendary Resistance, X/Day, Recharge) for the encounter runner.
 *
 * RULES (Monster Manual 2024, "How to Use a Monster", "Limited Usage", Docs L569-576):
 *  - X/Day: the part can be used X times and the monster must finish a Long Rest to regain expended uses.
 *  - Recharge X-Y: usable once; at the start of each of the monster's turns roll 1d6, and on a result within X-Y
 *    the use is regained (it also recharges on a Short or Long Rest).
 *  - Recharge after a Short or Long Rest: usable once, then a Short or Long Rest is needed. No stat block in
 *    monsters.json prints this form, so it is not parsed; the DM can note it on the card.
 * Nothing here rolls: the caller passes the die result or an RNG.
 */
import type { DmCombatAbility, DmMonsterEntry } from '../types/dm';
import type { MmFeature } from '../data/monster-manual-2024';

export interface ParsedUses {
  max: number;
  /** The count "in Lair", when the text prints one. */
  lair?: number;
}

export interface ParsedRecharge {
  /** The X of "Recharge X-Y". */
  min: number;
  max: number;
  /** As printed, e.g. "5-6" or "6". */
  text: string;
}

/** "3/Day, or 4/Day in Lair" -> {max 3, lair 4}; "1/Day; Requires Soul Bag" -> {max 1}. Undefined when not an X/Day form. */
export function parseUses(text: string): ParsedUses | undefined {
  const m = /^\s*(\d+)\s*\/\s*Day(?:\s*,?\s*or\s*(\d+)\s*\/\s*Day\s+in\s+(?:its\s+)?Lair)?\b/i.exec(text);
  if (!m) return undefined;
  const max = Number(m[1]);
  if (!Number.isInteger(max) || max < 1 || max > 99) return undefined;
  const lair = m[2] === undefined ? undefined : Number(m[2]);
  return lair !== undefined && lair >= 1 && lair <= 99 && lair !== max ? { max, lair } : { max };
}

/** "5-6" (or "Recharge 5-6", en dash allowed) -> {min 5, max 6}; "6" -> {min 6, max 6}. A d6 range only. */
export function parseRecharge(text: string): ParsedRecharge | undefined {
  const m = /^\s*(?:Recharge\s+)?([1-6])\s*(?:[-\u2013\u2014]\s*([1-6]))?\s*$/i.exec(text);
  if (!m) return undefined;
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  if (max < min) return undefined;
  return { min, max, text: `${min}-${max}` };
}

/** Whether a d6 result recharges an ability whose range starts at `min` (MM 2024: a roll within X-Y). */
export function rechargeSucceeds(roll: number, min: number, max = 6): boolean {
  return roll >= min && roll <= max;
}

function usesAbility(id: string, name: string, u: ParsedUses): DmCombatAbility {
  return { id, name, kind: 'uses', max: u.max, used: 0, ...(u.lair !== undefined ? { maxLair: u.lair } : {}) };
}

function rechargeAbility(id: string, name: string, r: ParsedRecharge): DmCombatAbility {
  return { id, name, kind: 'recharge', max: 1, used: 0, rechargeText: r.text, rechargeMin: r.min, available: true };
}

/** Abilities of a built-in creature, from the `uses` and `recharge` fields of each feature. */
export function abilitiesFromFeatures(features: readonly MmFeature[]): DmCombatAbility[] {
  const out: DmCombatAbility[] = [];
  for (const f of features) {
    const name = f.name.slice(0, 80);
    const u = f.uses !== undefined ? parseUses(f.uses) : undefined;
    if (u) out.push(usesAbility(`a${out.length + 1}`, name, u));
    const r = f.recharge !== undefined ? parseRecharge(f.recharge) : undefined;
    if (r) out.push(rechargeAbility(`a${out.length + 1}`, name, r));
  }
  return out;
}

/**
 * Abilities from library or custom entries. The usage is read from the last parenthesis of the entry name
 * ("Legendary Resistance (3/Day, or 4/Day in Lair)", "Fire Breath (Recharge 5-6)"); anything else in the
 * parenthesis is ignored. This is how a custom monster marks a limited-use part.
 */
export function abilitiesFromEntries(entries: readonly DmMonsterEntry[]): DmCombatAbility[] {
  const out: DmCombatAbility[] = [];
  for (const e of entries) {
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(e.name);
    if (!m) continue;
    const name = m[1].trim().slice(0, 80);
    if (name === '') continue;
    for (const part of m[2].split(';')) {
      const u = parseUses(part);
      if (u) out.push(usesAbility(`a${out.length + 1}`, name, u));
      const r = /recharge/i.test(part) ? parseRecharge(part.trim()) : undefined;
      if (r) out.push(rechargeAbility(`a${out.length + 1}`, name, r));
    }
  }
  return out;
}

/** The number of uses an X/Day ability has right now: the in-lair count while the creature is in its lair. */
export function abilityMax(a: DmCombatAbility, inLair: boolean): number {
  return inLair && a.maxLair !== undefined ? a.maxLair : a.max;
}

/** How many uses are left (X/Day) or whether it is ready (Recharge). */
export function abilityReady(a: DmCombatAbility, inLair: boolean): boolean {
  return a.kind === 'recharge' ? a.available !== false : a.used < abilityMax(a, inLair);
}
