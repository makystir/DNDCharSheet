/**
 * The single completeness model: everything a character still owes, in one list.
 *
 * The Level Up badge, the creation wizard (Finish gating, step notices, Review
 * "Still open"), the Overview "Finish setting up" card and, later, the Assistant
 * all read this list, so they always agree. Nothing here is a game rule: each
 * item comes from the logic module that owns the rule (class choices, starting
 * choices, weapon mastery, expertise, feat slots, spell picks, ...). What this
 * module adds is the severity, the citation, the fix target and the split
 * between what blocks the wizard and what only counts in the badge.
 *
 * Severity rules (decisions of the assistant-fixes plan):
 * - `countsInBadge` is true exactly when `severity !== 'info'`.
 * - `required` and `recommended` items can only be snoozed in the Assistant;
 *   `info` items can be dismissed.
 * - In `mode: 'wizard'` the wizard-only items (creation languages, Human
 *   Versatile, background tool, background feat picks) are `required` and block
 *   Finish. In `mode: 'sheet'` they are `recommended` and never block.
 * - Spell picks are `required` and equipment gaps are `recommended`, but neither
 *   blocks Finish (wizard audit decision Q1).
 * - A sheet with no class, species or background owes each as a `recommended` foundation item
 *   (`foundation:<kind>`, assistant nudge audit G-01). Only the sheet judges them; the wizard owns those steps.
 */

import type { PageSection } from '../components/layout/navItems';
import type { Character } from '../types/character';
import { SKILLS } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import type { CreationDraftExtras } from './creation-open-items';
import { getBackground } from '../data/backgrounds';
import { getClass } from '../data/classes';
import { getSpecies } from '../data/species';
import { clampLevel, MAX_LEVEL, proficiencyBonus } from './abilities';
import { canLevelUp, levelingMode } from './advancement';
import { unfilledFeatSlots, xpProgress } from './advancement-advisor';
import { BACKGROUND_PICK_PREFIX, backgroundPickEntries, isBackgroundAbilityAllocationValid } from './backgrounds';
import { formatSigned } from './breakdown';
import { CLASS_CHOICE_GRANTS, CREATION_CHOICE_KEYS, parseInvocationEntry, pendingClassChoices } from './class-choices';
import { allClasses, primaryClass, subclassOwedEntries } from './classes';
import { primalCompanionMissing } from './companion-play';
import { danglingStateNotes } from './dangling-state';
import { multiclassPrerequisiteFailures } from './multiclass';
import { backgroundOpenItems, speciesOpenItems } from './origin-open-items';
import { characterDuplicateFlags, proficienciesAlreadyGranted, replacementRuleOn } from './proficiency-granted';
import type { DuplicateFlag } from './proficiency-granted';
import type { ReviewEditTarget } from './origin-open-items';
import { expertiseStatus } from './expertise';
import { fightingStyleCantripsOwed, fightingStyleSlotOpen, fightingStyleSlots } from './feats';
import { FIGHTING_STYLE_ALTERNATIVE_CANTRIPS } from './fighting-style-alternative';
import { languagePicksStatus } from './language-picks';
import { pendingMulticlassPicks } from './multiclass-picks';
import { pendingFeatSpellPicks } from './feat-spell-picks';
import { featLevel1Count, featSpellRule, legalFeatSpellPicks } from './feat-spell-rules';
import { backgroundFeatOwnChoices } from './origin-feats';
import { PACT_TOME_CANTRIPS, PACT_TOME_RITUALS, pactTomePicks, pactTomeProgress } from './pact-tome';
import { savantProgress, savantSchool } from './savant-core';
import { overAllocations } from './over-allocation';
import { pendingSlotFeatPicks } from './slot-feat-picks';
import { discoveriesProgress } from './lore-core';
import { pendingSpellPicks, spellPickLabel } from './spell-picks-pending';
import { classSkillPickState, pendingFeaturePicks, pendingSetupChoices } from './starting-choices';
import { classEquipmentOptions, resolveOptionItems } from './starting-equipment';
import { illegalSpellSelections } from './spellcasting';
import { masteryChoices } from './weapon-mastery';
import { weaponMasterKindOf, weaponMasterSelection } from './weapon-master';
import { elementalAdeptSelections, elementalAdeptTypeOf } from './elemental-adept';
import { INVOCATION_CATALOG } from '../data/invocations';
import { pendingInvocationCantrips } from './invocation-params';
import { pendingLessons } from './invocation-feats';
import { unchosenClassFlavors } from './class-flavor';
import { boonComplete, boonSelection, boonTypesOf, fiendishResilienceType, hasFiendishResilience } from './resistance-picks';

export type CompletenessArea = 'origin' | 'class' | 'level' | 'spells' | 'proficiency' | 'equipment';

export type CompletenessSeverity = 'required' | 'recommended' | 'info';

/** Where the player fixes an item: a page, an optional sub-tab and an optional anchor (anchors arrive with FEAT-003). */
export interface CompletenessFix {
  page: PageSection;
  subTab?: string;
  anchor?: string;
}

export interface CompletenessItem {
  /** Stable id, unique within one result: `choice:<key>`, `slot:feat:<level>:<classId>`, `subclass:<classId>`, `mastery`, ... */
  id: string;
  area: CompletenessArea;
  severity: CompletenessSeverity;
  /** Short name of the open item, e.g. "Weapon Mastery". */
  label: string;
  /** What is missing and why, in words that complete "To finish: ...". */
  reason: string;
  /** The rule behind the item, as a book and section. */
  citation: string;
  /** Picks made and picks owed, for counted items. */
  have?: number;
  need?: number;
  /** The class the item belongs to, when it belongs to one. */
  classId?: string;
  /** One-tap fix target on the sheet. */
  fix: CompletenessFix;
  /** Whether the item adds to the Level Up badge (true exactly when severity is not `info`). */
  countsInBadge: boolean;
  /** Whether the wizard refuses Finish while the item is open (only in `mode: 'wizard'`). */
  blocksWizardFinish: boolean;
  /** The wizard step that owns the choice (the Review Edit button target). */
  wizardStep?: ReviewEditTarget;
  /** Whether the choice can be made on the sheet once the character exists. */
  sheetEditable: boolean;
  /** The id the wizard's open-items list used before this model existed (kept so wizard test ids do not change). */
  wizardId?: string;
  /** For info items: changes when the situation the item reports changes, so a dismissed item returns (the Assistant reads it). */
  stateKey?: string;
}

export interface CompletenessOptions {
  /** `wizard` judges a character as the wizard would create it; `sheet` (default) judges a saved character. */
  mode?: 'wizard' | 'sheet';
  /** Wizard-only state the built character does not show yet (equipment option and picks). */
  wizardExtras?: CreationDraftExtras;
}

// â”€â”€â”€ Implementation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const SEVERITY_RANK: Record<CompletenessSeverity, number> = { required: 0, recommended: 1, info: 2 };

/** Where each kind of choice is made on the sheet (the "Choose on ..." links). */
const FIX_BUILD: CompletenessFix = { page: 'character', subTab: 'build' };
const FIX_IDENTITY: CompletenessFix = { page: 'character', subTab: 'identity' };
const FIX_LEVEL_UP: CompletenessFix = { page: 'advancement' };
const FIX_SPELLS: CompletenessFix = { page: 'spells', subTab: 'prepared' };
const FIX_COMPANIONS: CompletenessFix = { page: 'companions', subTab: 'creatures' };
const FIX_INVENTORY: CompletenessFix = { page: 'inventory' };

/**
 * Where the player fixes a doubled pick, and the rule behind it, by kind of duplicate (G-11). Class skill picks are the one kind the
 * model stops counting once another source grants them (validPickCount), so a pick was removed from the count and the player owes a
 * replacement: recommended. Every other kind stays informational because the pick still stands and nothing is owed (a random
 * character can hold a tool its class and its background both grant).
 */
const DUPLICATE_KINDS: Record<
  DuplicateFlag['kind'],
  { label: string; area: CompletenessArea; fix: CompletenessFix; citation: string; recommended: boolean }
> = {
  skill: { label: 'skill picks', area: 'proficiency', fix: { page: 'character', subTab: 'build', anchor: 'class-skills' }, citation: 'PHB 2024 "Proficiency": the Proficiency Bonus is never added twice', recommended: true },
  tool: { label: 'tool picks', area: 'proficiency', fix: { page: 'character', subTab: 'identity', anchor: 'background-tool' }, citation: 'PHB 2024 "Proficiency": the Proficiency Bonus is never added twice', recommended: false },
  language: { label: 'language picks', area: 'proficiency', fix: { page: 'character', subTab: 'identity', anchor: 'languages' }, citation: 'PHB 2024 "Choose Languages": Common plus two more', recommended: false },
  spell: { label: 'spell picks', area: 'spells', fix: { page: 'spells', subTab: 'prepared' }, citation: 'PHB 2024 "Spellcasting": the spells you know or prepare', recommended: false },
  feat: { label: 'feats', area: 'level', fix: { page: 'advancement', anchor: 'feat-slots' }, citation: 'PHB 2024 "Parts of a Feat": a feat is taken once unless it is Repeatable', recommended: false },
  mastery: { label: 'Weapon Master weapon', area: 'class', fix: { page: 'character', subTab: 'build', anchor: 'weapon-master-kind' }, citation: 'PHB 2024 "Weapon Master" feat', recommended: false },
  'damage-type': { label: 'Elemental Adept damage types', area: 'class', fix: { page: 'character', subTab: 'build', anchor: 'elemental-adept-type' }, citation: 'PHB 2024 "Elemental Adept" feat: a different type for each copy', recommended: false },
  resistance: { label: 'resistance picks', area: 'class', fix: { page: 'character', subTab: 'build', anchor: 'chosen-resistances' }, citation: 'PHB 2024 "Resistance": resistances of one type do not stack', recommended: false },
};

/**
 * Origin items the wizard owns and the sheet can also fix (Personal Details, OriginChoicesCard): `required` in the wizard,
 * `recommended` on the sheet, so an older save is reminded without a new blocking item.
 */
const WIZARD_ONLY_ORIGIN_IDS: ReadonlySet<string> = new Set([
  'creation-languages',
  'species-versatile',
  'species-versatile-picks',
  'background-tool',
  'background-feat-picks',
]);

/** The `fix-<anchor>` editor on Personal Details for each of those items (OriginChoicesCard). */
export const ORIGIN_ANCHORS: Record<string, string> = {
  'creation-languages': 'languages',
  'species-versatile': 'versatile',
  'species-versatile-picks': 'versatile',
  'background-tool': 'background-tool',
  'background-feat-picks': 'background-feat',
};

const ORIGIN_CITATIONS: Record<string, string> = {
  'creation-languages': 'PHB 2024 "Choose Languages": Common plus two more',
  'species-versatile': 'PHB 2024 "Human: Versatile": an Origin feat of your choice',
  'species-versatile-picks': 'PHB 2024 "Human: Versatile" and the feat\u2019s own picks',
  'background-tool': 'PHB 2024 "Backgrounds": a tool proficiency of your choice',
  'background-feat-picks': 'PHB 2024 chapter 5 "Origin Feats" (Crafter, Musician, Skilled, Magic Initiate)',
};

/** "Arcana is already granted by your Sage background: choose a different skill", empty when no stored pick duplicates. */
function classSkillDuplicateText(character: Character): string {
  const dups = classSkillPickState(character)?.duplicates ?? [];
  if (dups.length === 0) return '';
  const list = dups.map((d) => `${SKILLS.find((s) => s.id === d.skillId)?.name ?? d.skillId} is already granted by ${d.source}`).join('; ');
  return `. ${list}: choose a different skill`;
}
function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** The levels from 2 up to the character level with no recorded Hit Point choice. */
export function unrecordedHpLevels(character: Character): number[] {
  const recorded = new Set((character.advancement?.levels ?? []).filter((l) => l.hp !== undefined).map((l) => l.level));
  const out: number[] = [];
  for (let l = 2; l <= clampLevel(character.level); l += 1) if (!recorded.has(l)) out.push(l);
  return out;
}

/** The origin-side items (species, languages, Versatile, background) judged for the given mode. */
function originItems(character: Character, mode: 'wizard' | 'sheet'): CompletenessItem[] {
  // An exhausted Crafter or Musician list opens to replacements or lowers the need (proficiency-granted.ts pickOptions).
  const ruleOn = replacementRuleOn(character);
  const background = backgroundOpenItems(
    character.backgroundSelection?.id,
    character.backgroundSelection?.toolProficiency,
    backgroundFeatOwnChoices(character),
    proficienciesAlreadyGranted(character, 'tool', ['background-feat']),
    ruleOn,
  );
  const species = speciesOpenItems(
    character.species?.id,
    (character.species ?? {}) as unknown as Record<string, string | undefined>,
    character.languages?.chosen ?? [],
    {
      featId: character.species?.versatileFeat,
      picks: character.species?.versatileFeatChoices,
      backgroundFeatId: getBackground(character.backgroundSelection?.id)?.originFeatId,
      heldTools: proficienciesAlreadyGranted(character, 'tool', ['versatile-feat']),
      replacementRule: ruleOn,
    },
  );
  return [...background, ...species].map((open): CompletenessItem => {
    const wizardOnly = WIZARD_ONLY_ORIGIN_IDS.has(open.id);
    const severity: CompletenessSeverity = !wizardOnly || mode === 'wizard' ? 'required' : 'recommended';
    return {
      id: open.id,
      area: 'origin',
      severity,
      label: open.label,
      reason: open.reason,
      citation: ORIGIN_CITATIONS[open.id] ?? 'PHB 2024 chapter 4 "Species"',
      ...(open.have !== undefined ? { have: open.have } : {}),
      ...(open.need !== undefined ? { need: open.need } : {}),
      fix: { ...FIX_IDENTITY, anchor: ORIGIN_ANCHORS[open.id] ?? 'personal-details' },
      countsInBadge: true,
      blocksWizardFinish: mode === 'wizard' && severity === 'required',
      wizardStep: open.editTarget,
      sheetEditable: true,
    };
  });
}

/**
 * Every open item for a character, required first, then recommended, then info (the order within a
 * severity is the order the wizard lists them: origin, class, level, spells, equipment). Pure.
 *
 * Composes the existing primitives and invents no rule; each item names the book section behind it.
 */
export function characterCompleteness(character: Character, opts: CompletenessOptions = {}): CompletenessItem[] {
  const mode = opts.mode ?? 'sheet';
  const extras = opts.wizardExtras ?? {};
  const items: CompletenessItem[] = [];
  const classes = allClasses(character);
  const initialId = primaryClass(character)?.id;

  const add = (
    item: Omit<CompletenessItem, 'countsInBadge' | 'blocksWizardFinish' | 'sheetEditable'> &
      Partial<Pick<CompletenessItem, 'blocksWizardFinish' | 'sheetEditable'>>,
  ): void => {
    items.push({
      blocksWizardFinish: false,
      sheetEditable: true,
      ...item,
      countsInBadge: item.severity !== 'info',
    });
  };
  /** A required wizard item that blocks Finish in wizard mode. */
  const blocking = (step: ReviewEditTarget | undefined): { wizardStep?: ReviewEditTarget; blocksWizardFinish: boolean } => ({
    ...(step ? { wizardStep: step } : {}),
    blocksWizardFinish: mode === 'wizard' && step !== undefined,
  });

  // Foundations of a sheet (G-01): a class, a species and a background. A "Skip the Wizard" sheet has none of them, so each
  // missing one is a recommended reminder, cleared when chosen. The wizard owns these steps itself, so only the sheet judges them.
  // Everything a class then owes (skills, spells, subclass, ...) arrives through the normal items below once it is chosen.
  if (mode === 'sheet') {
    if (classes.length === 0) {
      add({
        id: 'foundation:class',
        area: 'class',
        severity: 'recommended',
        label: 'Class',
        reason: 'choose your class (it sets your Hit Points, proficiencies and spells)',
        citation: 'PHB 2024 "Creating a Character": choose a class',
        fix: { ...FIX_BUILD, anchor: 'foundation-class' },
      });
    }
    if (getSpecies(character.species?.id) === undefined) {
      add({
        id: 'foundation:species',
        area: 'origin',
        severity: 'recommended',
        label: 'Species',
        reason: 'choose your species (it sets your size, speed and traits)',
        citation: 'PHB 2024 "Creating a Character": choose a species',
        fix: { ...FIX_IDENTITY, anchor: 'foundation-species' },
      });
    }
    if (getBackground(character.backgroundSelection?.id) === undefined) {
      add({
        id: 'foundation:background',
        area: 'origin',
        severity: 'recommended',
        label: 'Background',
        reason: 'choose your background (it gives skills, a tool, an Origin feat and ability increases)',
        citation: 'PHB 2024 "Creating a Character": choose a background',
        fix: { ...FIX_IDENTITY, anchor: 'foundation-background' },
      });
    }
  }

  // Origin: species sub-choices, creation languages, Versatile, background tool and feat picks.
  items.push(...originItems(character, mode));

  // Background ability increases (G-03): the +2/+1 or +1/+1/+1 split is validated only by the wizard, so a sheet, an import or a
  // share link can hold none or an invalid one. Recommended on the sheet; the wizard keeps blocking Finish through its own check.
  const background = getBackground(character.backgroundSelection?.id);
  if (mode === 'sheet' && background && !isBackgroundAbilityAllocationValid(background.abilities, character.backgroundSelection?.abilities ?? [])) {
    add({
      id: 'background-abilities',
      area: 'origin',
      severity: 'recommended',
      label: 'Background ability increases',
      reason: `split your ${background.name} ability increases: +2 and +1 on two of ${background.abilities.map((a) => ABILITY_NAMES[a]).join(', ')}, or +1 on all three`,
      citation: 'PHB 2024 "Parts of a Background": ability scores',
      fix: { ...FIX_IDENTITY, anchor: 'background-abilities' },
    });
  }

  // Class skills: the INITIAL class only (PHB 2024 "Multiclassing: Proficiencies").
  const setup = pendingSetupChoices(character);
  for (const item of setup) {
    if (item.kind !== 'class-skills') continue;
    const left = item.need - item.have;
    const className = getClass(item.classId ?? initialId)?.name ?? 'class';
    add({
      id: `class-skills:${item.classId ?? initialId ?? ''}`,
      area: 'proficiency',
      severity: 'required',
      label: 'Class skills',
      // G-17: say why the list is shorter than the class table (the exhausted-list note).
      reason: `choose ${left} more class ${plural(left, 'skill', 'skills')} in Class & Features${classSkillDuplicateText(character)}${item.note && item.need < (getClass(item.classId ?? initialId)?.skillChoices.count ?? item.need) ? `. ${item.note.replace(/\.$/, '')}` : ''}`,
      citation: `PHB 2024 "Core ${className} Traits": Skill Proficiencies`,
      have: item.have,
      need: item.need,
      ...(item.classId ?? initialId ? { classId: item.classId ?? initialId } : {}),
      fix: { ...FIX_BUILD, anchor: 'class-skills' },
      ...blocking('skills'),
      wizardId: `class-skills-${item.classId ?? ''}`,
    });
  }

  // Fighting Style (Fighter 1, Paladin 2, Ranger 2, Champion's extra style).
  for (const slot of fightingStyleSlots(character).filter(fightingStyleSlotOpen)) {
    add({
      id: `fighting-style:${slot.key}`,
      area: 'class',
      severity: 'required',
      label: 'Fighting Style',
      reason: `choose a ${slot.className} Fighting Style${slot.subclassFeature ? ` (${slot.subclassFeature})` : ''}`,
      citation: `PHB 2024 "${slot.className}: Fighting Style"`,
      have: 0,
      need: 1,
      classId: slot.classId,
      fix: { ...FIX_LEVEL_UP, anchor: 'fighting-style' },
      ...blocking('features'),
      wizardId: `fighting-style-${slot.key}`,
    });
  }

  // Blessed Warrior / Druidic Warrior chosen: the two cantrips are owed (PHB 2024 pp.110 and 120).
  for (const slot of fightingStyleSlots(character)) {
    const owed = fightingStyleCantripsOwed(slot);
    if (!slot.alternative || owed === 0) continue;
    const { def } = slot.alternative;
    add({
      id: `fighting-style-cantrips:${slot.key}`,
      area: 'class',
      severity: 'required',
      label: `${def.name} cantrips`,
      reason: `pick ${owed} more ${def.listName} ${plural(owed, 'cantrip', 'cantrips')} for ${def.name}`,
      citation: `PHB 2024 "${slot.className}: Fighting Style" (${def.name}, p.${def.page})`,
      have: slot.alternative.cantrips.length,
      need: FIGHTING_STYLE_ALTERNATIVE_CANTRIPS,
      classId: slot.classId,
      // The cantrip picker has its own element, so the jump lands on it rather than on the whole section (G-12).
      fix: { ...FIX_LEVEL_UP, anchor: `fighting-style-cantrips-${slot.key}` },
    });
  }

  // Class-feature choice groups at every level (Divine / Primal Order, invocations, Metamagic, ...).
  for (const choice of pendingClassChoices(character)) {
    const grant = CLASS_CHOICE_GRANTS.find((g) => g.key === choice.key);
    const creation = CREATION_CHOICE_KEYS.includes(choice.key);
    add({
      id: `choice:${choice.key}`,
      area: 'class',
      severity: 'required',
      label: choice.label,
      reason: `pick ${choice.remaining} more ${choice.label}`,
      citation: grant?.source ?? 'PHB 2024 class features',
      have: choice.chosen,
      need: choice.owed,
      ...(grant ? { classId: grant.classId } : {}),
      fix: { ...FIX_LEVEL_UP, anchor: 'class-choices' },
      ...blocking(creation ? 'features' : undefined),
      wizardId: `choice-${choice.key}`,
    });
  }

  // Multiclass proficiency picks (Bard skill and instrument, Ranger skill, Rogue skill).
  for (const pick of pendingMulticlassPicks(character)) {
    const className = getClass(pick.classId)?.name ?? pick.classId;
    add({
      id: `multiclass:${pick.classId}:${pick.kind}`,
      area: 'proficiency',
      severity: 'required',
      label: pick.kind === 'skill' ? `${className} multiclass skill` : `${className} multiclass instrument`,
      reason: `pick ${pick.remaining} more ${pick.kind === 'skill' ? plural(pick.remaining, 'skill', 'skills') : plural(pick.remaining, 'instrument', 'instruments')} for multiclassing into ${className}`,
      citation: 'PHB 2024 "Multiclassing: Proficiencies"',
      have: pick.chosen,
      need: pick.owed,
      classId: pick.classId,
      fix: { ...FIX_LEVEL_UP, anchor: 'choices-pending' },
    });
  }

  // Weapon Mastery at every level (it grows at Barbarian 4 and 10, Fighter 4, 10 and 16).
  const mastery = masteryChoices(character);
  if (mastery.cap > 0 && mastery.chosen.length < mastery.cap) {
    const left = mastery.cap - mastery.chosen.length;
    add({
      id: 'mastery',
      area: 'class',
      severity: 'required',
      label: 'Weapon Mastery',
      reason: `pick ${left} more Weapon Mastery ${plural(left, 'weapon', 'weapons')}`,
      citation: 'PHB 2024 "Weapon Mastery" and the class features table',
      have: mastery.chosen.length,
      need: mastery.cap,
      fix: { ...FIX_BUILD, anchor: 'weapon-mastery' },
      ...blocking('features'),
      wizardId: 'weapon-mastery',
    });
  }

  // Weapon Master feat (PHB 2024 L9056-9062): the one weapon kind is owed until chosen. Works for any class.
  const weaponMaster = weaponMasterSelection(character);
  if (weaponMaster && weaponMasterKindOf(weaponMaster) === undefined) {
    add({
      id: `weapon-master:${weaponMaster.level}`,
      area: 'class',
      severity: 'required',
      label: 'Weapon Master weapon',
      reason: 'choose the Simple or Martial weapon kind your Weapon Master feat unlocks',
      citation: 'PHB 2024 "Weapon Master" feat (Mastery Property)',
      have: 0,
      need: 1,
      fix: { ...FIX_BUILD, anchor: 'weapon-master-kind' },
    });
  }
  // Elemental Adept (PHB 2024 L8678-8688): each copy owes its damage type until chosen.
  for (const adept of elementalAdeptSelections(character)) {
    if (elementalAdeptTypeOf(adept) !== undefined) continue;
    add({
      id: `elemental-adept:${adept.level}`,
      area: 'class',
      severity: 'required',
      label: 'Elemental Adept damage type',
      reason: 'choose the damage type of Energy Mastery for your Elemental Adept feat',
      citation: 'PHB 2024 "Elemental Adept" feat (Energy Mastery)',
      have: 0,
      need: 1,
      fix: { ...FIX_BUILD, anchor: 'elemental-adept-type' },
    });
  }
  // Agonizing Blast, Eldritch Spear and Repelling Blast (PHB 2024 L6908-7060): each copy owes a known Warlock cantrip.
  for (const entry of new Set(pendingInvocationCantrips(character))) {
    const invName = INVOCATION_CATALOG[parseInvocationEntry(entry).id]?.name ?? entry;
    add({
      id: `invocation-cantrip:${entry}`,
      area: 'class',
      severity: 'required',
      label: `${invName} cantrip`,
      reason: `choose a known Warlock cantrip for ${invName}`,
      citation: `PHB 2024 "${invName}" (Eldritch Invocation Options)`,
      have: 0,
      need: 1,
      classId: 'warlock',
      fix: { ...FIX_LEVEL_UP, anchor: 'class-choices' },
    });
  }
  // Lessons of the First Ones (PHB 2024 L6998-7002): each copy owes an Origin feat.
  for (const entry of new Set(pendingLessons(character))) {
    add({
      id: `lessons-feat:${entry}`,
      area: 'class',
      severity: 'required',
      label: 'Lessons of the First Ones feat',
      reason: 'choose the Origin feat this copy of Lessons of the First Ones grants',
      citation: 'PHB 2024 "Lessons of the First Ones" (Eldritch Invocation Options)',
      have: 0,
      need: 1,
      classId: 'warlock',
      fix: { ...FIX_LEVEL_UP, anchor: 'class-choices' },
    });
  }
  // Boon of Energy Resistance (PHB 2024 L9156): two damage types are owed until chosen.
  const boon = boonSelection(character);
  if (boon && !boonComplete(boon)) {
    add({
      id: `boon-resistance:${boon.level}`,
      area: 'class',
      severity: 'required',
      label: 'Boon of Energy Resistance types',
      reason: 'choose the two damage types your Boon of Energy Resistance gives Resistance to',
      citation: 'PHB 2024 "Boon of Energy Resistance" feat (Energy Resistances)',
      have: boonTypesOf(boon).length,
      need: 2,
      fix: { ...FIX_BUILD, anchor: 'chosen-resistances' },
    });
  }
  // Fiend Patron, Fiendish Resilience (PHB 2024 L7299): one damage type is owed until chosen.
  if (hasFiendishResilience(character) && fiendishResilienceType(character) === undefined) {
    add({
      id: 'fiendish-resilience',
      area: 'class',
      severity: 'required',
      label: 'Fiendish Resilience damage type',
      reason: 'choose the damage type (other than Force) your Fiendish Resilience gives Resistance to',
      citation: 'PHB 2024 "Fiend Patron: Fiendish Resilience"',
      have: 0,
      need: 1,
      fix: { ...FIX_BUILD, anchor: 'chosen-resistances' },
    });
  }
  // Cosmetic subclass blessings (Feywild Gift, Manifestation of Order): optional, info only, never owed or counted.
  for (const trait of unchosenClassFlavors(character)) {
    add({
      id: `class-flavor:${trait.id}`,
      area: 'class',
      severity: 'info',
      label: trait.label,
      reason: `choose or roll your cosmetic ${trait.label} (it changes no rule)`,
      citation: trait.citation,
      classId: trait.classId,
      fix: { ...FIX_IDENTITY, anchor: 'class-flavor' },
      stateKey: trait.id,
    });
  }
  // Expertise (all levels) and feature languages: shared pools judged by their own modules.
  const featurePicks = pendingFeaturePicks(character);
  const expertise = expertiseStatus(character);
  if (expertise.remaining > 0) {
    const opener = featurePicks.find((p) => p.kind === 'expertise');
    add({
      id: 'expertise',
      area: 'class',
      severity: 'required',
      label: 'Expertise',
      reason: `pick ${expertise.remaining} more ${plural(expertise.remaining, 'skill', 'skills')} for Expertise`,
      citation: [...new Set(expertise.earned.map((e) => e.grant.source))].join('; ') || 'PHB 2024 Expertise',
      have: expertise.chosen,
      need: expertise.owed,
      fix: { ...FIX_LEVEL_UP, anchor: 'expertise' },
      ...blocking(opener ? 'features' : undefined),
      wizardId: `feature-expertise-${opener?.classId ?? ''}`,
    });
  }
  const languages = languagePicksStatus(character);
  if (languages.remaining > 0) {
    const opener = featurePicks.find((p) => p.kind === 'languages');
    add({
      id: 'feature-languages',
      area: 'class',
      severity: 'required',
      label: 'Feature languages',
      reason: `pick ${languages.remaining} more feature ${plural(languages.remaining, 'language', 'languages')}`,
      citation: 'PHB 2024 "Rogue: Thieves\u2019 Cant" and "Ranger: Deft Explorer"',
      have: languages.chosen,
      need: languages.owed,
      fix: { ...FIX_LEVEL_UP, anchor: 'feature-languages' },
      ...blocking(opener ? 'features' : undefined),
      wizardId: `feature-languages-${opener?.classId ?? ''}`,
    });
  }

  // Pact of the Tome (AS-15): three cantrips and two level 1 Ritual spells.
  const tome = pactTomeProgress(character);
  if (tome && tome.have < tome.need) {
    const picks = pactTomePicks(character);
    const parts: string[] = [];
    if (picks.cantrips.length < PACT_TOME_CANTRIPS) {
      const n = PACT_TOME_CANTRIPS - picks.cantrips.length;
      parts.push(`${n} ${plural(n, 'cantrip', 'cantrips')}`);
    }
    if (picks.rituals.length < PACT_TOME_RITUALS) {
      const n = PACT_TOME_RITUALS - picks.rituals.length;
      parts.push(`${n} level 1 Ritual ${plural(n, 'spell', 'spells')}`);
    }
    add({
      id: 'pact-of-the-tome',
      area: 'spells',
      severity: 'required',
      label: 'Pact of the Tome',
      reason: `pick ${parts.join(' and ')} for your Book of Shadows`,
      citation: 'PHB 2024 "Warlock: Pact of the Tome" (p.156)',
      have: tome.have,
      need: tome.need,
      classId: 'warlock',
      fix: { ...FIX_SPELLS, anchor: 'pact-of-the-tome' },
      ...blocking('spells'),
      wizardId: 'pact-of-the-tome',
    });
  }

  // Wizard Savant (Abjurer, Diviner, Evoker, Illusionist): the free school spells added to the spellbook.
  const savant = savantProgress(character);
  if (savant && savant.have < savant.need) {
    const school = savantSchool(character) ?? 'school';
    const n = savant.need - savant.have;
    add({
      id: 'savant-spells',
      area: 'spells',
      severity: 'required',
      label: 'Savant spells',
      reason: `add ${n} free ${school} ${plural(n, 'spell', 'spells')} to your spellbook`,
      citation: 'PHB 2024 Wizard subclass Savant (Abjuration, Divination, Evocation or Illusion Savant)',
      have: savant.have,
      need: savant.need,
      classId: 'wizard',
      fix: { ...FIX_SPELLS, anchor: 'savant-spells' },
    });
  }
  // College of Lore Bard 6+: Magical Discoveries, two spells from the Cleric, Druid or Wizard lists.
  const discoveries = discoveriesProgress(character);
  if (discoveries && discoveries.have < discoveries.need) {
    const n = discoveries.need - discoveries.have;
    add({
      id: 'magical-discoveries',
      area: 'spells',
      severity: 'required',
      label: 'Magical Discoveries',
      reason: `choose ${n} ${plural(n, 'spell', 'spells')} from the Cleric, Druid or Wizard lists`,
      citation: 'PHB 2024 College of Lore: Magical Discoveries (p.66)',
      have: discoveries.have,
      need: discoveries.need,
      classId: 'bard',
      fix: { ...FIX_SPELLS, anchor: 'magical-discoveries' },
    });
  }
  // Spells a feat in a later feat slot takes (Magic Initiate, Fey-Touched, Shadow-Touched, Ritual Caster).
  for (const owed of pendingFeatSpellPicks(character)) {
    const { selection } = owed;
    const rule = featSpellRule(selection.featId);
    const picks = legalFeatSpellPicks(selection);
    const level1Need = rule ? featLevel1Count(rule, character.level) : 0;
    const parts: string[] = [];
    if (rule && picks.cantrips.length < rule.cantrips) {
      const n = rule.cantrips - picks.cantrips.length;
      parts.push(`${n} ${plural(n, 'cantrip', 'cantrips')}`);
    }
    if (picks.level1.length < level1Need) {
      const n = level1Need - picks.level1.length;
      parts.push(`${n} level 1 ${rule?.ritualOnly ? 'Ritual ' : ''}${plural(n, 'spell', 'spells')}`);
    }
    if (rule?.abilityFrom === 'chosen' && !picks.ability) parts.push('the spellcasting ability');
    add({
      id: `feat-spells:${selection.level}:${selection.featId}`,
      area: 'spells',
      severity: 'required',
      label: `${owed.featName} spells`,
      reason: `pick ${parts.join(', ')} for ${owed.featName} (level ${selection.level} feat)`,
      citation: `PHB 2024 chapter 5 "${owed.featName.replace(/ \(.*\)$/, '')}"`,
      have: owed.have,
      need: owed.need,
      fix: { ...FIX_SPELLS, subTab: 'summary', anchor: 'feat-spell-picks' },
    });
  }

  // Level: subclass per class entry, feat slots per slot, level-up and Hit Points.
  for (const { entry, data } of subclassOwedEntries(character)) {
    add({
      id: `subclass:${data.id}`,
      area: 'level',
      severity: 'required',
      label: `${data.name} subclass`,
      reason: `choose a ${data.name} subclass (you reached ${data.name} level ${entry.level}; the subclass comes at ${data.name} level ${data.subclassLevel})`,
      citation: `PHB 2024 "${data.name}: ${data.name} Subclass"`,
      have: 0,
      need: 1,
      classId: data.id,
      // The subclass select lives on Class & Features (the Level Up page only links to it).
      fix: { ...FIX_BUILD, anchor: `subclass-${data.id}` },
    });
  }
  for (const slot of unfilledFeatSlots(character)) {
    const className = slot.classId ? getClass(slot.classId)?.name : undefined;
    add({
      id: slot.classId ? `slot:feat:${slot.level}:${slot.classId}` : `slot:feat:${slot.level}`,
      area: 'level',
      severity: 'required',
      label: `Level ${slot.level} feat${className ? ` (${className})` : ''}`,
      reason: `take the Ability Score Improvement feat or another feat you qualify for${className ? ` (${className} level ${slot.level})` : ` (level ${slot.level})`}`,
      citation: 'PHB 2024 "Ability Score Improvement"',
      have: 0,
      need: 1,
      ...(slot.classId ? { classId: slot.classId } : {}),
      fix: { ...FIX_LEVEL_UP, anchor: 'feat-slots' },
    });
  }
  // The picks inside a feat already taken in a slot (G-02): its ability increase, Skill Expert's skill and Expertise, Keen Mind and Observant's skill.
  // Recommended, like the other origin and import gaps: the Level Up dialog enforces them when the feat is taken, an import or an old save may not.
  for (const owedPicks of pendingSlotFeatPicks(character)) {
    add({
      id: `feat-picks:${owedPicks.level}:${owedPicks.featId}`,
      area: 'level',
      severity: 'recommended',
      label: `${owedPicks.featName} picks`,
      reason: `pick ${owedPicks.parts.join(' and ')} for ${owedPicks.featName} (level ${owedPicks.level} feat)`,
      citation: `PHB 2024 "${owedPicks.featName}" feat`,
      have: owedPicks.have,
      need: owedPicks.need,
      fix: { ...FIX_LEVEL_UP, anchor: 'feat-slots' },
    });
  }
  if (levelingMode(character) === 'xp' && canLevelUp(character)) {
    const level = clampLevel(character.level);
    const behind = xpProgress(character).levelsBehind;
    add({
      id: `level-up:${level + 1}`,
      area: 'level',
      severity: 'recommended',
      label: `Level ${level + 1} earned`,
      reason:
        behind >= 2
          ? `apply level ${level + 1} (your XP has earned ${behind} levels; apply them one at a time)`
          : `apply level ${level + 1} (your XP has reached its threshold)`,
      citation: 'PHB 2024 "Character Advancement" and "Experience Points"',
      fix: FIX_LEVEL_UP,
    });
  }
  const unrecorded = unrecordedHpLevels(character);
  if (character.houseRules?.rolledHp === true) {
    // With the rolled HP house rule an unrecorded level really is a missing value.
    for (const level of unrecorded) {
      add({
        id: `hp-unrecorded:${level}`,
        area: 'level',
        severity: 'recommended',
        label: `Level ${level} Hit Points`,
        reason: `record the Hit Points you rolled for level ${level}`,
        citation: 'PHB 2024 "Gaining a Level"',
        fix: FIX_LEVEL_UP,
      });
    }
  } else if (unrecorded.length > 0) {
    // The fixed value applies on its own, so nothing is owed (PHB 2024 "Gaining a Level").
    add({
      id: 'hp-unrecorded',
      area: 'level',
      severity: 'info',
      label: 'Hit Points use the fixed value',
      reason: `${unrecorded.length} ${plural(unrecorded.length, 'level has', 'levels have')} no recorded Hit Point choice, so the fixed value applies`,
      citation: 'PHB 2024 "Gaining a Level"',
      fix: FIX_LEVEL_UP,
    });
  }
  const level = clampLevel(character.level);
  if (level < MAX_LEVEL && proficiencyBonus(level + 1) > proficiencyBonus(level)) {
    add({
      id: 'pb-next',
      area: 'level',
      severity: 'info',
      label: 'Proficiency Bonus rises next level',
      reason: `level ${level + 1} raises your Proficiency Bonus from ${formatSigned(proficiencyBonus(level))} to ${formatSigned(proficiencyBonus(level + 1))}`,
      citation: 'PHB 2024 "Character Advancement"',
      fix: FIX_LEVEL_UP,
    });
  }

  // Spells: cantrips, spellbook and prepared per caster class, Mystic Arcanum, illegal spells.
  const spellLabel = { cantrips: 'cantrips', spellbook: 'spellbook spells', prepared: 'prepared spells' } as const;
  for (const item of setup) {
    if (item.kind === 'class-skills') continue;
    const classId = item.classId ?? initialId ?? '';
    const className = getClass(classId)?.name;
    add({
      id: `spells:${item.kind}:${classId}`,
      area: 'spells',
      severity: 'required',
      // G-08: always name the class; the count appears once (the Assistant title adds "N of M chosen").
      label: `${className ?? ''} ${spellLabel[item.kind]}`.trim(),
      reason: `pick ${item.need - item.have} more ${className ? `${className} ` : ''}${spellLabel[item.kind]}`,
      citation:
        item.kind === 'spellbook'
          ? 'PHB 2024 "Wizard: Spellbook"'
          : `PHB 2024 "${className ?? 'Class'}" features table (${item.kind === 'cantrips' ? 'Cantrips' : 'Prepared Spells'})`,
      have: item.have,
      need: item.need,
      ...(classId ? { classId } : {}),
      fix: { ...FIX_SPELLS, anchor: `spell-picks-${classId}-${item.kind}` },
      wizardStep: 'spells',
      wizardId: `${item.kind}-${item.classId ?? ''}`,
    });
  }
  for (const pick of pendingSpellPicks(character).filter((p) => p.kind === 'mystic-arcanum')) {
    add({
      id: `mystic-arcanum:${pick.spellLevel}`,
      area: 'spells',
      severity: 'required',
      label: spellPickLabel(pick),
      reason: `choose your level ${pick.spellLevel} Mystic Arcanum spell`,
      citation: 'PHB 2024 "Warlock: Mystic Arcanum"',
      have: pick.have,
      need: pick.need,
      classId: 'warlock',
      fix: { ...FIX_SPELLS, subTab: 'summary', anchor: 'mystic-arcanum' },
    });
  }
  const illegal = illegalSpellSelections(character);
  if (illegal.length > 0) {
    add({
      id: 'illegal-spells',
      area: 'spells',
      severity: 'recommended',
      label: 'Spells not on your class list',
      reason: `remove or replace ${illegal.length} stored ${plural(illegal.length, 'spell that is', 'spells that are')} not on your class spell list`,
      citation: 'PHB 2024 "Spellcasting": class spell lists',
      have: 0,
      need: illegal.length,
      fix: { ...FIX_SPELLS, anchor: 'illegal-spells' },
    });
  }

  // More picks than the class grants (G-04): after Level Undo, a class change or an import. Recommended, never auto-removed; the fix opens the picker.
  if (mode === 'sheet') {
    for (const over of overAllocations(character)) {
      add({
        id: `over:${over.id}`,
        area: over.page === 'spells' ? 'spells' : 'class',
        severity: 'recommended',
        label: `Too many ${over.label}`,
        reason: `you have ${over.over} more ${over.label} than your class allows; remove ${over.over}`,
        citation: over.id.startsWith('choice:')
          ? (CLASS_CHOICE_GRANTS.find((g) => `choice:${g.key}` === over.id)?.source ?? 'PHB 2024 class features')
          : 'PHB 2024 class features tables',
        have: over.have,
        need: over.need,
        ...(over.classId ? { classId: over.classId } : {}),
        fix: { page: over.page, ...(over.subTab ? { subTab: over.subTab } : {}), anchor: over.anchor },
      });
    }
  }

  // Multiclass prerequisites on an imported or edited character (G-15): 13 in the primary ability of every class held. Informational, and
  // off when the allowIllegalMulticlass house rule is on (the player chose to ignore the prerequisite).
  if (mode === 'sheet' && character.houseRules?.allowIllegalMulticlass !== true) {
    const failing = multiclassPrerequisiteFailures(character);
    if (failing.length > 0) {
      const names = failing.map((a) => ABILITY_NAMES[a]);
      add({
        id: 'multiclass-prerequisites',
        area: 'class',
        severity: 'info',
        label: 'Multiclass prerequisites',
        reason: `your ${names.join(' and ')} ${failing.length === 1 ? 'is' : 'are'} below 13, the score every class you hold needs in its primary ability`,
        citation: 'PHB 2024 "Multiclassing": Prerequisites',
        fix: FIX_IDENTITY,
        stateKey: failing.slice().sort().join(','),
      });
    }
  }

  // A pick another source already grants, made so by a later change or an import (G-11). One item per kind, naming the source in its
  // reason. Informational where the pick still stands; recommended where it no longer counts and a replacement is owed. Nothing is removed.
  if (mode === 'sheet') {
    const byKind = new Map<DuplicateFlag['kind'], DuplicateFlag[]>();
    for (const flag of characterDuplicateFlags(character)) byKind.set(flag.kind, [...(byKind.get(flag.kind) ?? []), flag]);
    for (const [kind, flags] of byKind) {
      const spec = DUPLICATE_KINDS[kind];
      add({
        id: `duplicate:${kind}`,
        area: spec.area,
        severity: spec.recommended ? 'recommended' : 'info',
        label: `Duplicate ${spec.label}`,
        reason: `${flags[0].text.replace(/\.$/, '')}${flags.length > 1 ? ` (${flags.length - 1} more: ${flags.slice(1).map((f) => f.item).join(', ')})` : ''}`,
        citation: spec.citation,
        fix: spec.fix,
        // Returns when the set of doubled picks changes.
        stateKey: flags.map((f) => f.item).sort().join(','),
      });
    }
  }

  // Companion owed by a class feature but not on the sheet (Beast Master Primal Companion).
  if (primalCompanionMissing(character)) {
    add({
      id: 'primal-companion',
      area: 'class',
      severity: 'recommended',
      label: 'Primal Companion',
      reason: 'add your Beast Master Primal Companion on the Companions page',
      citation: 'PHB 2024 "Beast Master: Primal Companion" (level 3)',
      classId: 'ranger',
      fix: { ...FIX_COMPANIONS, anchor: 'primal-companion' },
    });
  }

  // Dangling state (AS-16): info only, never counted in the badge. Verified book wording only (dangling-state.ts).
  for (const note of danglingStateNotes(character)) {
    add({
      id: `dangling:${note.id}`,
      area: 'equipment',
      severity: 'info',
      label: note.label,
      reason: note.reason,
      citation: note.citation,
      fix: { ...FIX_INVENTORY, anchor: note.anchor },
      stateKey: note.stateKey,
    });
  }

  // Equipment gaps of the wizard's draft (wizard mode only).
  if (mode === 'wizard') {
    const classId = classes[0]?.id;
    const equipment = (entry: string, id: string): void =>
      add({
        id,
        area: 'equipment',
        severity: 'recommended',
        label: entry,
        reason: `you have not picked your ${entry} (you would start without it)`,
        citation: 'PHB 2024 "Choose Starting Equipment"',
        fix: FIX_INVENTORY,
        wizardStep: 'equipment',
      });
    if (classId && extras.classOption) {
      const option = classEquipmentOptions(classId).find((o) => o.id === extras.classOption);
      if (option) {
        for (const entry of resolveOptionItems(option, extras.classPicks ?? {}).missing) equipment(entry, `equipment-${entry}`);
      }
    }
    // A background package entry that offers a pick (Acolyte Holy Symbol, Wayfarer Gaming Set).
    const bgSel = character.backgroundSelection;
    const bg = getBackground(bgSel?.id);
    if (bg && bgSel?.equipmentChoice === 'A') {
      for (const entry of backgroundPickEntries(bg)) {
        if (extras.classPicks?.[BACKGROUND_PICK_PREFIX + entry]) continue;
        equipment(entry, `background-equipment-${entry}`);
      }
    }
  }

  // Required first, then recommended, then info; emission order holds within a severity.
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => SEVERITY_RANK[a.item.severity] - SEVERITY_RANK[b.item.severity] || a.index - b.index)
    .map(({ item }) => item);
}
