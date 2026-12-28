/**
 * Skill-check rules (D&D 5.5e / 2024).
 *
 * PHB 2024 "Skills" / "Skill List" / "Skill Proficiencies": a skill check uses
 * the skill's governing ability modifier; if proficient, add the Proficiency
 * Bonus. PHB 2024 "Expertise" (rules glossary): expertise doubles the
 * Proficiency Bonus for the relevant checks, and the Proficiency Bonus "can be
 * multiplied only once" — so expertise adds exactly one extra PB on top of the
 * proficient PB, and expertise without proficiency adds nothing (there is no PB
 * to double). Each skill's governing ability is fixed by the SKILLS table in
 * src/types/character.ts (PHB 2024 "Skills" table).
 *
 * Every function is pure and returns a Breakdown with meaningfully-labelled
 * components, including zero contributors (calculated-totals steering).
 */

import { magicCheckComponents, withMagicComponents } from './magic-item-effects';
import type {
  AbilityScores,
  Ability,
  Character,
  SkillId,
  SkillTraining,
} from '../types/character';
import { ABILITY_NAMES, SKILLS } from '../types/character';
import { abilityModifier, proficiencyBonus } from './abilities';
import type { Breakdown } from './breakdown';
import { classGrantedSkills } from './classes';
import { orderSkillBonusSources } from './class-choice-effects';
import { exhaustionLevelOf, withExhaustion } from './conditions';
import { effectiveAbilityScores, featGrantedExpertise, featGrantedSkills } from './feats';

/** The governing ability of a skill, from the canonical SKILLS table. */
function skillAbility(skillId: SkillId): Ability {
  // SKILLS is the single source of truth (PHB 2024 "Skills" table).
  const entry = SKILLS.find((s) => s.id === skillId);
  // SkillId is derived from SKILLS, so this is always found; the throw is a
  // type-narrowing guard that cannot trigger at runtime.
  if (!entry) throw new Error(`Unknown skill id: ${skillId}`);
  return entry.ability;
}

/**
 * Reads a character's training for a skill, defaulting absent entries to
 * untrained. Treats absent/undefined identically to { false, false } so
 * Stage-1 records (which lack the skills field) load without migration.
 */
export function getSkillTraining(
  character: Character,
  skillId: SkillId,
): SkillTraining {
  const stored = character.skills?.[skillId];
  return {
    proficient: stored?.proficient ?? false,
    expertise: stored?.expertise ?? false,
  };
}

/**
 * The skill-check modifier:
 *   abilityMod + (proficient ? PB : 0) + (proficient && expertise ? PB : 0).
 */
export function skillModifier(
  scores: AbilityScores,
  level: number,
  skillId: SkillId,
  training: SkillTraining,
): number {
  return skillModifierBreakdown(scores, level, skillId, training).total;
}

/**
 * The skill-check modifier with a breakdown for a tooltip.
 *
 * `speciesSource` is the optional label of a species trait that grants
 * proficiency in this skill (e.g. 'Elf: Keen Senses', 'Human: Skillful' — PHB
 * 2024 "Elf Traits" / "Human Traits"). When set, the character is effectively
 * proficient regardless of the stored `proficient` flag, so:
 *   effectiveProficient = storedProficient || speciesProficient.
 * The Proficiency Bonus is added once (RAW: the PB can be multiplied only
 * once — no stacking even if the user also toggled the skill), and the
 * Proficiency component is labelled with the species source. Expertise counts
 * off effective proficiency (expertise requires proficiency), so a
 * species-granted skill the user has also marked as expertise gets the second
 * PB.
 */
export function skillModifierBreakdown(
  scores: AbilityScores,
  level: number,
  skillId: SkillId,
  training: SkillTraining,
  speciesSource?: string,
): Breakdown {
  const ability = skillAbility(skillId);
  const abilityMod = abilityModifier(scores[ability]);
  const pb = proficiencyBonus(level);
  const speciesProficient = speciesSource !== undefined;
  const effectiveProficient = (training.proficient ?? false) || speciesProficient;
  const expertise = training.expertise ?? false;

  const profValue = effectiveProficient ? pb : 0;
  // Expertise adds a second PB only when (effectively) proficient (PB
  // multiplied only once).
  const expertiseValue = effectiveProficient && expertise ? pb : 0;
  const profLabel = speciesProficient
    ? `Proficiency (${speciesSource})`
    : 'Proficiency';

  return {
    total: abilityMod + profValue + expertiseValue,
    components: [
      { label: `${ABILITY_NAMES[ability]} mod`, value: abilityMod },
      { label: profLabel, value: profValue },
      { label: 'Expertise', value: expertiseValue },
    ],
  };
}

/**
 * Builds the map of species-granted skill proficiencies for a character, keyed
 * by SkillId with the granting trait's label as the value. Only the two 2024
 * PHB species traits that grant a skill proficiency by player choice are
 * surfaced: Human Skillful (any skill) and Elf Keen Senses
 * (Insight/Perception/Survival) — PHB 2024 "Human Traits" / "Elf Traits". The
 * stored `character.skills` map is never mutated; this is a derived view.
 */
export function speciesGrantedSkills(
  character: Character,
): Partial<Record<SkillId, string>> {
  const result: Partial<Record<SkillId, string>> = {};
  const species = character.species;
  if (!species) return result;
  if (species.id === 'human' && species.skillfulSkill) {
    result[species.skillfulSkill] = 'Human: Skillful';
  }
  if (species.id === 'elf' && species.keenSensesSkill) {
    result[species.keenSensesSkill] = 'Elf: Keen Senses';
  }
  return result;
}

/** Where a skill's effective proficiency comes from, for display. */
export interface EffectiveSkillTraining {
  proficient: boolean;
  expertise: boolean;
  /** 'class' / 'species' = granted (cannot be toggled off); 'manual' = stored flag. */
  source: 'class' | 'species' | 'feat' | 'manual' | null;
  /** e.g. 'Wizard (class)' or 'Human (species)'; both are joined with ' / '. */
  sourceLabel?: string;
}

/**
 * The proficiency a skill is effectively shown with. Mirrors the merge
 * allSkillBreakdowns / skillModifierBreakdown performs: effective proficiency =
 * stored flag OR species-granted OR class-granted; expertise counts only off
 * effective proficiency (PHB 2024 "Expertise": PB is multiplied only once, and
 * there is no PB to double without proficiency). A stored flag (including one
 * written by a background) is 'manual' for display; a grant takes precedence.
 */
export function effectiveSkillTraining(
  character: Character,
  skillId: SkillId,
): EffectiveSkillTraining {
  const stored = getSkillTraining(character, skillId);
  const speciesLabel = speciesGrantedSkills(character)[skillId];
  const classLabel = classGrantedSkills(character)[skillId];
  // Feat grants (Skilled, Skill Expert, Keen Mind, Observant, Boon of Skill) and
  // feat Expertise are derived from advancement.feats[] (logic/feats.ts).
  const featLabel = featGrantedSkills(character)[skillId];
  const proficient =
    stored.proficient || speciesLabel !== undefined || classLabel !== undefined || featLabel !== undefined;
  const expertise =
    proficient && ((stored.expertise ?? false) || featGrantedExpertise(character).includes(skillId));
  const labels: string[] = [];
  if (speciesLabel !== undefined) labels.push(`${speciesLabel.split(':')[0]} (species)`);
  if (classLabel !== undefined) labels.push(classLabel);
  if (featLabel !== undefined) labels.push(featLabel);
  const source: EffectiveSkillTraining['source'] =
    classLabel !== undefined
      ? 'class'
      : speciesLabel !== undefined
        ? 'species'
        : featLabel !== undefined
          ? 'feat'
          : stored.proficient
            ? 'manual'
            : null;
  return {
    proficient,
    expertise,
    source,
    ...(labels.length > 0 ? { sourceLabel: labels.join(' / ') } : {}),
  };
}

/**
 * Cleric Thaumaturge (PHB 2024 L3234) and Druid Magician (L3670): a bonus to the
 * order's listed Intelligence skill checks equal to the Wisdom modifier, minimum +1.
 * Each source is its own labelled component (shown even at the +1 minimum); two
 * different features (multiclass Cleric + Druid) each apply. The 2024 PHB gives no
 * "doesn't stack" text for distinct features. Only skill CHECKS get it: passive
 * Perception is Wisdom (Perception) so it is untouched (PHB L1914-1918).
 */
function withOrderSkillBonuses(breakdown: Breakdown, character: Character, skillId: SkillId): Breakdown {
  const sources = orderSkillBonusSources(character).filter((s) => s.skills.includes(skillId));
  if (sources.length === 0) return breakdown;
  const wisMod = abilityModifier(effectiveAbilityScores(character).wis);
  const bonus = Math.max(1, wisMod);
  const added = sources.map((s) => ({ label: `${s.label} (Wis mod, min +1)`, value: bonus }));
  const next: Breakdown = {
    total: breakdown.total + added.reduce((n, c) => n + c.value, 0),
    components: [...breakdown.components, ...added],
  };
  if (breakdown.note !== undefined) next.note = breakdown.note;
  return next;
}

/**
 * Breakdowns for every canonical skill, keyed by SkillId. Iterates the SKILLS
 * list (not the stored keys) so a stray/stale stored key cannot throw.
 */
export function allSkillBreakdowns(
  character: Character,
  options: { exhaustion?: boolean } = {},
): Record<SkillId, Breakdown> {
  // A skill check is a D20 Test, so the Exhaustion penalty (-2 x level, PHB 2024
  // "Exhaustion" L21024) is its own component. Roll flows that add Exhaustion
  // themselves pass `exhaustion: false` so it is counted exactly once.
  const includeExhaustion = options.exhaustion ?? true;
  const exhaustionLevel = exhaustionLevelOf(character);
  // Merge species-granted and class-granted skill proficiencies into one label
  // map. On a collision (both grant the same skill) the label names BOTH
  // sources so the tooltip shows every contributor; the Proficiency Bonus is
  // still added once by skillModifierBreakdown (PB multiplied only once).
  const speciesGranted = speciesGrantedSkills(character);
  const classGranted = classGrantedSkills(character);
  const featGranted = featGrantedSkills(character);
  const featExpertise = featGrantedExpertise(character);
  const granted: Partial<Record<SkillId, string>> = { ...speciesGranted };
  for (const skill of SKILLS) {
    for (const extra of [classGranted[skill.id], featGranted[skill.id]]) {
      if (extra === undefined) continue;
      const existing = granted[skill.id];
      granted[skill.id] = existing === undefined ? extra : `${existing} / ${extra}`;
    }
  }
  const magicChecks = magicCheckComponents(character);
  const result = {} as Record<SkillId, Breakdown>;
  for (const skill of SKILLS) {
    const base = skillModifierBreakdown(
      effectiveAbilityScores(character),
      character.level,
      skill.id,
      (() => {
        const stored = getSkillTraining(character, skill.id);
        return featExpertise.includes(skill.id) ? { ...stored, expertise: true } : stored;
      })(),
      granted[skill.id],
    );
    // Stone of Good Luck: +1 to ability checks (DMG 2024 chapter 7).
    const withOrders = withMagicComponents(withOrderSkillBonuses(base, character, skill.id), magicChecks);
    result[skill.id] = includeExhaustion ? withExhaustion(withOrders, exhaustionLevel) : withOrders;
  }
  return result;
}
