/**
 * Spell damage dice for the "Roll damage" button after a cast (player UX report O32).
 *
 * Reads only src/data/spell-damage.ts, which holds what the PHB 2024 spell text states (dice, type, the
 * extra dice per slot level above the spell's level, and the cantrip tiers at character levels 5, 11 and
 * 17). Spells that are not in that data, or whose scaling cannot be applied without a guess, return null
 * and get no button. Nothing is applied to hit points or targets; the player reads the result.
 *
 * Rules: PHB 2024 "Spell Descriptions": each spell's "Using a Higher-Level Spell Slot" and "Cantrip
 * Upgrade" text (Docs/PlayersHandbook.md); PHB 2024 "Spellcasting" (cantrip tiers use character level).
 */
import { SPELL_DAMAGE, SPELL_DAMAGE_UNPARSED } from '../data/spell-damage';
import type { DamageType } from '../data/damage-types';
import { getSpell } from '../data/spells';
import type { Breakdown } from './breakdown';
import { rollDice } from './dice';
import type { RNG } from './random';
export interface DamagePart {
  /** Where these dice come from, e.g. 'Base' or 'Higher-level slot (level 5) x2'. */
  label: string;
  dice: string;
}
export interface DamageHitPlan {
  type: DamageType;
  /** Each source of dice, for the breakdown tooltip. */
  parts: DamagePart[];
  /** The dice to roll after merging parts with the same die size, e.g. ['10d6']. */
  dice: string[];
  /** Fixed amount added once, e.g. the +1 in Magic Missile's 1d4+1. */
  flat: number;
  /** Display text, e.g. '10d6 Fire' or '1d4+1 Force'. */
  text: string;
}
export interface SpellDamagePlan {
  spellId: string;
  spellName: string;
  hits: DamageHitPlan[];
  /** All hits as one line, e.g. '2d10 Bludgeoning + 5d6 Cold'. */
  text: string;
  cite: string;
}
const DICE_TERM = /^(\d+)d(\d+)(?:\+(\d+))?$/;
function parseTerm(term: string): { count: number; sides: number; flat: number } | null {
  const m = DICE_TERM.exec(term);
  return m ? { count: Number(m[1]), sides: Number(m[2]), flat: m[3] ? Number(m[3]) : 0 } : null;
}
/** Merge parts that share a die size; the order of first appearance is kept. */
function mergeParts(parts: DamagePart[]): { dice: string[]; flat: number } | null {
  const counts = new Map<number, number>();
  let flat = 0;
  for (const part of parts) {
    const t = parseTerm(part.dice);
    if (!t) return null;
    counts.set(t.sides, (counts.get(t.sides) ?? 0) + t.count);
    flat += t.flat;
  }
  return { dice: [...counts].map(([sides, count]) => `${count}d${sides}`), flat };
}
/** Add `steps` copies of `extra` (e.g. '1d6') to a hit's parts. */
function scaled(extra: string, steps: number): string {
  const t = parseTerm(extra);
  return t ? `${t.count * steps}d${t.sides}` : extra;
}
/**
 * The dice a spell deals when cast with a slot of `slotLevel` (ignored for a cantrip) by a character of
 * `characterLevel`. Null when the spell has no extractable damage or scaling that cannot be placed.
 */
export function damageDiceFor(spellId: string, slotLevel: number, characterLevel: number): SpellDamagePlan | null {
  const spell = getSpell(spellId);
  const data = SPELL_DAMAGE[spellId];
  if (!spell || !data) return null;
  const hits: DamageHitPlan[] = [];
  for (const hit of data.hits) {
    const parts: DamagePart[] = [{ label: 'Base', dice: hit.dice }];
    if (spell.level > 0 && data.upcast && slotLevel >= data.upcast.fromLevel) {
      const target = data.upcast.type ?? (data.hits.length === 1 ? hit.type : undefined);
      if (target === undefined) return null;
      if (target === hit.type) {
        const steps = slotLevel - data.upcast.fromLevel + 1;
        parts.push({
          label: `Level ${slotLevel} slot (+${data.upcast.perSlotLevel} x${steps})`,
          dice: scaled(data.upcast.perSlotLevel, steps),
        });
      }
    }
    if (spell.level === 0 && data.cantripScaling) {
      if (data.hits.length > 1) return null;
      const steps = data.cantripScaling.atLevels.filter((l) => characterLevel >= l).length;
      if (steps > 0) {
        parts.push({
          label: `Cantrip upgrade, level ${characterLevel} (+${data.cantripScaling.dicePerStep} x${steps})`,
          dice: scaled(data.cantripScaling.dicePerStep, steps),
        });
      }
    }
    const merged = mergeParts(parts);
    if (!merged) return null;
    const text = `${merged.dice.join(' + ')}${merged.flat > 0 ? `+${merged.flat}` : ''} ${hit.type}`;
    hits.push({ type: hit.type, parts, dice: merged.dice, flat: merged.flat, text });
  }
  return {
    spellId,
    spellName: spell.name,
    hits,
    text: hits.map((h) => h.text).join(' + '),
    cite: data.cite,
  };
}
/** True when the spell has damage data the roller can use (not absent, not in the unparsed list). */
export function hasSpellDamage(spellId: string): boolean {
  return spellId in SPELL_DAMAGE && !SPELL_DAMAGE_UNPARSED.some((u) => u.spellId === spellId);
}
export interface RolledHit {
  type: DamageType;
  /** The dice faces, or empty when the player typed the dice total from physical dice. */
  rolls: number[];
  /** Sum of the dice, before the fixed amount. */
  diceTotal: number;
  flat: number;
  total: number;
}
export interface RolledSpellDamage {
  hits: RolledHit[];
  /** Sum of every die rolled, before fixed amounts. */
  diceTotal: number;
  total: number;
  /** One row per damage type, for the breakdown tooltip. */
  breakdown: Breakdown;
  /** One line for the roll history, e.g. '10d6 Fire: 4 + 2 + ... = 35'. */
  detail: string;
}
/** One hit's result: the faces rolled, or only the dice total when typed from physical dice. */
export interface HitDice {
  rolls?: number[];
  diceTotal: number;
}
/** Build the roll record from the dice of each hit, in plan order (app-rolled faces or typed totals). */
export function resolveSpellDamage(plan: SpellDamagePlan, dice: HitDice[]): RolledSpellDamage {
  const hits: RolledHit[] = plan.hits.map((h, i) => {
    const d = dice[i] ?? { diceTotal: 0 };
    return { type: h.type, rolls: d.rolls ?? [], diceTotal: d.diceTotal, flat: h.flat, total: d.diceTotal + h.flat };
  });
  const components = plan.hits.map((h, i) => {
    const sources = h.parts.map((p) => `${p.label} ${p.dice}`).join(' + ');
    const faces = hits[i].rolls.length > 0 ? `rolled ${hits[i].rolls.join(' + ')}` : `dice total ${hits[i].diceTotal}`;
    const fixed = h.flat !== 0 ? ` + fixed ${h.flat}` : '';
    return { label: `${h.type}: ${sources} (${faces}${fixed})`, value: hits[i].total };
  });
  const total = hits.reduce((sum, h) => sum + h.total, 0);
  const diceTotal = hits.reduce((sum, h) => sum + h.diceTotal, 0);
  const detail = plan.hits
    .map((h, i) => {
      const faces = hits[i].rolls.length > 0 ? `${hits[i].rolls.join(' + ')}${h.flat ? ` +${h.flat}` : ''}` : `${hits[i].diceTotal}${h.flat ? ` +${h.flat}` : ''}`;
      return `${h.text}: ${faces} = ${hits[i].total}`;
    })
    .join('; ');
  return { hits, diceTotal, total, breakdown: { total, components }, detail };
}
/** Roll every die in the plan with the injected RNG. */
export function rollSpellDamage(plan: SpellDamagePlan, rng: RNG): RolledSpellDamage {
  const dice = plan.hits.map((h) => {
    const rolls = h.dice.flatMap((d) => rollDice(d, rng).rolls);
    return { rolls, diceTotal: rolls.reduce((a, b) => a + b, 0) };
  });
  return resolveSpellDamage(plan, dice);
}