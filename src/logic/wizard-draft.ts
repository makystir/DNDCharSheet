import { getClass } from '../data/classes';
import { getBackground } from '../data/backgrounds';
import { getSpecies } from '../data/species';
import { spellsForClass } from '../data/spells';
import type { SkillId } from '../types/character';
import { standardArray } from './ability-score-generation';
import { originFeatNeeds, sanitizeFeatChoices, versatileFeatAllowed } from './origin-feats';
import { dropDuplicateSkillPicks } from './skill-picks';
import { sanitizePactTome } from './pact-tome';
import { classEquipmentOptions } from './starting-equipment';
import { normalizeStartingState, startingRulesFrom } from './starting-equipment-plan';

/**
 * A saved, unfinished character-creation wizard, so closing or reloading the
 * page doesn't throw away a build in progress. Pure helpers over a Storage
 * (localStorage in the app, an in-memory stub in tests). A draft that doesn't
 * look like one this version wrote, or names a class/background/species the
 * app doesn't know, is discarded rather than half-applied.
 */

export const WIZARD_DRAFT_KEY = 'dnd-wizard-draft-v1';

export interface WizardDraft {
  v: 1;
  savedAt: number;
  step: number;
  furthest: number;
  /** Step ids at save time (optional: older drafts stored only numeric indexes into the old step order). */
  stepId?: string;
  furthestId?: string;
  name: string;
  classId: string;
  backgroundId: string;
  allocation: Record<string, number>;
  speciesId: string;
  speciesChoices: Record<string, string>;
  chosenLanguages: string[];
  grantedLanguages: string[];
  toolProficiency: string;
  skillChoices: string[];
  /** Spells step picks; pactTome holds the Warlock Book of Shadows picks (optional: older drafts have none). */
  spellPicks: { cantrips?: string[]; prepared?: string[]; spellbook?: string[]; pactTome?: { cantrips?: string[]; rituals?: string[] } };
  abilityMethod: 'standard-array' | 'point-buy' | 'roll';
  arrayAssignment: Record<string, number>;
  pointBuyScores: Record<string, number>;
  rolledPool: number[] | null;
  rolledAssignment: Record<string, number>;
  gender: 'male' | 'female' | 'neutral';
  alignment: string;
  details: Record<string, string>;
  equipmentChoice: 'A' | 'B';
  classOption: string;
  classPicks: Record<string, string>;
  cart: Record<string, number>;
  /** House rules for the starting equipment (optional: older drafts have none: merge duplicates ON, sell back OFF). */
  startRules?: { mergeDuplicates?: boolean; sellBack?: boolean };
  /** Pieces sold back per starting-equipment line (optional: older drafts have none). */
  sellBack?: Record<string, number>;
  trinketRoll: number | null;
  /** Class Features step picks (optional: older drafts have none). */
  features?: {
    fightingStyle?: string;
    classChoices?: Record<string, string[]>;
    expertise?: string[];
    weaponMasteries?: string[];
  };
  /** Origin feat picks (background feat, Human Versatile). Optional: older drafts have none. */
  origin?: DraftOriginPicks;
  /** The ability score roll variant and its grid / roll details (FLOW-12). Optional: older drafts have none (standard 4d6). */
  roll?: DraftRoll;
  /** Quick build mode (item 31). Optional: older drafts have none and resume as step by step. */
  quick?: boolean;
  /** The class, background and species Quick build last applied its defaults for. Optional. */
  quickAppliedFor?: { classId: string; backgroundId: string; speciesId: string };
}

/** Roll variants the Ability Scores step offers (PHB 2024 p.38 is the standard 4d6; the rest are house rules). */
export const DRAFT_ROLL_VARIANTS = ['standard', '2d6-plus-6', '4d6-reroll-ones', '5d6-drop-two', 'grid-3d6', 'grid-4d6', 'min-total-70', '3d6-twelve-keep-six'] as const;

/** The roll variant a draft was using, with the grid and the extra roll details the step shows. */
export interface DraftRoll {
  variant: string;
  gridCells?: number[];
  gridLineId?: string;
  info?: { kind: 'twelve'; rolls: number[] } | { kind: 'min-total'; attempts: number };
}

/** The proficiency picks of one Origin feat, as a draft stores them. */
export interface DraftFeatPicks {
  skills?: string[];
  tools?: string[];
  /** Magic Initiate picks (cantrips, level 1 spell, ability). Optional: older drafts have none. */
  spells?: { cantrips?: string[]; level1?: string[]; ability?: string };
}

export interface DraftOriginPicks {
  /** Picks for the background's Origin feat (Crafter, Musician, Skilled). */
  backgroundPicks?: DraftFeatPicks;
  /** The Human Versatile Origin feat id. */
  versatileFeat?: string;
  versatilePicks?: DraftFeatPicks;
}

function isSpellPicks(v: unknown): boolean {
  return (
    isObj(v) &&
    (v.cantrips === undefined || isStrArr(v.cantrips)) &&
    (v.level1 === undefined || isStrArr(v.level1)) &&
    (v.ability === undefined || typeof v.ability === 'string')
  );
}

function isFeatPicks(v: unknown): boolean {
  return v === undefined || (isObj(v) && (v.skills === undefined || isStrArr(v.skills)) && (v.tools === undefined || isStrArr(v.tools)) && (v.spells === undefined || isSpellPicks(v.spells)));
}

/** A well-formed (optional) Origin picks block. */
function isOrigin(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  return (
    isFeatPicks(v.backgroundPicks) &&
    isFeatPicks(v.versatilePicks) &&
    (v.versatileFeat === undefined || typeof v.versatileFeat === 'string')
  );
}

/** A well-formed (optional) Pact of the Tome pick block. */
function isTomePicks(v: unknown): boolean {
  return v === undefined || (isObj(v) && (v.cantrips === undefined || isStrArr(v.cantrips)) && (v.rituals === undefined || isStrArr(v.rituals)));
}

/** A well-formed (optional) Class Features block. */
function isFeatures(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  return (
    (v.fightingStyle === undefined || typeof v.fightingStyle === 'string') &&
    (v.classChoices === undefined || (isObj(v.classChoices) && Object.values(v.classChoices).every(isStrArr))) &&
    (v.expertise === undefined || isStrArr(v.expertise)) &&
    (v.weaponMasteries === undefined || isStrArr(v.weaponMasteries))
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isNumRecord = (v: unknown) => isObj(v) && Object.values(v).every((x) => typeof x === 'number' && Number.isFinite(x));
const isStrRecord = (v: unknown) => isObj(v) && Object.values(v).every((x) => typeof x === 'string');
const isInt = (v: unknown, min: number) => typeof v === 'number' && Number.isInteger(v) && v >= min;

/** True when `value` is a well-formed draft naming only known content. */
export function isWizardDraft(value: unknown): value is WizardDraft {
  if (!isObj(value) || value.v !== 1) return false;
  const d = value;
  const known =
    typeof d.classId === 'string' &&
    (d.classId === '' || getClass(d.classId) !== undefined) &&
    typeof d.backgroundId === 'string' &&
    (d.backgroundId === '' || getBackground(d.backgroundId) !== undefined) &&
    typeof d.speciesId === 'string' &&
    (d.speciesId === '' || getSpecies(d.speciesId) !== undefined);
  const spellPicks = d.spellPicks;
  return (
    known &&
    isInt(d.savedAt, 0) &&
    isInt(d.step, 0) &&
    isInt(d.furthest, 0) &&
    (d.stepId === undefined || typeof d.stepId === 'string') &&
    (d.furthestId === undefined || typeof d.furthestId === 'string') &&
    typeof d.name === 'string' &&
    isNumRecord(d.allocation) &&
    isStrRecord(d.speciesChoices) &&
    isStrArr(d.chosenLanguages) &&
    isStrArr(d.grantedLanguages) &&
    typeof d.toolProficiency === 'string' &&
    isStrArr(d.skillChoices) &&
    isObj(spellPicks) &&
    ['cantrips', 'prepared', 'spellbook'].every((k) => spellPicks[k] === undefined || isStrArr(spellPicks[k])) &&
    isTomePicks(spellPicks.pactTome) &&
    (d.abilityMethod === 'standard-array' || d.abilityMethod === 'point-buy' || d.abilityMethod === 'roll') &&
    isNumRecord(d.arrayAssignment) &&
    isNumRecord(d.pointBuyScores) &&
    (d.rolledPool === null || (Array.isArray(d.rolledPool) && d.rolledPool.every((x) => isInt(x, 1)))) &&
    isNumRecord(d.rolledAssignment) &&
    (d.gender === 'male' || d.gender === 'female' || d.gender === 'neutral') &&
    typeof d.alignment === 'string' &&
    isStrRecord(d.details) &&
    (d.equipmentChoice === 'A' || d.equipmentChoice === 'B') &&
    typeof d.classOption === 'string' &&
    isStrRecord(d.classPicks) &&
    isNumRecord(d.cart) &&
    (d.sellBack === undefined || isNumRecord(d.sellBack)) &&
    (d.startRules === undefined ||
      (isObj(d.startRules) &&
        (d.startRules.mergeDuplicates === undefined || typeof d.startRules.mergeDuplicates === 'boolean') &&
        (d.startRules.sellBack === undefined || typeof d.startRules.sellBack === 'boolean'))) &&
    (d.trinketRoll === null || (isInt(d.trinketRoll, 1) && (d.trinketRoll as number) <= 100)) &&
    isFeatures(d.features) &&
    isOrigin(d.origin) &&
    (d.roll === undefined || isObj(d.roll))
  );
}

/**
 * The wizard's step order before Ability Scores and Equipment moved ahead of
 * Class Features. A draft saved then has only numeric `step` / `furthest`
 * indexes into this list (minus any conditional step the class lacks).
 */
const LEGACY_STEP_ORDER = [
  'class',
  'background',
  'species',
  'skills',
  'features',
  'abilities',
  'spells',
  'details',
  'equipment',
  'review',
];

/**
 * Where a saved draft resumes in the current step list (`stepIds`, already
 * filtered for the class). Uses the saved step ids; a legacy draft without ids
 * is translated from its old numeric index. A step the class no longer has
 * clamps to a valid index.
 */
export function resolveDraftStep(draft: WizardDraft, stepIds: string[]): { step: number; furthest: number } {
  const last = Math.max(stepIds.length - 1, 0);
  const legacy = LEGACY_STEP_ORDER.filter((id) => stepIds.includes(id));
  const locate = (id: string | undefined, legacyIndex: number): number => {
    const target = id ?? legacy[Math.min(legacyIndex, legacy.length - 1)];
    const at = stepIds.indexOf(target);
    return at >= 0 ? at : Math.min(legacyIndex, last);
  };
  return { step: locate(draft.stepId, draft.step), furthest: locate(draft.furthestId, draft.furthest) };
}

/** The draft's roll block, cleaned: a known variant, grid cells that are dice totals, plain roll info. Undefined when nothing valid is left. */
function sanitizeRoll(value: unknown): DraftRoll | undefined {
  if (!isObj(value) || typeof value.variant !== 'string' || !(DRAFT_ROLL_VARIANTS as readonly string[]).includes(value.variant)) return undefined;
  const out: DraftRoll = { variant: value.variant };
  const scores = (v: unknown, size?: number): number[] | undefined =>
    Array.isArray(v) && v.every((x) => isInt(x, 1) && (x as number) <= 99) && (size === undefined || v.length === size) ? (v as number[]) : undefined;
  const cells = scores(value.gridCells, 36);
  if (cells) out.gridCells = cells;
  if (cells && typeof value.gridLineId === 'string' && value.gridLineId.length <= 20) out.gridLineId = value.gridLineId;
  const info = value.info;
  if (isObj(info) && info.kind === 'twelve') {
    const rolls = scores(info.rolls, 12);
    if (rolls) out.info = { kind: 'twelve', rolls };
  } else if (isObj(info) && info.kind === 'min-total' && isInt(info.attempts, 1)) {
    out.info = { kind: 'min-total', attempts: info.attempts as number };
  }
  return out;
}

/** Keep only assignment entries that point at a distinct, existing pool index. */
function clampAssignment(assignment: Record<string, number>, poolSize: number): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>();
  for (const [ability, idx] of Object.entries(assignment)) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= poolSize || used.has(idx)) continue;
    used.add(idx);
    out[ability] = idx;
  }
  return out;
}

/**
 * The draft's Origin feat picks, cleaned: only a Human keeps a Versatile feat, it must be an
 * Origin feat the background does not already give (PHB 2024 L8364), picks are kept only
 * for a feat that asks for them (at most its count), and a skill the background grants is
 * dropped. Undefined when nothing is left.
 */
function sanitizeOrigin(d: WizardDraft): DraftOriginPicks | undefined {
  const o = d.origin;
  if (!o) return undefined;
  const background = getBackground(d.backgroundId || undefined);
  const clean = (featId: string | undefined, picks: DraftFeatPicks | undefined): DraftFeatPicks | undefined => {
    if (!featId || !picks) return undefined;
    const needs = originFeatNeeds(featId);
    // Magic Initiate: keep only real spells of the feat's list, at most 2 cantrips and 1 level 1 spell.
    if (needs.spellList) {
      const choices = sanitizeFeatChoices({ spells: picks.spells });
      const list = new Set(spellsForClass(needs.spellList).map((s) => s.id as string));
      const s = choices?.spells;
      if (!s) return undefined;
      const spells = { cantrips: s.cantrips.filter((id) => list.has(id)), level1: s.level1.filter((id) => list.has(id)), ...(s.ability ? { ability: s.ability } : {}) };
      return spells.cantrips.length + spells.level1.length > 0 || spells.ability ? { spells } : undefined;
    }
    const cap = needs.tools > 0 ? needs.tools : needs.skillsOrTools;
    if (cap === 0) return undefined;
    const choices = sanitizeFeatChoices(picks);
    const skills = needs.skillsOrTools > 0 ? (choices?.skills ?? []).filter((s) => !(background?.skills as readonly string[] | undefined)?.includes(s)) : [];
    const tools = (choices?.tools ?? []).filter((t) => needs.skillsOrTools > 0 || needs.toolOptions.includes(t));
    const room = [...skills, ...tools].slice(0, cap);
    const out: DraftFeatPicks = {};
    const keptSkills = skills.filter((s) => room.includes(s));
    const keptTools = tools.filter((t) => room.includes(t));
    if (keptSkills.length > 0) out.skills = keptSkills;
    if (keptTools.length > 0) out.tools = keptTools;
    return Object.keys(out).length > 0 ? out : undefined;
  };
  const out: DraftOriginPicks = {};
  const backgroundPicks = clean(background?.originFeatId, o.backgroundPicks);
  if (backgroundPicks) out.backgroundPicks = backgroundPicks;
  if (d.speciesId === 'human' && o.versatileFeat && versatileFeatAllowed(o.versatileFeat, background?.originFeatId)) {
    out.versatileFeat = o.versatileFeat;
    const picks = clean(o.versatileFeat, o.versatilePicks);
    if (picks) out.versatilePicks = picks;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The draft's spell picks with the Pact of the Tome block cleaned: only a Warlock keeps it, with real
 * cantrips and level 1 Ritual spells (at most 3 and 2). Everything else is returned unchanged.
 */
function sanitizeDraftSpellPicks(d: WizardDraft): WizardDraft['spellPicks'] {
  const { pactTome, ...rest } = d.spellPicks;
  if (!pactTome || d.classId !== 'warlock') return rest;
  const holder = { pactTome } as Record<string, unknown>;
  sanitizePactTome(holder);
  return holder.pactTome ? { ...rest, pactTome: holder.pactTome as { cantrips?: string[]; rituals?: string[] } } : rest;
}

/**
 * Make a well-formed draft safe to resume (FLOW-20). `isWizardDraft` checks the
 * shapes; this checks the values against the content they point at:
 * - `classOption` must be one of the class's starting-equipment options (else 'A');
 * - ability-score assignment indexes must exist in the pool and be used once;
 * - the cart is trimmed to the starting gold (class option gold + background gold,
 *   PHB 2024 "Choose Starting Equipment"), so a hand-edited or stale draft cannot overspend;
 * - class or species skill picks that duplicate the background are dropped, and
 *   duplicate class picks collapse (see skill-picks.ts).
 * Valid drafts come back unchanged.
 */
export function sanitizeWizardDraft(d: WizardDraft): WizardDraft {
  const options = classEquipmentOptions(d.classId);
  const option = options.find((o) => o.id === d.classOption);
  const classOption = option ? d.classOption : 'A';
  const background = getBackground(d.backgroundId || undefined);
  // The purse is the starting gold plus duplicate refunds and sell-backs (house rules), so the cart and
  // the sell-backs are cleaned against the same plan the wizard uses.
  const rules = startingRulesFrom(d.startRules);
  const { cart, sellBack } = normalizeStartingState({
    classId: d.classId,
    classOption,
    classPicks: d.classPicks,
    background,
    backgroundChoice: d.equipmentChoice,
    toolProficiency: d.toolProficiency,
    rules,
    sellBack: d.sellBack ?? {},
    cart: d.cart,
  });
  const origin = sanitizeOrigin(d);
  const picks = dropDuplicateSkillPicks({
    backgroundId: d.backgroundId,
    speciesId: d.speciesId,
    speciesChoices: d.speciesChoices,
    classSkills: d.skillChoices as SkillId[],
    originSkills: [...(origin?.backgroundPicks?.skills ?? []), ...(origin?.versatilePicks?.skills ?? [])] as SkillId[],
  });
  // Quick build fields (item 31): a bad value means step by step with no applied marker; the draft still loads.
  const quickRaw = d.quickAppliedFor as unknown;
  const quickMarker =
    d.quick === true &&
    isObj(quickRaw) &&
    typeof quickRaw.classId === 'string' &&
    typeof quickRaw.backgroundId === 'string' &&
    typeof quickRaw.speciesId === 'string'
      ? { classId: quickRaw.classId, backgroundId: quickRaw.backgroundId, speciesId: quickRaw.speciesId }
      : undefined;
  const classList = getClass(d.classId);
  const classSkills = classList
    ? picks.classSkills.filter((s) => classList.skillChoices.from === 'any' || classList.skillChoices.from.includes(s))
    : [];
  const out: WizardDraft = {
    ...d,
    classOption,
    cart,
    ...(d.sellBack === undefined && Object.keys(sellBack).length === 0 ? {} : { sellBack }),
    arrayAssignment: clampAssignment(d.arrayAssignment, standardArray().length),
    rolledAssignment: clampAssignment(d.rolledAssignment, d.rolledPool?.length ?? 0),
    spellPicks: sanitizeDraftSpellPicks(d),
    skillChoices: classSkills.slice(0, classList?.skillChoices.count ?? 0),
    speciesChoices: picks.speciesChoices,
    origin,
    ...(d.roll === undefined ? {} : { roll: sanitizeRoll(d.roll) }),
  };
  if (d.quick === true) out.quick = true;
  else delete out.quick;
  if (quickMarker) out.quickAppliedFor = quickMarker;
  else delete out.quickAppliedFor;
  return out;
}

/** Whether a draft holds anything worth resuming (a class or a name). */
export const draftHasProgress = (d: WizardDraft): boolean => d.classId !== '' || d.name.trim() !== '';

export function loadWizardDraft(storage: Storage | undefined = globalThis.localStorage): WizardDraft | null {
  try {
    const raw = storage?.getItem(WIZARD_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isWizardDraft(parsed) ? parsed : null;
  } catch {
    // Unreadable storage or corrupt JSON: behave as if there is no draft.
    return null;
  }
}

export function saveWizardDraft(draft: WizardDraft, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the draft is a convenience, so creation goes on.
  }
}

export function clearWizardDraft(storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.removeItem(WIZARD_DRAFT_KEY);
  } catch {
    // Nothing to do: a blocked storage has no draft to clear.
  }
}
