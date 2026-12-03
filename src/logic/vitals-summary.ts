/**
 * Vitals bar summary (UX report P5, P13). Presentation only: it gathers figures that the logic layer already
 * computes (Hit Points, Temp HP, spell slots, Concentration) into one shape and one screen-reader sentence.
 * No rule lives here.
 */
import type { Character } from '../types/character';
import { getSpell } from '../data/spells';
import { effectiveHp, effectiveTempHp, hitPointMaxOf } from './hit-points-state';
import { pactSlots, slotLevels } from './spell-slot-spend';

export interface SlotGroup {
  /** Visible name, "Level 1" or "Pact Magic (level N)". */
  label: string;
  /** Unspent slots. */
  remaining: number;
  max: number;
}

export interface VitalsSummary {
  hp: number | undefined;
  max: number | undefined;
  temp: number;
  /** Spell slot groups that have at least one slot (Pact Magic last). */
  slots: SlotGroup[];
  /** The spell being concentrated on, if any. */
  concentrationName: string | undefined;
}

export function vitalsSummary(character: Character): VitalsSummary {
  const slots: SlotGroup[] = slotLevels(character).map((s) => ({
    label: `Level ${s.level}`,
    remaining: Math.max(0, s.max - s.expended),
    max: s.max,
  }));
  const pact = pactSlots(character);
  if (pact) {
    slots.push({
      label: `Pact Magic (level ${pact.slotLevel})`,
      remaining: Math.max(0, pact.max - pact.expended),
      max: pact.max,
    });
  }
  const concentrating = character.concentration;
  return {
    hp: effectiveHp(character),
    max: hitPointMaxOf(character),
    temp: effectiveTempHp(character),
    slots,
    concentrationName: concentrating ? (getSpell(concentrating.spellId)?.name ?? concentrating.spellId) : undefined,
  };
}
