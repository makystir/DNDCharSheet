import type { SkillId } from '../types/character';
import { getBackground } from '../data/backgrounds';

/**
 * Duplicate skill proficiency prevention for character creation.
 *
 * PHB 2024 "Proficiency Bonus" (Rules Glossary / Playing the Game): the bonus can
 * never be added to a roll more than once, so a second source of the same skill
 * adds nothing. The PHB prints no "pick another" rule, so this is a product
 * decision (Q2: block): a skill already granted by the background, the species
 * or an earlier pick cannot be picked again, because the pick would be wasted
 * (and Expertise needs distinct proficient skills).
 */

/** Species sub-choice fields that grant one skill proficiency (PHB 2024 Elf Keen Senses, Human Skillful). */
export const SPECIES_SKILL_FIELDS = ['keenSensesSkill', 'skillfulSkill'] as const;

/** The parts of a wizard draft that can grant a skill. */
export interface SkillPickDraft {
  backgroundId: string;
  speciesId: string;
  /** Species sub-choices (keenSensesSkill, skillfulSkill). */
  speciesChoices: Record<string, string>;
  /** The class skill picks. */
  classSkills: readonly SkillId[];
  /** Skills picked for an Origin feat (Skilled) on the Background or Species step. */
  originSkills?: readonly SkillId[];
}

/** Which kind of pick is being made, so its own current value is not counted as "already granted". */
export type SkillPickKind = 'class' | 'species' | 'none';

const SPECIES_SKILL_LABEL: Record<string, string> = {
  'elf:keenSensesSkill': 'Elf: Keen Senses',
  'human:skillfulSkill': 'Human: Skillful',
};

/** The skill a species sub-choice grants, with its source label (empty when unset or not a skill grant). */
function speciesSkill(draft: SkillPickDraft): { skill: SkillId; label: string } | undefined {
  for (const field of SPECIES_SKILL_FIELDS) {
    const label = SPECIES_SKILL_LABEL[`${draft.speciesId}:${field}`];
    const skill = draft.speciesChoices[field];
    if (label !== undefined && skill) return { skill: skill as SkillId, label };
  }
  return undefined;
}

/**
 * Skills already granted, each with the source in words ("Soldier background",
 * "Human: Skillful", "your class skill picks"). `ignore` leaves out the kind of
 * pick being edited, so a pick never blocks itself.
 */
export function skillsAlreadyGranted(
  draft: SkillPickDraft,
  ignore: SkillPickKind = 'none',
): Partial<Record<SkillId, string>> {
  const out: Partial<Record<SkillId, string>> = {};
  const add = (skill: SkillId, source: string) => {
    out[skill] = out[skill] === undefined ? source : `${out[skill]} and ${source}`;
  };
  const background = getBackground(draft.backgroundId || undefined);
  for (const skill of background?.skills ?? []) add(skill, `your ${background?.name} background`);
  if (ignore !== 'species') {
    const s = speciesSkill(draft);
    if (s) add(s.skill, s.label);
  }
  for (const skill of draft.originSkills ?? []) add(skill, 'your Skilled feat picks');
  if (ignore !== 'class') for (const skill of draft.classSkills) add(skill, 'your class skill picks');
  return out;
}

/** A pick removed because it became a duplicate, for the notice shown to the player. */
export interface RemovedSkillPick {
  skill: SkillId;
  /** 'class' = a class skill pick; 'species' = the species skill choice. */
  from: 'class' | 'species';
  /** What now grants the skill, e.g. "your Soldier background". */
  grantedBy: string;
}

/**
 * Drop picks that now duplicate another source (after a background, species or
 * class change, or a stale draft). The background and species win; the species
 * skill is dropped only against the background; class picks are dropped against
 * both. Returns the cleaned picks and what was removed.
 */
export function dropDuplicateSkillPicks(draft: SkillPickDraft): {
  classSkills: SkillId[];
  speciesChoices: Record<string, string>;
  removed: RemovedSkillPick[];
} {
  const removed: RemovedSkillPick[] = [];
  const speciesChoices = { ...draft.speciesChoices };
  const background = getBackground(draft.backgroundId || undefined);
  const backgroundSkills = new Set<string>(background?.skills ?? []);

  const sp = speciesSkill(draft);
  if (sp && backgroundSkills.has(sp.skill)) {
    for (const field of SPECIES_SKILL_FIELDS) if (speciesChoices[field] === sp.skill) delete speciesChoices[field];
    removed.push({ skill: sp.skill, from: 'species', grantedBy: `your ${background?.name} background` });
  }

  const granted = skillsAlreadyGranted({ ...draft, speciesChoices }, 'class');
  const seen = new Set<SkillId>();
  const classSkills: SkillId[] = [];
  for (const skill of draft.classSkills) {
    const source = granted[skill];
    if (source !== undefined) removed.push({ skill, from: 'class', grantedBy: source });
    else if (!seen.has(skill)) {
      seen.add(skill);
      classSkills.push(skill);
    }
  }
  return { classSkills, speciesChoices, removed };
}
