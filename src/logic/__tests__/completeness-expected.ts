/**
 * An INDEPENDENT expectation table for the completeness model: for a single-class
 * character of (class, level) with NOTHING chosen (no skills, no subclass, no
 * feats, no picks), how many picks of each family are owed.
 *
 * Written by hand from the audit files (.agents/tasks/assistant-audit/class-*.md,
 * non-class.md) and the PHB 2024 class feature tables (Docs/PlayersHandbook.md).
 * It deliberately does not call the app's primitives (choiceOwed, masteryCount,
 * expertiseOwed, featSlotLevels, ...), so the model is checked against a second
 * source. Keys are completeness item ids; values are the picks owed (`need`).
 *
 * Families covered: class skills, Weapon Mastery cap, Fighting Style, level 1 class
 * choices (Divine / Primal Order, invocations, instruments, Monk tool), Expertise,
 * feature languages, subclass, feat slots, and the class-choice groups that need no
 * subclass (Primal Knowledge, Elemental Fury, Blessed Strikes, Metamagic, Spell
 * Mastery, Signature Spells). Subclass-dependent groups (Maneuvers, Student of War,
 * Lore skills, Aspect of the Wilds, Land type, Hunter's Prey, ...) are owed only once
 * a subclass is recorded, so they are not expected here (golden rows cover them).
 *
 * Where an audit row and the PHB table disagreed, the PHB table was read:
 * - Warlock invocations follow the Warlock Features table (L6831-6853): 1, 3 at 2,
 *   5 at 5, 6 at 7, 7 at 9, 8 at 12, 9 at 15, 10 at 18.
 * - Barbarian Weapon Mastery follows the Barbarian Features table (L2452): 2, 3 at 4,
 *   4 at 10.
 * - Fighter ASI levels follow the Fighter prose (L4185): 4, 6, 8, 12, 14, 16, plus the
 *   level 19 Epic Boon. No disagreement was found.
 */

export type ClassKey =
  | 'barbarian'
  | 'bard'
  | 'cleric'
  | 'druid'
  | 'fighter'
  | 'monk'
  | 'paladin'
  | 'ranger'
  | 'rogue'
  | 'sorcerer'
  | 'warlock'
  | 'wizard';

export const CLASS_KEYS: readonly ClassKey[] = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
];

/** Class skill proficiencies picked at level 1 (Core <Class> Traits "Skill Proficiencies"). */
const CLASS_SKILLS: Record<ClassKey, number> = {
  barbarian: 2,
  bard: 3,
  cleric: 2,
  druid: 2,
  fighter: 2,
  monk: 2,
  paladin: 2,
  ranger: 3,
  rogue: 4,
  sorcerer: 2,
  warlock: 2,
  wizard: 2,
};

/** `[classLevel, cumulative count]` steps; the last step reached applies. */
type Steps = ReadonlyArray<readonly [number, number]>;

/** Weapon Mastery column of each class's features table. */
const MASTERY: Partial<Record<ClassKey, Steps>> = {
  barbarian: [[1, 2], [4, 3], [10, 4]],
  fighter: [[1, 3], [4, 4], [10, 5], [16, 6]],
  paladin: [[1, 2]],
  ranger: [[1, 2]],
  rogue: [[1, 2]],
};

/** The level a class's Fighting Style feature is gained (PHB class feature tables). */
const FIGHTING_STYLE_LEVEL: Partial<Record<ClassKey, number>> = { fighter: 1, paladin: 2, ranger: 2 };

/** Class-choice groups that need no subclass, as `choice:<key>` -> steps. */
const CHOICES: Partial<Record<ClassKey, Record<string, Steps>>> = {
  barbarian: { 'choice:barbarian.primalKnowledge': [[3, 1]] },
  bard: { 'choice:bard.instruments': [[1, 3]] },
  cleric: { 'choice:cleric.divineOrder': [[1, 1]], 'choice:cleric.blessedStrikes': [[7, 1]] },
  druid: { 'choice:druid.primalOrder': [[1, 1]], 'choice:druid.elementalFury': [[7, 1]] },
  monk: { 'choice:monk.tool': [[1, 1]] },
  sorcerer: { 'choice:sorcerer.metamagic': [[2, 2], [10, 4], [17, 6]] },
  warlock: {
    'choice:warlock.invocations': [[1, 1], [2, 3], [5, 5], [7, 6], [9, 7], [12, 8], [15, 9], [18, 10]],
  },
  wizard: { 'choice:wizard.spellMastery': [[18, 2]], 'choice:wizard.signatureSpells': [[20, 2]] },
};

/** Expertise picks gained (class feature rows): Bard 2 and 9, Ranger Deft Explorer 2 and Expertise 9, Rogue 1 and 6, Wizard Scholar 2. */
const EXPERTISE: Partial<Record<ClassKey, Steps>> = {
  bard: [[2, 2], [9, 4]],
  ranger: [[2, 1], [9, 3]],
  rogue: [[1, 2], [6, 4]],
  wizard: [[2, 1]],
};

/** Feature languages: Rogue Thieves' Cant (1 at level 1), Ranger Deft Explorer (2 at level 2). */
const FEATURE_LANGUAGES: Partial<Record<ClassKey, Steps>> = {
  rogue: [[1, 1]],
  ranger: [[2, 2]],
};

/** Levels at which each class gains an Ability Score Improvement or Epic Boon (feat) slot. */
const FEAT_SLOT_LEVELS: Record<ClassKey, readonly number[]> = {
  barbarian: [4, 8, 12, 16, 19],
  bard: [4, 8, 12, 16, 19],
  cleric: [4, 8, 12, 16, 19],
  druid: [4, 8, 12, 16, 19],
  fighter: [4, 6, 8, 12, 14, 16, 19],
  monk: [4, 8, 12, 16, 19],
  paladin: [4, 8, 12, 16, 19],
  ranger: [4, 8, 12, 16, 19],
  rogue: [4, 8, 10, 12, 16, 19],
  sorcerer: [4, 8, 12, 16, 19],
  warlock: [4, 8, 12, 16, 19],
  wizard: [4, 8, 12, 16, 19],
};

/** Every class gains its subclass at level 3 in the 2024 PHB. */
const SUBCLASS_LEVEL = 3;

function stepsAt(steps: Steps | undefined, level: number): number {
  let value = 0;
  for (const [at, count] of steps ?? []) if (at <= level) value = count;
  return value;
}

/** True for ids that belong to the families this table covers. */
export function isCoveredId(id: string): boolean {
  return (
    id.startsWith('class-skills:') ||
    id === 'mastery' ||
    id.startsWith('fighting-style:') ||
    id.startsWith('choice:') ||
    id === 'expertise' ||
    id === 'feature-languages' ||
    id.startsWith('subclass:') ||
    id.startsWith('slot:feat:')
  );
}

/** Expected picks owed per item id for a class at a level with nothing chosen. */
export function expectedOwed(classId: ClassKey, level: number): Record<string, number> {
  const out: Record<string, number> = {};
  out[`class-skills:${classId}`] = CLASS_SKILLS[classId];

  const mastery = stepsAt(MASTERY[classId], level);
  if (mastery > 0) out.mastery = mastery;

  const styleLevel = FIGHTING_STYLE_LEVEL[classId];
  if (styleLevel !== undefined && level >= styleLevel) out[`fighting-style:${classId}`] = 1;

  for (const [id, steps] of Object.entries(CHOICES[classId] ?? {})) {
    const n = stepsAt(steps, level);
    if (n > 0) out[id] = n;
  }

  const expertise = stepsAt(EXPERTISE[classId], level);
  if (expertise > 0) out.expertise = expertise;

  const languages = stepsAt(FEATURE_LANGUAGES[classId], level);
  if (languages > 0) out['feature-languages'] = languages;

  if (level >= SUBCLASS_LEVEL) out[`subclass:${classId}`] = 1;

  for (const slotLevel of FEAT_SLOT_LEVELS[classId]) {
    if (slotLevel <= level) out[`slot:feat:${slotLevel}:${classId}`] = 1;
  }
  return out;
}
