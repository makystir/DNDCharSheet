/**
 * A sidekick as an encounter combatant (opt-in: Optional rules > Sidekicks).
 *
 * Tasha's 2020 (5e, 2014 rules) ch.4 "Sidekicks" (Docs/TashasCauldronOfEverything.md L6917-6970): a creature of
 * CR 1/2 or lower gains levels in the Expert, Spellcaster or Warrior class; its starting level is the group's average
 * level; its Hit Point maximum grows by a rolled Hit Die plus its Constitution modifier per level gained; at 0 Hit
 * Points it makes Death Saving Throws like a player character; each rise of its proficiency bonus adds 1 to every
 * attack's to-hit and every DC in its stat block. The rule pieces are the player-side ones in logic/sidekick.ts.
 *
 * What the combatant holds: the base stat block's Armor Class and Initiative, the Hit Point maximum the DM types
 * (as the player's sheet does: the book has the Hit Dice rolled, so no total is assumed), Death Saving Throws on,
 * no XP (the book counts a sidekick as a character, not a foe), and a note listing the attack and DC adjustments and
 * the class features by level. Ability Score Improvements and class features that change numbers are not applied
 * (the book leaves those choices to the DM or players).
 */
import type { DmCombatant } from '../types/dm';
import type { CreatureStatBlock } from '../data/creatures';
import type { SidekickClassId } from '../data/sidekicks';
import { getSidekickClass } from '../data/sidekicks';
import { combatantFromCreature } from './dm-encounter';
import { adjustStatBlockNumbers, sidekickEligibility, sidekickFeaturesAtLevel, sidekickProficiencyBonus, sidekickStatAdjustment } from './sidekick';

export interface SidekickCombatantInput {
  creature: CreatureStatBlock;
  classId: SidekickClassId;
  level: number;
  /** Hit Point maximum the DM typed (printed HP plus the Hit Dice rolled for levels gained). */
  hpMax: number;
  /** Optional name (default "<creature>, <Class> <level>"). */
  name?: string;
}

export function sidekickCombatantNote(creature: CreatureStatBlock, classId: SidekickClassId, level: number): string {
  const lines: string[] = [];
  const adj = sidekickStatAdjustment(creature, classId, level);
  lines.push(`Proficiency bonus +${sidekickProficiencyBonus(classId, level)} (${getSidekickClass(classId).name} table).`);
  if (adj && adj.delta !== 0) {
    lines.push(`Add ${adj.delta > 0 ? '+' : ''}${adj.delta} to every attack's to-hit and every DC in the stat block:`);
    for (const e of adjustStatBlockNumbers(creature, adj.delta)) {
      lines.push(`  ${e.name}: ${e.kind === 'attack' ? `+${e.printed} to hit becomes +${e.adjusted}` : `DC ${e.printed} becomes DC ${e.adjusted}`}`);
    }
  }
  const features = sidekickFeaturesAtLevel(classId, level).map((f) => `${f.name} (level ${f.level})`);
  if (features.length > 0) lines.push(`Class features: ${features.join(', ')}.`);
  lines.push("Tasha's Cauldron of Everything, \"Sidekicks\". Ability Score Improvements and feature choices are not applied.");
  return lines.join('\n');
}

/** The combatant, or an error when the creature cannot be a sidekick of that class or has no fixed numbers. */
export function combatantFromSidekick(input: SidekickCombatantInput, id: string): { ok: true; combatant: DmCombatant } | { ok: false; error: string } {
  const elig = sidekickEligibility(input.creature, input.classId);
  if (!elig.eligible) return { ok: false, error: elig.reasons.join(' ') || `${input.creature.name} cannot be this sidekick.` };
  const level = Math.min(20, Math.max(1, Math.trunc(input.level) || 1));
  const cls = getSidekickClass(input.classId);
  const name = (input.name ?? '').trim().slice(0, 80) || `${input.creature.name}, ${cls.name} ${level}`;
  const base = combatantFromCreature(input.creature, id, name);
  if (!base) return { ok: false, error: `${input.creature.name} has no fixed Armor Class or Hit Points.` };
  const hp = Math.min(999, Math.max(1, Math.trunc(input.hpMax) || 1));
  const c: DmCombatant = {
    ...base,
    sourceLabel: `${cls.name} ${level} sidekick: ${base.sourceLabel}`,
    hp: { ...base.hp, max: hp, hp },
    diesLikeCharacter: true,
    notes: sidekickCombatantNote(input.creature, input.classId, level),
  };
  delete c.xp;
  delete c.cr;
  c.xpCounts = false;
  return { ok: true, combatant: c };
}
