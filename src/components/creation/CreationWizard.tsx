import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import type { Ability, Character, ClassSpellcasting, FeatSelection, SkillId } from '../../types/character';
import {
  ABILITIES,
  ABILITY_ABBR,
  ABILITY_NAMES,
  ALIGNMENTS,
} from '../../types/character';
import { CLASS_LIST, getClass } from '../../data/classes';
import type { ClassId } from '../../data/classes';
import { SPECIES_LIST, getSpecies } from '../../data/species';
import type { SpeciesChoiceSpec, SpeciesId } from '../../data/species';
import { BACKGROUND_LIST, getBackground } from '../../data/backgrounds';
import type { BackgroundId } from '../../data/backgrounds';
import { BackgroundDetails } from './BackgroundDetails';
import { ClassCompare } from './ClassCompare';
import { SpeciesDetails } from './SpeciesDetails';
import { EquipmentStep } from './EquipmentStep';
import {
  cartCopper,
  cartItems,
  classEquipmentOptions,
  grantStartingEquipment,
  newItemId,
  trinketItem,
} from '../../logic/starting-equipment';
import type { Cart, ClassOptionId } from '../../logic/starting-equipment';
import {
  DEFAULT_STARTING_RULES,
  buildStartingPlan,
  normalizeStartingState,
  purseBreakdown,
  startingRulesFrom,
} from '../../logic/starting-equipment-plan';
import type { StartingInput, StartingRules } from '../../logic/starting-equipment-plan';
import { createCharacter } from '../../storage/character-store';
import { abilityModifier } from '../../logic/abilities';
import {
  pointBuyCost,
  pointBuyTotalCost,
  isPointBuyValid,
  standardArray,
  rollAbilityScoreSet,
  POINT_BUY_BUDGET,
  POINT_BUY_MIN_SCORE,
  POINT_BUY_MAX_SCORE,
} from '../../logic/ability-score-generation';
import {
  applyBackground,
  isBackgroundAbilityAllocationValid,
  type BackgroundAbilityAllocation,
} from '../../logic/backgrounds';
import {
  knownLanguages,
  featureLanguageGrants,
  LANGUAGES,
  CREATION_LANGUAGE_CHOICES,
} from '../../logic/languages';
import {
  generateName,
  generateAppearance,
  generateDeity,
  generateAge,
} from '../../logic/personal-details-generation';
import {
  generateDescription,
  generateFlaw,
  generateIdeal,
  generateLongTermGoal,
  generateProfile,
  generateShortTermGoal,
} from '../../logic/character-description';
import { allDeityOptions } from '../../logic/deity-recommendations';
import { DeitySuggestions } from './DeitySuggestions';
import type { NameGender } from '../../data/name-tables';
import { createDefaultRng } from '../../logic/random';
import { useRollingHouseRules } from '../../hooks/useRollingHouseRules';
import {
  ROLLING_HOUSE_RULES,
  gridLines,
  gridLineScores,
  rollFiveDropTwoScore,
  rollGrid,
  rollHeroicScore,
  rollMinTotalSet,
  rollRerollOnesScore,
  rollSix,
  rollTwelveKeepSix,
  GRID_SIZE,
  MIN_TOTAL_70,
} from '../../logic/house-rule-rolling';
import type { GridDice, RollingHouseRuleId } from '../../logic/house-rule-rolling';
import { formatSigned, type Breakdown } from '../../logic/breakdown';
import {
  classGuidance,
  abilityHints,
  recommendedArray,
  suggestedBackgrounds,
} from '../../logic/class-guidance';
import {
  ABILITY_METHOD_INFO,
  ABILITY_METHOD_SOURCE,
  ALIGNMENT_INFO,
  CLASS_OVERVIEW,
  EVIL_ALIGNMENT_NOTE,
  PAST_PROMPTS,
  PAST_PROMPTS_SOURCE,
  isEvilAlignment,
  speciesLanguageSuggestions,
  suggestedBackgroundIncrease,
  suggestedSpeciesSpellAbility,
} from '../../logic/creation-guidance';
import { resolveAbilityTooltip, resolveSkillTooltip } from '../../logic/tooltip-content';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { SKILLS } from '../../types/character';
import type { SkillId as WizardSkillId } from '../../types/character';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { SegmentedControl } from '../shared/SegmentedControl';
import { StepIndicator } from '../combat/StepIndicator';
import { choiceOptions } from '../pages/sheet-helpers';
import { SkillsStep } from './SkillsStep';
import {
  dropDuplicateSkillPicks,
  skillsAlreadyGranted,
  type RemovedSkillPick,
  type SkillPickDraft,
  type SkillPickKind,
} from '../../logic/skill-picks';
import { SpellsStep } from './SpellsStep';
import { pactTomePicks, type WizardSpellPicks } from '../../logic/pact-tome';
import { parseInvocationEntry } from '../../logic/class-choices';
import { ReviewStep } from './ReviewStep';
import {
  clearWizardDraft,
  draftHasProgress,
  loadWizardDraft,
  resolveDraftStep,
  sanitizeWizardDraft,
  saveWizardDraft,
  type DraftFeatPicks,
  type WizardDraft,
} from '../../logic/wizard-draft';
import { getSpell, type SpellId } from '../../data/spells';
import { highElfSwapOptions } from '../../logic/granted-spells';
import { startingChoicesFor } from '../../logic/starting-choices';
import {
  backgroundOpenItems,
  creationOpenItems,
  speciesOpenItems,
  type CreationOpenItem,
  type ReviewEditTarget,
} from '../../logic/creation-open-items';
import {
  applyWizardFeatures,
  extractWizardFeatures,
  pruneExpertise,
  hasCreationFeatures,
  prefillMonkToolPick,
  type WizardFeatures,
} from '../../logic/creation-features';
import { ClassFeaturesStep } from './ClassFeaturesStep';
import { OriginFeatChoices, type OriginFeatPicks } from './OriginFeatChoices';
import { LanguagePicker } from './LanguagePicker';
import { BackgroundToolPicker } from './BackgroundToolPicker';
import { VersatileFeatPicker } from './VersatileFeatPicker';
import {
  EMPTY_ORIGIN_PICKS,
  originFeatHasPicks,
  originFeatNeeds,
  versatileFeatAllowed,
} from '../../logic/origin-feats';
import { BACKGROUND_PICK_PREFIX, backgroundEquipmentPicks } from '../../logic/backgrounds';
import { OpenItemsNotice } from './OpenItemsNotice';
import { pickOptions, proficienciesAlreadyGranted, removedPickText, type PickSource, type RemovedPick } from '../../logic/proficiency-granted';
import { reconcileWizardDuplicates } from '../../logic/wizard-duplicates';
import { getWeapon } from '../../data/weapons';
import { choiceGrantedProficiencies, extraCantripLabel, extraCantrips } from '../../logic/class-choice-effects';
import { capCantripPicks, startingSpellPools } from '../../logic/starting-spells';
import { arrayAssignmentFor, quickFeaturePicks, quickPlan, sameQuickTriple, type QuickTriple } from '../../logic/quick-build';
import styles from './CreationWizard.module.css';

export interface CreationWizardProps {
  /** Called with the finished, valid character when the player completes the flow. */
  onComplete: (character: Character) => void;
  /** Called when the player cancels/aborts the wizard. */
  onCancel: () => void;
  /** 'quick' starts in Quick build (class, background and species, then suggested defaults). Default: step by step. */
  initialMode?: 'quick' | 'detailed';
}

/** The steps a Quick build asks for before it applies its defaults. */
const QUICK_STEPS: StepId[] = ['class', 'background', 'species', 'review'];

/**
 * The guided steps, in order. Data-driven: renderers, validation and the
 * indicator all key off the step id, so a conditional step (e.g. Spells) can be
 * inserted by adding an entry here.
 */
type StepId =
  | 'class'
  | 'background'
  | 'species'
  | 'skills'
  | 'features'
  | 'abilities'
  | 'spells'
  | 'details'
  | 'equipment'
  | 'review';
// Order: Class, Background, Species, Skills, Ability Scores, Class Features,
// Equipment, Spells, Details, Review.
/** One line under each step title: what this step decides (simplicity pass 2, item 25). */
const STEP_PURPOSE: Record<StepId, string> = {
  class: 'Pick the class that shapes how you play.',
  background: 'Your background says where you came from. It gives you skills, a feat and starting gear.',
  species: 'Choose your species and the languages you speak.',
  skills: 'Pick the skills your character is good at.',
  abilities: 'Set your six ability scores.',
  features: 'Make the choices your class gives you at level 1.',
  equipment: 'Choose your starting gear and coins.',
  spells: 'Pick the spells your class starts with.',
  details: 'Name your character. Everything else on this step is optional.',
  review: 'Check your character, then finish.',
};
const ALL_STEPS: { id: StepId; label: string }[] = [
  { id: 'class', label: 'Class' },
  // PHB 2024 "Determine Origin" is background + species + languages; it is two
  // steps here so each screen stays short.
  { id: 'background', label: 'Background' },
  { id: 'species', label: 'Species' },
  { id: 'skills', label: 'Skills' },
  { id: 'abilities', label: 'Ability Scores' },
  // Only for classes whose level 1 features ask for a pick (Fighting Style,
  // Divine / Primal Order, Invocations, Expertise, Weapon Mastery, feature languages).
  // Class Features come before Equipment so a Cleric's Protector or a Druid's
  // Warden order (Martial weapons, Heavy / Medium armor training) is known when
  // the gear is warned about and auto-equipped. Weapon Mastery suggestions use the
  // class's package A; the Equipment step hints at masteries the gear does not cover.
  // After Ability Scores because Equipment's Strength / heavy-armor warnings read
  // the final scores.
  { id: 'features', label: 'Class Features' },
  { id: 'equipment', label: 'Equipment' },
  // Only for classes with level 1 spellcasting (startingChoicesFor(...).spells).
  { id: 'spells', label: 'Spells' },
  { id: 'details', label: 'Details' },
  { id: 'review', label: 'Review' },
];

type AbilityMethod = 'standard-array' | 'point-buy' | 'roll';
type EquipmentChoice = 'A' | 'B';
/**
 * Which dice procedure the 'roll' method uses. 'standard' is the PHB 2024
 * 4d6-drop-lowest; every other value is an opt-in house rule (see
 * src/logic/house-rule-rolling.ts) offered only when enabled in Settings. The
 * 6x6 Grid offers both dice choices the table allows (3d6 or 4d6 drop lowest).
 */
type RollVariant = 'standard' | Exclude<RollingHouseRuleId, 'grid-6x6'> | 'grid-3d6' | 'grid-4d6';
const GRID_DICE: Record<'grid-3d6' | 'grid-4d6', GridDice> = { 'grid-3d6': '3d6', 'grid-4d6': '4d6-drop-lowest' };
const ROLL_VARIANT_LABEL: Record<RollVariant, string> = {
  standard: 'Standard: 4d6, drop lowest (PHB)',
  '2d6-plus-6': ROLLING_HOUSE_RULES['2d6-plus-6'].name,
  '4d6-reroll-ones': ROLLING_HOUSE_RULES['4d6-reroll-ones'].name,
  '5d6-drop-two': ROLLING_HOUSE_RULES['5d6-drop-two'].name,
  'grid-3d6': `${ROLLING_HOUSE_RULES['grid-6x6'].name} (3d6)`,
  'grid-4d6': `${ROLLING_HOUSE_RULES['grid-6x6'].name} (4d6, drop lowest)`,
  'min-total-70': ROLLING_HOUSE_RULES['min-total-70'].name,
  '3d6-twelve-keep-six': ROLLING_HOUSE_RULES['3d6-twelve-keep-six'].name,
};
/** The house rule that gates a roll variant, or null for the PHB method. */
function variantRule(v: RollVariant): RollingHouseRuleId | null {
  if (v === 'standard') return null;
  return v === 'grid-3d6' || v === 'grid-4d6' ? 'grid-6x6' : v;
}
const GRID_LINES = gridLines();

/** The Origin feat picks as feat choices (undefined when none), for the open-items model and the built character. */
function picksAsChoices(p: OriginFeatPicks): FeatSelection['choices'] | undefined {
  const spells = p.spells && (p.spells.cantrips.length > 0 || p.spells.level1.length > 0 || p.spells.ability) ? p.spells : undefined;
  if (p.skills.length === 0 && p.tools.length === 0 && !spells) return undefined;
  return {
    ...(p.skills.length > 0 ? { skills: [...p.skills] } : {}),
    ...(p.tools.length > 0 ? { tools: [...p.tools] } : {}),
    ...(spells ? { spells: { cantrips: [...spells.cantrips], level1: [...spells.level1], ...(spells.ability ? { ability: spells.ability } : {}) } } : {}),
  };
}

const GENDERS: { value: NameGender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'neutral', label: 'Neutral' },
];

const EMPTY_SCORES: Record<Ability, number> = {
  str: POINT_BUY_MIN_SCORE,
  dex: POINT_BUY_MIN_SCORE,
  con: POINT_BUY_MIN_SCORE,
  int: POINT_BUY_MIN_SCORE,
  wis: POINT_BUY_MIN_SCORE,
  cha: POINT_BUY_MIN_SCORE,
};

const STANDARD_ARRAY = standardArray();

/**
 * The guided character-creation wizard (D&D 5.5e / 2024), Stage A7 PART 3.
 *
 * Mirrors the WFRP CharacterWizard, re-themed to D&D: a five-step flow driven by
 * StepIndicator in PHB order — Class, Origin (Background + ability allocation,
 * Species + sub-choices, Languages), Ability Scores (Standard Array / Point Buy
 * with a live 27-point budget / Roll 4d6), Class Features (so a Protector or
 * Warden's training is known before gear), Equipment (package A vs 50 GP B), and Alignment & Details
 * (with per-field flavor generators). On completion it
 * assembles a valid Character through the audited A6b `applyBackground` path
 * (base abilities never mutated) plus the chosen ability-score method.
 *
 * Every numeric total shown carries a CalculatedValue breakdown tooltip
 * (calculated-totals steering): ability-score totals, their modifiers, and the
 * point-buy spent/remaining budget.
 */
export function CreationWizard({ onComplete, onCancel, initialMode = 'detailed' }: CreationWizardProps) {
  const [step, setStep] = useState(0);

  // Quick build (item 31). `quick` is the mode; `quickAppliedFor` records the class, background and species the
  // defaults were applied for (so a return through those steps re-applies only when one of them changed);
  // `quickPending` runs the second half of the apply, which reads the skills and gear the first half set.
  const [quick, setQuick] = useState(initialMode === 'quick');
  const [quickAppliedFor, setQuickAppliedFor] = useState<QuickTriple | null>(null);
  const [quickPending, setQuickPending] = useState(false);
  const [quickError, setQuickError] = useState('');

  // Step 1: Class.
  const [name, setName] = useState('');
  const [classId, setClassId] = useState<ClassId | ''>('');

  // Step 2: Origin (background + ability allocation + species + languages).
  const [backgroundId, setBackgroundId] = useState<BackgroundId | ''>('');
  // The allocation amount keyed by ability (only the background's three abilities).
  const [allocation, setAllocation] = useState<Partial<Record<Ability, number>>>({});
  const [speciesId, setSpeciesId] = useState<SpeciesId | ''>('');
  const [speciesChoices, setSpeciesChoices] = useState<Record<string, string>>({});
  const [chosenLanguages, setChosenLanguages] = useState<string[]>([]);
  // Feature "choose N" language picks (Rogue L1 Thieves' Cant → 1; Ranger L2
  // Deft Explorer → 2 — PHB 2024). Stored separately from the creation two and
  // written into languages.granted. The fixed auto-grant (Thieves' Cant) is
  // derived from the class, not picked here.
  const [grantedLanguages, setGrantedLanguages] = useState<string[]>([]);
  const [toolProficiency, setToolProficiency] = useState('');
  // Origin feat picks (Crafter, Musician, Skilled): the background's feat, and Human Versatile.
  const [originPicks, setOriginPicks] = useState<OriginFeatPicks>(EMPTY_ORIGIN_PICKS);
  const [versatileFeat, setVersatileFeat] = useState('');
  const [versatilePicks, setVersatilePicks] = useState<OriginFeatPicks>(EMPTY_ORIGIN_PICKS);

  // Skills step: the class skill picks (stored in classes[0].skillChoices).
  const [skillChoices, setSkillChoices] = useState<SkillId[]>([]);
  // Picks removed because the background or species now grants the skill (shown on the Skills step).
  const [removedSkillPicks, setRemovedSkillPicks] = useState<RemovedSkillPick[]>([]);
  // Tool, language, spell and Origin feat skill picks removed because another source now grants them.
  const [removedDuplicates, setRemovedDuplicates] = useState<RemovedPick[]>([]);

  // Spells step (casters only): stored at spellcasting.byClass[classId] on finish.
  const [spellPicks, setSpellPicks] = useState<WizardSpellPicks>({});
  // Class Features step: level 1 feature picks (Fighting Style, Divine Order, ...).
  const [features, setFeatures] = useState<WizardFeatures>({});

  // Ability scores step.
  const [abilityMethod, setAbilityMethod] = useState<AbilityMethod>('standard-array');
  // Which standard-array / rolled value is assigned to which ability (ability -> index into pool).
  const [arrayAssignment, setArrayAssignment] = useState<Partial<Record<Ability, number>>>({});
  const [pointBuyScores, setPointBuyScores] = useState<Record<Ability, number>>({ ...EMPTY_SCORES });
  const [rolledPool, setRolledPool] = useState<number[] | null>(null);
  const [rolledAssignment, setRolledAssignment] = useState<Partial<Record<Ability, number>>>({});
  // House-rule rolling (opt-in via Settings). Not persisted in the draft: the
  // rolled pool is, so a resumed draft keeps its scores but the variant resets.
  const { enabled: rollingRules } = useRollingHouseRules();
  const [rollVariantChoice, setRollVariantChoice] = useState<RollVariant>('standard');
  const [gridCells, setGridCells] = useState<number[] | null>(null);
  const [gridLineId, setGridLineId] = useState<string | null>(null);
  const [rollInfo, setRollInfo] = useState<
    { kind: 'twelve'; rolls: number[] } | { kind: 'min-total'; attempts: number } | null
  >(null);
  const rollVariantOptions = useMemo<RollVariant[]>(
    () =>
      (Object.keys(ROLL_VARIANT_LABEL) as RollVariant[]).filter((v) => {
        const rule = variantRule(v);
        return rule === null || rollingRules.includes(rule);
      }),
    [rollingRules],
  );
  // A variant whose house rule was switched off falls back to the PHB method.
  const rollVariant: RollVariant = rollVariantOptions.includes(rollVariantChoice) ? rollVariantChoice : 'standard';

  // Step 4: Alignment & details.
  const [gender, setGender] = useState<NameGender>('neutral');
  const [alignment, setAlignment] = useState('');
  const [details, setDetails] = useState<{
    age: string;
    height: string;
    weight: string;
    eyes: string;
    hair: string;
    skin: string;
    faith: string;
    /** The character description (stored as `personality`). */
    personality: string;
    ideal: string;
    flaw: string;
    shortTermGoal: string;
    longTermGoal: string;
  }>({
    age: '',
    height: '',
    weight: '',
    eyes: '',
    hair: '',
    skin: '',
    faith: '',
    personality: '',
    ideal: '',
    flaw: '',
    shortTermGoal: '',
    longTermGoal: '',
  });

  // Step 5: Equipment.
  const [equipmentChoice, setEquipmentChoice] = useState<EquipmentChoice>('A');
  // Class equipment: the lettered option, the player's picks for any 'choose a
  // type' item, and the gear bought with the starting gold.
  const [classOption, setClassOption] = useState<ClassOptionId>('A');
  const [classPicks, setClassPicks] = useState<Record<string, string>>({});
  // Purchases and sell-backs as last stored. The wizard reads the cleaned values below instead.
  const [storedCart, setCart] = useState<Cart>({});
  // House rules for the starting equipment (merge duplicates ON, sell back OFF by default) and the
  // pieces sold back per line (see starting-equipment-plan.ts).
  const [startRules, setStartRules] = useState<StartingRules>(DEFAULT_STARTING_RULES);
  const [storedSellBack, setSellBack] = useState<Record<string, number>>({});
  // Free trinket: its d100 result (1-100), or null for none.
  const [trinketRoll, setTrinketRoll] = useState<number | null>(null);

  const background = getBackground(backgroundId || undefined);
  const species = getSpecies(speciesId || undefined);

  // The starting equipment for the current choices. Purchases and sell-backs are cleaned against the
  // current class option, background, picks and rules (derived, not synced in an effect), so a changed
  // choice drops a sell-back that no longer exists and trims purchases the purse cannot cover.
  // Memoized so the cleaned values keep their identity between renders (the draft autosave depends on them).
  const startingInputValue = useMemo((): StartingInput => {
    const base = { classId, classOption, classPicks, background, backgroundChoice: equipmentChoice, toolProficiency, rules: startRules };
    return { ...base, ...normalizeStartingState({ ...base, sellBack: storedSellBack, cart: storedCart }) };
  }, [classId, classOption, classPicks, background, equipmentChoice, toolProficiency, startRules, storedSellBack, storedCart]);
  const { cart, sellBack } = startingInputValue;
  const startingInput = (): StartingInput => startingInputValue;
  const startPlan = useMemo(() => buildStartingPlan(startingInputValue), [startingInputValue]);
  const changeCart = (key: string, delta: number) => {
    const next = { ...cart, [key]: Math.max(0, (cart[key] ?? 0) + delta) };
    if (next[key] === 0) delete next[key];
    setCart(next);
  };
  const changeSellBack = (next: Record<string, number>) => {
    setSellBack(next);
    setCart(cart);
  };
  // ─── Derived: deterministic, read-only class guidance (suggest, never apply)
  // All values come from class data + transcribed PHB tables (class-guidance.ts).
  const guidance = useMemo(
    () => (classId === '' ? undefined : classGuidance(classId)),
    [classId],
  );
  const hints = useMemo(
    () => (classId === '' ? undefined : abilityHints(classId)),
    [classId],
  );
  const suggestedBgIds = useMemo(
    () => (classId === '' ? [] : suggestedBackgrounds(classId)),
    [classId],
  );

  // ─── Derived: resolved base ability scores for the current method ──────────

  const resolvedScores = useMemo<Record<Ability, number>>(() => {
    if (abilityMethod === 'point-buy') return pointBuyScores;
    const pool = abilityMethod === 'roll' ? rolledPool : STANDARD_ARRAY;
    const assignment = abilityMethod === 'roll' ? rolledAssignment : arrayAssignment;
    const scores = {} as Record<Ability, number>;
    for (const ability of ABILITIES) {
      const idx = assignment[ability];
      scores[ability] = idx !== undefined && pool ? (pool[idx] ?? 10) : 10;
    }
    return scores;
  }, [abilityMethod, pointBuyScores, rolledPool, rolledAssignment, arrayAssignment]);

  // ─── Validation per step ───────────────────────────────────────────────────

  const allocationList: BackgroundAbilityAllocation[] = useMemo(
    () =>
      Object.entries(allocation)
        .filter(([, amount]) => (amount ?? 0) > 0)
        .map(([ability, amount]) => ({ ability: ability as Ability, amount: amount as number })),
    [allocation],
  );

  // Scores as they will be after the background bonus; used for equipment advice.
  const effectiveScores = useMemo<Record<Ability, number>>(() => {
    const scores = { ...resolvedScores };
    for (const { ability, amount } of allocationList) scores[ability] += amount;
    return scores;
  }, [resolvedScores, allocationList]);
  const allocationValid =
    background !== undefined &&
    isBackgroundAbilityAllocationValid(background.abilities, allocationList);

  const poolUsedOnce = (assignment: Partial<Record<Ability, number>>, poolLen: number): boolean => {
    const used = ABILITIES.map((a) => assignment[a]).filter((v) => v !== undefined);
    return used.length === poolLen && new Set(used).size === poolLen;
  };

  const abilityStepValid = (): boolean => {
    if (abilityMethod === 'point-buy') return isPointBuyValid(pointBuyScores);
    if (abilityMethod === 'roll') {
      return rolledPool !== null && poolUsedOnce(rolledAssignment, rolledPool.length);
    }
    return poolUsedOnce(arrayAssignment, STANDARD_ARRAY.length);
  };

  // The Spells step exists only for a class with level 1 spellcasting.
  const hasSpellsStep = classId !== '' && startingChoicesFor(classId)?.spells != null;
  const hasFeaturesStep = hasCreationFeatures(classId);
  // A Quick build shows only Class, Background, Species and Review until its defaults are applied; then every step
  // is there, so "Change" links and Back work as in the step-by-step build.
  const quickShort = quick && quickAppliedFor === null;
  const steps = useMemo(
    () =>
      ALL_STEPS.filter(
        (s) =>
          (s.id !== 'spells' || hasSpellsStep) &&
          (s.id !== 'features' || hasFeaturesStep) &&
          (!quickShort || QUICK_STEPS.includes(s.id)),
      ),
    [hasSpellsStep, hasFeaturesStep, quickShort],
  );
  const stepLabels = useMemo(() => steps.map((s) => s.label), [steps]);
  /** The 1-based number shown in a step's heading. */
  const stepNumber = (id: StepId): number => steps.findIndex((s) => s.id === id) + 1;
  const currentStepId = steps[step].id;

  /** Every open item for the character as it would be created now (Review, Finish, step warnings). */
  // One preview per render: building the character is the costly part, and the pickers below reuse it.
  // The wizard state is constant within a render and buildCharacter() builds fresh objects, so one preview serves every caller.
  let renderPreview: Character | undefined;
  const previewOnce = (): Character => (renderPreview ??= buildCharacter());
  const openItems = (): CreationOpenItem[] => creationOpenItems(previewOnce(), { classOption, classPicks });

  /**
   * What still has to be done before Next (or Finish) works on this step, in
   * plain words, so a disabled button always says why. The name is only needed
   * to Finish: by then the species is known, so the Details step's name
   * generator can suggest one.
   */
  const missingForStep = (id: StepId = currentStepId): string[] => {
    const missing: string[] = [];
    switch (id) {
      case 'class':
        if (classId === '') missing.push('choose a class');
        break;
      case 'background':
        if (backgroundId === '') missing.push('choose a background');
        else {
          if (!allocationValid) missing.push('set your background ability increases (+2 and +1, or +1 to all three)');
          // Artisan, Entertainer, Guard, Noble and Soldier let the player pick the tool's kind.
          for (const item of backgroundOpenItems(backgroundId, toolProficiency, picksAsChoices(originPicks), heldToolsNow(getBackground(backgroundId)?.originFeatId, ['background-feat']))) missing.push(item.reason);
        }
        break;
      case 'species':
        if (speciesId === '') missing.push('choose a species');
        else {
          const versatile = {
            featId: versatileFeat || undefined,
            picks: picksAsChoices(versatilePicks),
            backgroundFeatId: background?.originFeatId,
            heldTools: heldToolsNow(versatileFeat || undefined, ['versatile-feat']),
          };
          for (const item of speciesOpenItems(speciesId, speciesChoices, chosenLanguages, versatile)) missing.push(item.reason);
          // A Quick build asks for the name here, because the Details step is skipped.
          if (quick && name.trim().length === 0) missing.push('give your character a name (the dice button suggests one)');
        }
        break;
      case 'abilities':
        if (!abilityStepValid()) {
          if (abilityMethod === 'point-buy') missing.push('keep every score between 8 and 15 within the 27 points');
          else if (abilityMethod === 'roll' && rolledPool === null) missing.push(gridCells ? 'pick a row, column or diagonal of the grid' : 'roll your scores');
          else missing.push('give each ability one of the scores');
        }
        break;
      case 'review':
        if (name.trim().length === 0) missing.push('give your character a name (the Details step can roll one)');
        // Every required choice (class skills, Fighting Style, Orders, Invocations,
        // Weapon Mastery, Expertise, feature languages) blocks Finish. Spell and
        // equipment-choice gaps are warnings only.
        for (const item of openItems().filter((i) => i.kind === 'required')) missing.push(item.reason);
        break;
      // Skills, Class Features, Spells, Details and Equipment never block Next: their
      // open items show as warnings on the step and are listed on Review, where
      // the required ones block Finish.
      default:
        break;
    }
    return missing;
  };
  // Expertise only ever names proficient skills: when a skill pick, background or
  // species change removes a proficiency, drop its Expertise entry too (FLOW-18).
  // Adjusting state during render (React's documented pattern for derived state).
  if (features.expertise && features.expertise.length > 0 && classId !== '') {
    const pruned = pruneExpertise(previewOnce(), features);
    if (pruned !== features) setFeatures(pruned);
  }
  // Cantrip picks never exceed the class cap plus the Thaumaturge / Magician extra:
  // switching the Divine / Primal Order away from it trims the picks (CLER-09).
  const pickedCantrips = spellPicks.cantrips ?? [];
  if (classId !== '' && hasSpellsStep && pickedCantrips.length > 0) {
    const cap =
      (startingChoicesFor(classId)?.spells?.cantrips ?? 0) + extraCantrips(previewOnce(), classId);
    if (pickedCantrips.length > cap) {
      const required = startingSpellPools(classId)?.required ?? [];
      setSpellPicks({ ...spellPicks, cantrips: capCantripPicks(pickedCantrips, required, cap) });
    }
  }
  // A tool, language, spell or Origin feat skill pick that another source now grants (after a new
  // background, Origin feat or Class Features pick) is removed and named, so the player chooses a
  // replacement (wizard audit Q2). Same render-time pattern as the Expertise pruning above.
  if (classId !== '' && backgroundId !== '') {
    const cleaned = reconcileWizardDuplicates({
      preview: previewOnce(),
      classId,
      toolProficiency,
      originPicks,
      versatilePicks,
      features,
      chosenLanguages,
      grantedLanguages,
      spellPicks,
      skillChoices,
      speciesChoices,
    });
    if (cleaned) {
      if (cleaned.toolProficiency !== toolProficiency) setToolProficiency(cleaned.toolProficiency);
      if (cleaned.originPicks !== originPicks) setOriginPicks(cleaned.originPicks as OriginFeatPicks);
      if (cleaned.versatilePicks !== versatilePicks) setVersatilePicks(cleaned.versatilePicks as OriginFeatPicks);
      if (cleaned.features !== features) {
        // The Monk's starting-equipment tool follows the tool proficiency (PHB 2024 Core Monk Traits).
        setClassPicks((p) => prefillMonkToolPick(classId, cleaned.features, features, p));
        setFeatures(cleaned.features);
      }
      if (cleaned.chosenLanguages !== chosenLanguages) setChosenLanguages([...cleaned.chosenLanguages]);
      if (cleaned.grantedLanguages !== grantedLanguages) setGrantedLanguages([...cleaned.grantedLanguages]);
      if (cleaned.spellPicks !== spellPicks) setSpellPicks(cleaned.spellPicks);
      // A render can run twice (Strict Mode), so a notice already listed is not added again.
      setRemovedDuplicates((prev) => [
        ...prev,
        ...cleaned.removed.filter((r) => !prev.some((p) => removedPickText(p) === removedPickText(r))),
      ]);
    }
  }
  // Quick build, second half of the apply: Expertise and Weapon Mastery read the skills and the package A gear the
  // first half just set, so they are chosen from the next render's preview. Same render-time pattern as above.
  if (quickPending && classId !== '' && backgroundId !== '') {
    setQuickPending(false);
    setFeatures(quickFeaturePicks(previewOnce(), classId));
  }
  const missing = missingForStep();
  const canProceed = (): boolean => missing.length === 0;

  // The furthest step reached, so the step bar can jump back and forward to any
  // step already visited, as long as every step before it is complete.
  const [furthest, setFurthest] = useState(0);
  const canJumpTo = (index: number): boolean =>
    index <= Math.min(furthest, steps.length - 1) &&
    steps.slice(0, index).every((s) => s.id === 'review' || missingForStep(s.id).length === 0);
  const jumpTo = (index: number) => {
    if (!canJumpTo(index)) return;
    if (steps[index].id === 'review' && quickStale) applyQuickDefaults();
    else setStep(index);
  };

  // ─── Quick build: apply the suggested defaults and land on Review ────────
  const quickTriple: QuickTriple = { classId, backgroundId, speciesId };
  /** The class, background or species changed since the defaults were applied, so they are applied again. */
  const quickStale = quick && quickAppliedFor !== null && !sameQuickTriple(quickAppliedFor, quickTriple);
  const applyQuickDefaults = () => {
    const plan = classId !== '' && backgroundId !== '' && speciesId !== '' ? quickPlan(previewOnce()) : undefined;
    if (!plan) {
      setQuickError('We could not apply suggestions for this class. Use Step by step.');
      return;
    }
    setQuickError('');
    // Standard Array placed for the class (PHB 2024 p.38), class skills, recommended spells, package A on both lists.
    setAbilityMethod('standard-array');
    setArrayAssignment(plan.arrayAssignment);
    setSkillChoices(plan.skillChoices);
    setRemovedSkillPicks([]);
    setSpellPicks(plan.spellPicks);
    setClassOption('A');
    setEquipmentChoice('A');
    setFeatures({});
    setQuickAppliedFor(quickTriple);
    setQuickPending(true);
    // Review is the last step of the full list (spells and features only count when the class has them).
    const last = ALL_STEPS.filter((s) => (s.id !== 'spells' || hasSpellsStep) && (s.id !== 'features' || hasFeaturesStep)).length - 1;
    setFurthest(last);
    setStep(last);
  };
  /** Quick build, after the defaults: leave a step the player edited and go back to Review. */
  const backToReview = () => {
    if (quickStale) applyQuickDefaults();
    else setStep(steps.length - 1);
  };
  /** Review's Edit links: back to the step that owns a section. */
  const editStep = (target: ReviewEditTarget) => {
    const index = steps.findIndex((s) => s.id === target);
    if (index >= 0) setStep(index);
  };

  // ─── Step 1 handlers ─────────────────────────────────────────────────────

  // Confirming before the saved draft is thrown away.
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // A pending change that would clear picks the player has made, awaiting OK.
  const [pendingChange, setPendingChange] = useState<
    { kind: 'class'; id: ClassId | ''; message: string } | { kind: 'background'; id: BackgroundId; message: string } | null
  >(null);

  /** What a class change would clear, in words (empty when nothing is set). */
  const classDependents = (): string[] => {
    const out: string[] = [];
    if (skillChoices.length > 0) out.push('your class skill picks');
    if (Object.values(spellPicks).some((v) => (v ?? []).length > 0)) out.push('your spell picks');
    if (classOption !== 'A' || Object.keys(classPicks).some((k) => !k.startsWith(BACKGROUND_PICK_PREFIX)) || Object.keys(cart).length > 0)
      out.push('your class equipment choices and purchases');
    if (grantedLanguages.length > 0) out.push('your class feature languages');
    if (Object.keys(features).length > 0) out.push('your class feature picks');
    return out;
  };
  const listText = (items: string[]) =>
    items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

  const requestClass = (id: ClassId | '') => {
    if (id === classId) return;
    const lost = classDependents();
    if (lost.length === 0) {
      selectClass(id);
      return;
    }
    const nextName = CLASS_LIST.find((c) => c.id === id)?.name ?? 'no class';
    setPendingChange({ kind: 'class', id, message: `Change class to ${nextName}? This clears ${listText(lost)}.` });
  };
  const requestBackground = (id: BackgroundId) => {
    if (id === backgroundId) return;
    const lost: string[] = [];
    // A Quick build pre-fills the +2/+1; only an increase the player changed counts as something to lose.
    if (Object.keys(allocation).length > 0 && !allocationIsQuickDefault()) lost.push('your background ability increases');
    if (toolProficiency) lost.push('your tool choice');
    if (picksAsChoices(originPicks)) lost.push('your background feat picks');
    if (lost.length === 0) {
      selectBackground(id);
      return;
    }
    const nextName = getBackground(id)?.name ?? 'that background';
    setPendingChange({ kind: 'background', id, message: `Change background to ${nextName}? This clears ${listText(lost)}.` });
  };

  /** The +2/+1 background increase the class ranks highest (PHB 2024 Standard Array by Class order), as an allocation. */
  function suggestedAllocation(forClass: string, forBackground: string): Partial<Record<Ability, number>> {
    const s = suggestedBackgroundIncrease(forClass, getBackground(forBackground)?.abilities ?? []);
    return s ? { [s.plusTwo]: 2, [s.plusOne]: 1 } : {};
  }
  function allocationIsQuickDefault(): boolean {
    if (!quick || classId === '' || backgroundId === '') return false;
    const want = suggestedAllocation(classId, backgroundId);
    const keys = Object.keys(allocation);
    return keys.length === Object.keys(want).length && keys.every((k) => allocation[k as Ability] === want[k as Ability]);
  }
  /** The suggested species spell ability for a class and species (Aasimar, Elf, Gnome, Tiefling). */
  function spellAbilityFor(forClass: string, forSpecies: string): Record<string, string> {
    const next: Record<string, string> = {};
    for (const spec of getSpecies(forSpecies || undefined)?.choices ?? []) {
      if (spec.kind !== 'spellcastingAbility') continue;
      const s = suggestedSpeciesSpellAbility(forClass || undefined, spec.options.map((o) => o.id));
      if (s) next[spec.field] = s.ability;
    }
    return next;
  }
  /** The languages the species' folk speak, up to the two creation picks. */
  function folkLanguages(forSpecies: string): string[] {
    return speciesLanguageSuggestions(forSpecies || undefined)
      .filter((l) => (LANGUAGES as readonly string[]).includes(l))
      .slice(0, CREATION_LANGUAGE_CHOICES);
  }

  const selectClass = (id: ClassId | '') => {
    setClassId(id);
    if (quick && id !== '') {
      // The suggestions follow the class: background increase and species spell ability.
      if (backgroundId !== '') setAllocation(suggestedAllocation(id, backgroundId));
      if (speciesId !== '') setSpeciesChoices((prev) => ({ ...prev, ...spellAbilityFor(id, speciesId) }));
    }
    // Feature-language picks belong to the chosen class; reset them when
    // the class changes so stale/over-cap picks cannot leak across.
    setGrantedLanguages([]);
    // Class skill picks belong to the class list; reset on change.
    setSkillChoices([]);
    setRemovedSkillPicks([]);
    // Spell picks belong to the class list; reset on change.
    setSpellPicks({});
    // So do the class feature picks.
    setFeatures({});
    // Starting equipment belongs to the class too.
    setClassOption('A');
    // Background package picks (Holy Symbol, Gaming Set) belong to the background, so they stay.
    setClassPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith(BACKGROUND_PICK_PREFIX))));
    setCart({});
  };

  /**
   * Drop skill picks that duplicate another source once the background or species
   * changed (FLOW-17). The dropped picks come back as required open items (the
   * class skill count, the species sub-choice) and a note on the Skills step.
   */
  const reconcileSkillPicks = (next: Partial<SkillPickDraft>) => {
    const r = dropDuplicateSkillPicks({ ...skillPickDraft(), ...next });
    if (r.removed.length > 0) setRemovedSkillPicks((prev) => [...prev, ...r.removed]);
    if (r.classSkills.length !== skillChoices.length) setSkillChoices(r.classSkills);
    setSpeciesChoices(r.speciesChoices);
  };
  const selectBackground = (id: BackgroundId) => {
    setBackgroundId(id);
    reconcileSkillPicks({ backgroundId: id });
    setAllocation(quick && classId !== '' ? suggestedAllocation(classId, id) : {});
    setToolProficiency('');
    // The picks belong to the old background's feat. Versatile may not repeat the new one (PHB 2024 L8364).
    setOriginPicks(EMPTY_ORIGIN_PICKS);
    if (versatileFeat && !versatileFeatAllowed(versatileFeat, getBackground(id)?.originFeatId)) {
      setVersatileFeat('');
      setVersatilePicks(EMPTY_ORIGIN_PICKS);
    }
    // A different background changes the gold and the items; the effect below drops purchases and
    // sell-backs that no longer fit.
  };
  const chooseClassOption = (option: ClassOptionId) => {
    setClassOption(option);
  };
  const chooseBackgroundEquipment = (choice: EquipmentChoice) => {
    setEquipmentChoice(choice);
  };

  const setAllocationAmount = (ability: Ability, amount: number) => {
    setAllocation((prev) => {
      const next = { ...prev };
      if (amount === 0) delete next[ability];
      else next[ability] = amount;
      return next;
    });
  };

  const selectSpecies = (id: SpeciesId) => {
    setSpeciesId(id);
    // Versatile belongs to the Human.
    setVersatileFeat('');
    setVersatilePicks(EMPTY_ORIGIN_PICKS);
    reconcileSkillPicks({ speciesId: id, speciesChoices: {} });
    if (quick) {
      // Quick build: the species folk's language and the suggested species spell ability (both stay editable).
      setSpeciesChoices((prev) => ({ ...prev, ...spellAbilityFor(classId, id) }));
      setChosenLanguages(folkLanguages(id));
    }
  };

  // The feature-driven language grant for the chosen class at level 1 (the
  // wizard always creates a level-1 character). Derived from classes.ts via
  // featureLanguageGrants so the wizard stays consistent with the sheet.
  const featureGrant = useMemo(
    () =>
      classId === ''
        ? { fixed: [] as string[], chooseCount: 0 }
        : featureLanguageGrants({
            classes: [{ id: classId as ClassId, level: 1 }],
            level: 1,
          } as Character),
    [classId],
  );

  const toggleGrantedLanguage = (lang: string) => {
    setGrantedLanguages((prev) => {
      if (prev.includes(lang)) return prev.filter((l) => l !== lang);
      // Cap the feature picks at chooseCount, mirroring the creation-language cap.
      if (prev.length >= featureGrant.chooseCount) return prev;
      return [...prev, lang];
    });
  };

  // ─── Step 3 handlers ─────────────────────────────────────────────────────

  const assignScore = (
    ability: Ability,
    idx: number,
    isRoll: boolean,
  ) => {
    const setter = isRoll ? setRolledAssignment : setArrayAssignment;
    setter((prev) => {
      const next = { ...prev };
      // Clear any ability currently holding this pool index (each value used once).
      for (const a of ABILITIES) {
        if (next[a] === idx) delete next[a];
      }
      if (idx === -1) delete next[ability];
      else next[ability] = idx;
      return next;
    });
  };

  const rollScores = () => {
    const roller = createDefaultRng();
    setRolledAssignment({});
    setGridCells(null);
    setGridLineId(null);
    setRollInfo(null);
    switch (rollVariant) {
      case 'grid-3d6':
      case 'grid-4d6':
        // The six scores are chosen from the grid afterwards (pickGridLine).
        setGridCells(rollGrid(roller, GRID_DICE[rollVariant]));
        setRolledPool(null);
        return;
      case '2d6-plus-6':
        setRolledPool(rollSix(roller, rollHeroicScore));
        return;
      case '4d6-reroll-ones':
        setRolledPool(rollSix(roller, rollRerollOnesScore));
        return;
      case '5d6-drop-two':
        setRolledPool(rollSix(roller, rollFiveDropTwoScore));
        return;
      case 'min-total-70': {
        const result = rollMinTotalSet(roller);
        setRolledPool(result.scores);
        setRollInfo({ kind: 'min-total', attempts: result.attempts });
        return;
      }
      case '3d6-twelve-keep-six': {
        const result = rollTwelveKeepSix(roller);
        setRolledPool(result.kept);
        setRollInfo({ kind: 'twelve', rolls: result.rolls });
        return;
      }
      default:
        setRolledPool(rollAbilityScoreSet(roller));
    }
  };

  const pickGridLine = (lineId: string) => {
    if (!gridCells) return;
    setGridLineId(lineId);
    setRolledPool(gridLineScores(gridCells, lineId));
    setRolledAssignment({});
  };

  const setPointBuy = (ability: Ability, value: number) => {
    const clamped = Math.max(POINT_BUY_MIN_SCORE, Math.min(POINT_BUY_MAX_SCORE, value));
    setPointBuyScores((prev) => ({ ...prev, [ability]: clamped }));
  };

  // SUGGEST-DON'T-AUTO-APPLY: the ONLY state change this feature makes. On an
  // explicit tap it fills the six Standard-Array slots from the PHB "Standard
  // Array by Class" placement (class-guidance.ts); every slot stays fully
  // editable afterward, exactly like a manual Standard-Array assignment. The
  // recommended array is a permutation of the standard array, so each pool
  // index (STANDARD_ARRAY = 15/14/13/12/10/8) is consumed exactly once.
  const useRecommendedArray = () => {
    const recommended = recommendedArray(classId || undefined);
    if (!recommended) return;
    setAbilityMethod('standard-array');
    setArrayAssignment(arrayAssignmentFor(recommended));
  };

  // SUGGEST-DON'T-AUTO-APPLY: on an explicit tap, place the ROLLED scores the way
  // the PHB "Standard Array by Class" table ranks the class's abilities: highest
  // roll to the ability the class ranks highest, and so on. PHB 2024 L1691: the
  // table can guide where you put your highest and lowest scores whichever method
  // you used. Every slot stays editable.
  const placeRolledByClass = () => {
    const ranks = recommendedArray(classId || undefined);
    if (!ranks || !rolledPool) return;
    const abilityOrder = [...ABILITIES].sort((a, b) => ranks[b] - ranks[a]);
    const poolOrder = rolledPool.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
    const assignment: Partial<Record<Ability, number>> = {};
    abilityOrder.forEach((ability, n) => {
      assignment[ability] = poolOrder[n].i;
    });
    setRolledAssignment(assignment);
  };

  // ─── Step 4 handlers (per-field flavor generators) ─────────────────────────

  const rng = useMemo(() => createDefaultRng(), []);

  const genName = () => {
    if (!speciesId) return;
    setName(generateName(speciesId, gender, rng));
  };
  const genAppearance = () => {
    if (!speciesId) return;
    const a = generateAppearance(speciesId, gender, rng);
    setDetails((prev) => ({
      ...prev,
      eyes: a.eyes,
      hair: a.hair,
      skin: a.skin,
      height: a.height,
      weight: a.weight,
    }));
  };
  const genAge = () => {
    if (!speciesId) return;
    setDetails((prev) => ({ ...prev, age: generateAge(speciesId, rng) }));
  };
  const setDetail = (field: keyof typeof details, value: string) =>
    setDetails((prev) => ({ ...prev, [field]: value }));
  // Character description, ideal, flaw and goals: shaped by class and alignment.
  const profileCtx = () => ({
    name: name.trim(),
    gender,
    classId: classId || undefined,
    alignment: alignment || undefined,
    speciesId: speciesId || undefined,
    // The lineage / ancestry / legacy sub-choice, when the species has one.
    lineage:
      speciesChoices.draconicAncestry ||
      speciesChoices.elvenLineage ||
      speciesChoices.gnomishLineage ||
      speciesChoices.giantAncestry ||
      speciesChoices.fiendishLegacy ||
      undefined,
  });
  const genProfileField = (field: 'personality' | 'ideal' | 'flaw' | 'shortTermGoal' | 'longTermGoal') => {
    const ctx = profileCtx();
    const value =
      field === 'personality'
        ? generateDescription(rng, ctx)
        : field === 'ideal'
          ? generateIdeal(rng, ctx)
          : field === 'flaw'
            ? generateFlaw(rng, ctx)
            : field === 'shortTermGoal'
              ? generateShortTermGoal(rng, ctx)
              : generateLongTermGoal(rng, ctx);
    setDetails((prev) => ({ ...prev, [field]: value }));
  };
  const genWholeProfile = () => {
    const p = generateProfile(rng, profileCtx());
    setDetails((prev) => ({
      ...prev,
      personality: p.description,
      ideal: p.ideal,
      flaw: p.flaw,
      shortTermGoal: p.shortTermGoal,
      longTermGoal: p.longTermGoal,
    }));
  };
  const genAlignment = () => setAlignment(ALIGNMENTS[Math.floor(rng() * ALIGNMENTS.length)]);
  const genFaith = () => setDetails((prev) => ({ ...prev, faith: generateDeity(rng) }));

  // ─── Completion ─────────────────────────────────────────────────────────

  /** The character the wizard would create now (also the Review / Class Features preview). */
  // Tools other sources grant, for an exhausted Crafter or Musician list (hoisted: missingForStep runs before the
  // render-time helpers below are initialised).
  function heldToolsNow(featId: string | undefined, excluding: PickSource[]): Record<string, string> {
    if (originFeatNeeds(featId).tools === 0) return {};
    return classId !== '' && backgroundId !== '' ? proficienciesAlreadyGranted(previewOnce(), 'tool', excluding) : {};
  }
  // A function declaration (hoisted): missingForStep('review') runs during render, before this point.
  function buildCharacter(): Character {
    let character = createCharacter(name.trim());

    // Class (single-class at level 1).
    character = {
      ...character,
      level: 1,
      classes: [{ id: classId as ClassId, level: 1, skillChoices: [...skillChoices] }],
    };

    // Species + required sub-choices.
    const speciesSelection: NonNullable<Character['species']> = { id: speciesId as SpeciesId };
    for (const [field, value] of Object.entries(speciesChoices)) {
      // The High Elf cantrip only counts for a High Elf (PHB 2024 p.190).
      if (field === 'highElfCantrip' && !(speciesId === 'elf' && speciesChoices.elvenLineage === 'highElf')) continue;
      if (value) (speciesSelection as unknown as Record<string, unknown>)[field] = value;
    }
    // Human Versatile (PHB 2024 "Human"): an Origin feat of the player's choice.
    if (speciesId === 'human' && versatileFeat) {
      speciesSelection.versatileFeat = versatileFeat;
      const picks = picksAsChoices(versatilePicks);
      if (picks && originFeatHasPicks(versatileFeat)) speciesSelection.versatileFeatChoices = picks;
    }
    character = { ...character, species: speciesSelection };
    // Human Resourceful (PHB 2024 p.194): Heroic Inspiration, then again after every Long Rest (rests.ts).
    if (speciesId === 'human') character = { ...character, heroicInspiration: true };

    // Base ability scores from the chosen method.
    character = { ...character, abilities: { ...resolvedScores }, abilityGenMethod: abilityMethod };

    // Gender + alignment + appearance + personality.
    character = {
      ...character,
      gender,
      ...(alignment ? { alignment: alignment as Character['alignment'] } : {}),
      ...(details.age ? { age: details.age } : {}),
      ...(details.height ? { height: details.height } : {}),
      ...(details.weight ? { weight: details.weight } : {}),
      ...(details.eyes ? { eyes: details.eyes } : {}),
      ...(details.hair ? { hair: details.hair } : {}),
      ...(details.skin ? { skin: details.skin } : {}),
      ...(details.faith ? { faith: details.faith } : {}),
      ...(details.personality ? { personality: details.personality } : {}),
      ...(details.ideal ? { ideal: details.ideal } : {}),
      ...(details.flaw ? { flaw: details.flaw } : {}),
      ...(details.shortTermGoal ? { shortTermGoal: details.shortTermGoal } : {}),
      ...(details.longTermGoal ? { longTermGoal: details.longTermGoal } : {}),
    };

    // Languages (Common is implicit; store only the chosen extras). Feature
    // "choose N" picks (Rogue L1 Thieves' Cant +1, Ranger L2 Deft Explorer +2 —
    // PHB 2024) are stored separately in `granted`; the fixed auto-grant is
    // derived from the class and never persisted here.
    if (chosenLanguages.length > 0 || grantedLanguages.length > 0) {
      character = {
        ...character,
        languages: {
          chosen: [...chosenLanguages],
          ...(grantedLanguages.length > 0 ? { granted: [...grantedLanguages] } : {}),
        },
      };
    }

    // Background via the audited A6b path. For a category tool the player's
    // chosen tool id (if any) is passed; equipment resolves with the default
    // resolver (option A drops unresolved choices, as FEAT-001 documents).
    const inventoryBeforeBackground = character.inventory ?? [];
    character = applyBackground(
      character,
      backgroundId as BackgroundId,
      {
        abilityAllocation: allocationList,
        toolProficiency: toolProficiency || background?.tool.id,
        equipmentChoice,
        equipmentPicks: backgroundEquipmentPicks(classPicks),
        ...(background && originFeatHasPicks(background.originFeatId) ? { featChoices: picksAsChoices(originPicks) } : {}),
      },
      character.createdAt,
    );

    // Divine / Primal Order picks go on before the gear: a Protector (Heavy armor)
    // or Warden (Medium armor) is trained, so grantStartingEquipment wears it.
    // applyWizardFeatures below applies the same picks again, unchanged.
    const orders = Object.entries(features.classChoices ?? {}).filter(([, v]) => v && v.length > 0);
    if (orders.length > 0) {
      character = { ...character, classChoices: { ...(character.classChoices ?? {}), ...Object.fromEntries(orders) } };
    }

    // Class starting equipment (the lettered option), plus anything bought with
    // the starting gold. PHB 2024 "Choose Starting Equipment".
    // The background's items come from the plan: a copy the class set already gives is dropped (house
    // rule "Merge duplicate starting equipment") and sold-back pieces are removed (house rule "Sell back
    // starting equipment"). Both are explained in starting-equipment-plan.ts.
    const plan = buildStartingPlan(startingInput());
    if (backgroundId !== '' && equipmentChoice === 'A') {
      character = { ...character, inventory: [...inventoryBeforeBackground, ...plan.backgroundItems] };
    }
    const classEquip = classEquipmentOptions(classId).find((o) => o.id === classOption);
    if (classEquip) {
      const bought = cartItems(cart, newItemId);
      character = grantStartingEquipment(character, {
        items: [...plan.classItems, ...bought],
        purchasedItemIds: bought.map((i) => i.id),
        goldGp: classEquip.goldGp,
        spentCopper: cartCopper(cart),
        extraCopper: plan.purse.refundCopper + plan.purse.soldCopper,
      });
    }
    // Record the house rules that changed this character's starting gear.
    if (plan.dropped.length > 0 || plan.customized) {
      character = {
        ...character,
        houseRules: {
          ...character.houseRules,
          ...(plan.dropped.length > 0 ? { mergeStartingDuplicates: true } : {}),
          ...(plan.customized ? { sellBackStartingEquipment: true } : {}),
        },
      };
    }

    // The free trinket (PHB 2024 "Trinkets"): a Tiny keepsake with no price.
    const trinket = trinketItem(trinketRoll);
    if (trinket) character = { ...character, inventory: [...(character.inventory ?? []), trinket] };

    // Starting spells, stored exactly as the Spells page stores them
    // (byClass[classId] = { cantrips, prepared, spellbook }); nothing else in
    // spellcasting is touched. Always-prepared feature spells are derived, never
    // stored; required cantrips are locked in and counted.
    if (hasSpellsStep) {
      const pools = startingSpellPools(classId);
      const always = pools?.alwaysPrepared ?? [];
      const required = pools?.required ?? [];
      // Whatever was picked, keep only spells the class can cast: its cantrip list
      // and level 1 list, and for a spellbook caster only prepared spells that are
      // in the book (picks are reset on a class change, this is the last guard).
      const cantripIds = new Set(pools?.cantrips.map((s) => s.id) ?? []);
      const leveledIds = new Set(pools?.leveled.map((s) => s.id) ?? []);
      // Cap at the class's cantrips (PHB 2024 class table) plus the Thaumaturge /
      // Magician extra cantrip, so switching the order trims the stored picks
      // (CLER-09). The required cantrips count toward the cap.
      const cantripCap =
        (startingChoicesFor(classId)?.spells?.cantrips ?? 0) + extraCantrips(character, classId);
      const picked = (spellPicks.cantrips ?? []).filter((id) => cantripIds.has(id));
      const missingRequired = required.filter((id) => !picked.includes(id));
      const stored = capCantripPicks(picked, required, cantripCap);
      const cantrips = [...missingRequired, ...stored];
      const spellbook = (spellPicks.spellbook ?? []).filter((id) => leveledIds.has(id));
      const prepared = (spellPicks.prepared ?? []).filter(
        (id) =>
          !always.includes(id) &&
          leveledIds.has(id) &&
          (startingChoicesFor(classId)?.spells?.spellbook == null || spellbook.includes(id)),
      );
      const picks: ClassSpellcasting = {
        ...(cantrips.length > 0 ? { cantrips } : {}),
        ...(spellbook.length > 0 ? { spellbook } : {}),
        ...(prepared.length > 0 ? { prepared } : {}),
      };
      if (Object.keys(picks).length > 0) {
        character = { ...character, spellcasting: { byClass: { [classId]: picks } } };
      }
    }

    // Level 1 class-feature picks from the Class Features step.
    // The creation time (stamped by createCharacter) dates the Fighting Style log entry.
    if (classId !== '') character = applyWizardFeatures(character, classId, features, character.createdAt);

    // Pact of the Tome (PHB 2024 p.156): the Book of Shadows picks, kept only while the invocation
    // is chosen and only for spells the Warlock does not already have prepared.
    if (classId === 'warlock' && spellPicks.pactTome) {
      const withTome: Character = {
        ...character,
        spellcasting: { ...(character.spellcasting ?? {}), pactTome: { cantrips: spellPicks.pactTome.cantrips ?? [], rituals: spellPicks.pactTome.rituals ?? [] } },
      };
      const clean = pactTomePicks(withTome);
      if (clean.cantrips.length + clean.rituals.length > 0) {
        character = { ...character, spellcasting: { ...(character.spellcasting ?? {}), pactTome: clean } };
      }
    }

    return character;
  }

  // ─── Draft: keep an unfinished build across a reload or closed tab ────────
  const [savedDraft, setSavedDraft] = useState<WizardDraft | null>(() => {
    const d = loadWizardDraft();
    return d && draftHasProgress(d) ? d : null;
  });
  const resumeDraft = (saved: WizardDraft) => {
    // Clamp values that no longer fit the content they point at (FLOW-20).
    const d = sanitizeWizardDraft(saved);
    setName(d.name);
    setClassId(d.classId as ClassId | '');
    setBackgroundId(d.backgroundId as BackgroundId | '');
    setAllocation(d.allocation as Partial<Record<Ability, number>>);
    setSpeciesId(d.speciesId as SpeciesId | '');
    setSpeciesChoices(d.speciesChoices);
    setChosenLanguages(d.chosenLanguages);
    setGrantedLanguages(d.grantedLanguages);
    setToolProficiency(d.toolProficiency);
    const asPicks = (p?: DraftFeatPicks): OriginFeatPicks => ({
      skills: (p?.skills ?? []) as SkillId[],
      tools: p?.tools ?? [],
      ...(p?.spells
        ? {
            spells: {
              cantrips: (p.spells.cantrips ?? []) as SpellId[],
              level1: (p.spells.level1 ?? []) as SpellId[],
              ...(p.spells.ability ? { ability: p.spells.ability as Ability } : {}),
            },
          }
        : {}),
    });
    setOriginPicks(asPicks(d.origin?.backgroundPicks));
    setVersatileFeat(d.origin?.versatileFeat ?? '');
    setVersatilePicks(asPicks(d.origin?.versatilePicks));
    setSkillChoices(d.skillChoices as SkillId[]);
    setSpellPicks(d.spellPicks as WizardSpellPicks);
    setAbilityMethod(d.abilityMethod);
    setArrayAssignment(d.arrayAssignment as Partial<Record<Ability, number>>);
    setPointBuyScores({ ...EMPTY_SCORES, ...(d.pointBuyScores as Partial<Record<Ability, number>>) });
    setRolledPool(d.rolledPool);
    setRolledAssignment(d.rolledAssignment as Partial<Record<Ability, number>>);
    // FLOW-12: the roll variant, grid and extra roll details (older drafts have none: standard 4d6).
    setRollVariantChoice((d.roll?.variant as RollVariant | undefined) ?? 'standard');
    setGridCells(d.roll?.gridCells ?? null);
    setGridLineId(d.roll?.gridLineId ?? null);
    setRollInfo(d.roll?.info ?? null);
    setGender(d.gender);
    setAlignment(d.alignment);
    setDetails((prev) => ({ ...prev, ...d.details }));
    setEquipmentChoice(d.equipmentChoice);
    setClassOption(d.classOption as ClassOptionId);
    setClassPicks(d.classPicks);
    setCart(d.cart);
    // Older drafts have neither field: merge duplicates ON, nothing sold back.
    setStartRules(startingRulesFrom(d.startRules));
    setSellBack(d.sellBack ?? {});
    setTrinketRoll(d.trinketRoll);
    setFeatures((d.features ?? {}) as WizardFeatures);
    // Quick build: a draft without the fields resumes step by step.
    setQuick(d.quick === true);
    setQuickAppliedFor(d.quickAppliedFor ?? null);
    setQuickPending(false);
    setQuickError('');
    // The step list depends on the resumed class and mode, so resolve the saved step ids against it.
    const resumedShort = d.quick === true && d.quickAppliedFor === undefined;
    const resumedSteps = ALL_STEPS.filter(
      (s) =>
        (s.id !== 'spells' || (d.classId !== '' && startingChoicesFor(d.classId as ClassId)?.spells != null)) &&
        (s.id !== 'features' || hasCreationFeatures(d.classId)) &&
        (!resumedShort || QUICK_STEPS.includes(s.id)),
    ).map((s) => s.id);
    const resumed = resolveDraftStep(d, resumedSteps);
    setFurthest(resumed.furthest);
    setStep(resumed.step);
    setSavedDraft(null);
  };
  const discardDraft = () => {
    clearWizardDraft();
    setSavedDraft(null);
  };
  // Save as the player goes (not while a saved draft is still on offer, so
  // starting fresh by accident can't overwrite it before they choose).
  useEffect(() => {
    if (savedDraft !== null) return;
    if (classId === '' && name.trim() === '') return;
    saveWizardDraft({
      v: 1,
      savedAt: Date.now(),
      step,
      furthest,
      stepId: steps[Math.min(step, steps.length - 1)].id,
      furthestId: steps[Math.min(furthest, steps.length - 1)].id,
      name,
      classId,
      backgroundId,
      allocation: allocation as Record<string, number>,
      speciesId,
      speciesChoices,
      chosenLanguages,
      grantedLanguages,
      toolProficiency,
      skillChoices,
      spellPicks: spellPicks as WizardDraft['spellPicks'],
      abilityMethod,
      arrayAssignment: arrayAssignment as Record<string, number>,
      pointBuyScores,
      rolledPool,
      rolledAssignment: rolledAssignment as Record<string, number>,
      gender,
      alignment,
      details,
      equipmentChoice,
      classOption,
      classPicks,
      cart,
      startRules,
      sellBack,
      trinketRoll,
      features: features as WizardDraft['features'],
      ...(quick ? { quick: true, ...(quickAppliedFor ? { quickAppliedFor } : {}) } : {}),
      ...(abilityMethod === 'roll'
        ? {
            roll: {
              variant: rollVariant,
              ...(gridCells ? { gridCells } : {}),
              ...(gridLineId ? { gridLineId } : {}),
              ...(rollInfo ? { info: rollInfo } : {}),
            },
          }
        : {}),
      origin: {
        backgroundPicks: originPicks,
        versatileFeat,
        versatilePicks,
      },
    });
  }, [
    savedDraft, steps, step, furthest, name, classId, backgroundId, allocation, speciesId, speciesChoices,
    chosenLanguages, grantedLanguages, toolProficiency, skillChoices, spellPicks, abilityMethod,
    arrayAssignment, pointBuyScores, rolledPool, rolledAssignment, gender, alignment, details,
    equipmentChoice, classOption, classPicks, cart, startRules, sellBack, trinketRoll, features, originPicks, versatileFeat, versatilePicks,
    rollVariant, gridCells, gridLineId, rollInfo, quick, quickAppliedFor,
  ]);

  // On a step change, scroll the new step's heading into view and move focus to
  // it, so a long step never opens part-way down and screen readers announce it.
  const stepRef = useRef<HTMLDivElement>(null);
  const firstStepRender = useRef(true);
  useEffect(() => {
    if (firstStepRender.current) {
      firstStepRender.current = false;
      return;
    }
    const heading = stepRef.current?.querySelector<HTMLElement>('h2');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.scrollIntoView?.({ block: 'start' });
    heading.focus({ preventScroll: true });
  }, [step]);

  const goNext = () => {
    // Quick build: leaving Species applies the defaults and lands on Review.
    if (quickShort && currentStepId === 'species') {
      applyQuickDefaults();
      return;
    }
    if (step < steps.length - 1) {
      setFurthest((f) => Math.max(f, step + 1));
      setStep((s) => s + 1);
    } else {
      clearWizardDraft();
      onComplete(buildCharacter());
    }
  };
  const goBack = () => {
    if (step === 0) onCancel();
    else setStep((s) => s - 1);
  };

  // ─── Derived: origin suggestions (shown only; the player still chooses) ────

  const allocationSuggestion =
    background && classId !== '' ? suggestedBackgroundIncrease(classId, background.abilities) : null;
  const applyAllocationSuggestion = () => {
    if (!allocationSuggestion) return;
    setAllocation({ [allocationSuggestion.plusTwo]: 2, [allocationSuggestion.plusOne]: 1 });
  };
  const languageSuggestions = speciesLanguageSuggestions(speciesId || undefined).filter((l) =>
    (LANGUAGES as readonly string[]).includes(l),
  );
  const skillName = (id: string) => SKILLS.find((s) => s.id === id)?.name ?? id;

  /** The skill sources for duplicate prevention, with the kind of pick being edited left out. */
  const skillPickDraft = (): SkillPickDraft => ({
    backgroundId,
    speciesId,
    speciesChoices,
    classSkills: skillChoices,
    originSkills: [...originPicks.skills, ...versatilePicks.skills],
  });
  const skillPickGranted = (ignore: SkillPickKind) => skillsAlreadyGranted(skillPickDraft(), ignore);
  // Origin feat panels: a pick may not repeat what another source grants, nor the other panel's picks.
  const originSkillsTaken = (other: OriginFeatPicks) => skillsAlreadyGranted({ ...skillPickDraft(), originSkills: other.skills });
  // Tools, languages and spells already granted by every other source, for the pickers' disabled rows
  // (the picker's own source is left out so a pick never blocks itself; see proficiency-granted.ts).
  const heldTools = (excluding: PickSource[]) =>
    classId !== '' && backgroundId !== '' ? proficienciesAlreadyGranted(previewOnce(), 'tool', excluding) : {};
  const heldLanguages = (excluding: PickSource[]) =>
    classId !== '' && backgroundId !== '' ? proficienciesAlreadyGranted(previewOnce(), 'language', excluding) : {};
  const heldSpells = (excluding: PickSource[]) =>
    classId !== '' && backgroundId !== '' ? proficienciesAlreadyGranted(previewOnce(), 'spell', excluding) : {};

  /** A short hint under a species sub-choice, so the player knows what to pick. */
  const speciesChoiceHint = (spec: SpeciesChoiceSpec) => {
    if (spec.kind === 'spellcastingAbility') {
      const s = suggestedSpeciesSpellAbility(classId || undefined, spec.options.map((o) => o.id));
      if (!s) return <p className={styles.hint}>The ability your species&apos; spells use. Pick a class first for a suggestion.</p>;
      return (
        <p className={styles.hint} data-testid="wiz-species-ability-hint">
          Suggested: {ABILITY_NAMES[s.ability]},{' '}
          {s.reason === 'class-spellcasting'
            ? `the ability your ${CLASS_LIST.find((c) => c.id === classId)?.name} casts spells with, so one high score powers both.`
            : `your highest of these for a ${CLASS_LIST.find((c) => c.id === classId)?.name}.`}
        </p>
      );
    }
    if (spec.kind === 'keenSensesSkill' || spec.kind === 'skillfulSkill') {
      const held = background?.skills ?? [];
      return (
        <p className={styles.hint}>
          {held.length > 0
            ? `Your background already gives ${held.map(skillName).join(' and ')}, so those can't be picked again.`
            : 'Pick a skill you want to be good at.'}{' '}
          {speciesChoices[spec.field] ? (
            <MaybeContentTooltip
              content={resolveSkillTooltip(speciesChoices[spec.field] as WizardSkillId)}
              ariaLabel={`About ${skillName(speciesChoices[spec.field])}`}
            >
              What {skillName(speciesChoices[spec.field])} is for
            </MaybeContentTooltip>
          ) : null}
        </p>
      );
    }
    if (spec.kind === 'size') {
      return <p className={styles.hint}>Pick whichever fits how you picture your character. A few rules care about size, such as which creatures you can grapple.</p>;
    }
    return null;
  };

  // ─── Render helpers ───────────────────────────────────────────────────────

  // One "Use suggestions" button per step (simplicity pass 2, item 24). It applies every suggestion the step shows
  // in one tap, never anything else, and the line under it says so. Everything stays editable.
  const [suggestionsStep, setSuggestionsStep] = useState<number | null>(null);
  if (suggestionsStep !== null && suggestionsStep !== step) setSuggestionsStep(null);
  const renderUseSuggestions = (apply: () => void) => (
    <>
      <button
        type="button"
        className={styles.recommendBtn}
        onClick={() => {
          apply();
          setSuggestionsStep(step);
        }}
      >
        Use suggestions
      </button>
      <p className={styles.hint} role="status" data-testid="suggestions-applied">
        {suggestionsStep === step ? 'Suggestions applied. Change any of them.' : ''}
      </p>
    </>
  );
  // Species step: the suggested species spell ability and the languages spoken by the species' folk.
  const speciesSpellAbilitySuggestions = (): Record<string, string> => spellAbilityFor(classId, speciesId);
  const applySpeciesSuggestions = () => {
    setSpeciesChoices((prev) => ({ ...prev, ...speciesSpellAbilitySuggestions() }));
    const held = heldLanguages(['creation-languages']);
    const room = CREATION_LANGUAGE_CHOICES - chosenLanguages.length;
    const add = languageSuggestions.filter((l) => !chosenLanguages.includes(l) && held[l] === undefined).slice(0, Math.max(0, room));
    if (add.length > 0) setChosenLanguages([...chosenLanguages, ...add]);
  };
  const hasSpeciesSuggestions = languageSuggestions.length > 0 || Object.keys(speciesSpellAbilitySuggestions()).length > 0;
  const renderClassStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('class')}: Class</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.class}</p>
      <label className={styles.fieldLabel} htmlFor="wiz-name">
        Character Name
      </label>
      <input
        id="wiz-name"
        className={styles.textInput}
        type="text"
        value={name}
        placeholder="Enter a name, or leave it for later"
        aria-describedby="wiz-name-hint"
        onChange={(e) => setName(e.target.value)}
      />
      <p id="wiz-name-hint" className={styles.hint}>
        No name yet? Leave it blank. Once you pick a species, the Details step can roll one that suits it.
      </p>
      {/* Quick build or step by step. Free to switch until a class is chosen, then it stays for this build
          ("Start over" resets it). */}
      {classId === '' && (
        <fieldset className={styles.modeChoices}>
          <legend className={styles.fieldLabel}>How do you want to build?</legend>
          <label className={styles.modeChoice}>
            <input type="radio" name="wiz-build-mode" checked={quick} onChange={() => setQuick(true)} />
            <span>Quick build (recommended for new players)</span>
          </label>
          <label className={styles.modeChoice}>
            <input type="radio" name="wiz-build-mode" checked={!quick} onChange={() => setQuick(false)} />
            <span>Step by step</span>
          </label>
          <p className={styles.hint}>
            {quick
              ? 'Pick a class, a background and a species. We fill in the rest with suggested choices, and you can change anything.'
              : 'Every choice explained, one step at a time.'}
          </p>
        </fieldset>
      )}
      <label className={styles.fieldLabel} htmlFor="wiz-class">
        Class
      </label>
      <select
        id="wiz-class"
        className={styles.select}
        value={classId}
        aria-label="Class"
        onChange={(e) => requestClass(e.target.value as ClassId | '')}
      >
        <option value="">— Select a Class —</option>
        {CLASS_LIST.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {/* Read-only class overview (DETERMINISTIC advisor; suggest, never apply).
          All facts are read from class data (PHB 2024 Core <Class> Traits) +
          SPELLCASTING_DESCRIPTORS; the blurb is a brief paraphrase. Appears only
          once a class is selected. */}
      {guidance && (
        <div className={styles.guidancePanel} role="note" aria-label="Class overview">
          <h3 className={styles.guidanceTitle}>
            About {CLASS_LIST.find((c) => c.id === classId)?.name}
          </h3>
          {guidance.blurb && <p className={styles.guidanceBlurb}>{guidance.blurb}</p>}
          <ul className={styles.guidanceFacts}>
            <li>
              Primary ability:{' '}
              {guidance.primaryAbilities
                .map((a) => ABILITY_NAMES[a])
                .join(guidance.primaryIsOr ? ' or ' : ' & ')}
            </li>
            <li>
              Saving throws: {guidance.savingThrows.map((a) => ABILITY_NAMES[a]).join(' & ')}
            </li>
            {CLASS_OVERVIEW[classId] && (
              <>
                <li>Likes: {CLASS_OVERVIEW[classId].likes}</li>
                <li>Complexity: {CLASS_OVERVIEW[classId].complexity}</li>
              </>
            )}
            <li>Hit die: d{guidance.hitDie}</li>
            {guidance.spellcastingAbility && (
              <li>Spellcasting: {ABILITY_NAMES[guidance.spellcastingAbility]}</li>
            )}
          </ul>
          <p className={styles.guidanceCite}>Source: PHB 2024 Core Class Traits; "Class Overview" table.</p>
        </div>
      )}

      <ClassCompare selected={classId} onChoose={requestClass} />
    </div>
  );

  const renderBackgroundStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('background')}: Background</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.background}</p>

      <label className={styles.fieldLabel} htmlFor="wiz-background">
        Background
      </label>
      <select
        id="wiz-background"
        className={styles.select}
        value={backgroundId}
        aria-label="Background"
        onChange={(e) => requestBackground(e.target.value as BackgroundId)}
      >
        <option value="">— Select a Background —</option>
        {BACKGROUND_LIST.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>

      <BackgroundDetails selected={background} onChoose={requestBackground} />

      {/* Background-fit hint (DETERMINISTIC advisor; a nudge only — does NOT
          restrict the pick). Lists the backgrounds that boost the chosen class's
          primary ability, from the PHB 2024 "Ability Scores and Backgrounds"
          table (class-guidance.ts). Any background remains selectable. */}
      {suggestedBgIds.length > 0 && (
        <p className={styles.hint} role="note" aria-label="Backgrounds that suit this class">
          Backgrounds that suit a{' '}
          {CLASS_LIST.find((c) => c.id === classId)?.name ?? 'this'}:{' '}
          {suggestedBgIds
            .map((id) => getBackground(id)?.name ?? id)
            .join(', ')}
          . Any background works — this is just a suggestion (PHB 2024 "Ability
          Scores and Backgrounds").
        </p>
      )}

      {background && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>
            Ability Scores — increase one by 2 and another by 1, or all three by 1
          </legend>
          {background.abilities.map((ability) => (
            <div key={ability} className={styles.allocRow}>
              <span className={styles.allocName}>{ABILITY_NAMES[ability]}</span>
              <select
                className={styles.selectSmall}
                value={allocation[ability] ?? 0}
                aria-label={`${ABILITY_NAMES[ability]} background increase`}
                onChange={(e) => setAllocationAmount(ability, Number(e.target.value))}
              >
                <option value={0}>+0</option>
                <option value={1}>+1</option>
                <option value={2}>+2</option>
              </select>
            </div>
          ))}
          {!allocationValid && (
            <p className={styles.hint} role="status">
              Choose +2/+1 on two abilities, or +1 on all three.
            </p>
          )}
          {/* SUGGEST-DON'T-AUTO-APPLY: fills the +2/+1 only on an explicit tap,
              ranked by the class's PHB Standard Array by Class placement. */}
          {allocationSuggestion && (
            <div className={styles.methodBody}>
              {renderUseSuggestions(applyAllocationSuggestion)}
              <p className={styles.hint}>
                +2 {ABILITY_NAMES[allocationSuggestion.plusTwo]} and +1{' '}
                {ABILITY_NAMES[allocationSuggestion.plusOne]}: the abilities a{' '}
                {CLASS_LIST.find((c) => c.id === classId)?.name} relies on most. Raising your best score
                makes you better at what your class does.
              </p>
            </div>
          )}

          <BackgroundToolPicker
            background={background}
            value={toolProficiency}
            onChange={setToolProficiency}
            id="wiz-tool"
            unavailable={heldTools(['background-tool'])}
          />
        </fieldset>
      )}
      {background && (
        <OriginFeatChoices
          featId={background.originFeatId}
          source="background"
          picks={originPicks}
          onChange={setOriginPicks}
          unavailableSkills={originSkillsTaken(versatilePicks)}
          unavailableTools={heldTools(['background-feat'])}
          unavailableSpells={heldSpells(['background-feat'])}
        />
      )}
    </div>
  );

  const renderSpeciesStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('species')}: Species &amp; Languages</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.species}</p>

      <label className={styles.fieldLabel} htmlFor="wiz-species">
        Species
      </label>
      <select
        id="wiz-species"
        className={styles.select}
        value={speciesId}
        aria-label="Species"
        onChange={(e) => selectSpecies(e.target.value as SpeciesId)}
      >
        <option value="">— Select a Species —</option>
        {SPECIES_LIST.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      <SpeciesDetails selected={species} onChoose={selectSpecies} />
      {species && hasSpeciesSuggestions && renderUseSuggestions(applySpeciesSuggestions)}

      {species?.choices?.map((spec: SpeciesChoiceSpec) => (
        <div key={spec.field} className={styles.speciesChoiceRow}>
          <label className={styles.speciesChoiceLabel} htmlFor={`wiz-species-${spec.field}`}>
            {spec.label}
          </label>
          <select
            id={`wiz-species-${spec.field}`}
            className={`${styles.selectSmall} ${styles.speciesChoiceSelect}`}
            value={speciesChoices[spec.field] ?? ''}
            aria-label={spec.label}
            onChange={(e) =>
              setSpeciesChoices((prev) => ({ ...prev, [spec.field]: e.target.value }))
            }
          >
            <option value="">choose…</option>
            {choiceOptions(spec).map((o) => {
              // A skill the background or a class pick already grants cannot be picked again.
              const taken =
                spec.kind === 'keenSensesSkill' || spec.kind === 'skillfulSkill'
                  ? skillPickGranted('species')[o.id as SkillId]
                  : undefined;
              return (
                <option key={o.id} value={o.id} disabled={taken !== undefined && speciesChoices[spec.field] !== o.id}>
                  {o.label}
                  {o.note ? ` (${o.note})` : ''}
                  {taken !== undefined ? ` (already granted by ${taken})` : ''}
                </option>
              );
            })}
          </select>
          {speciesChoiceHint(spec)}
        </div>
      ))}

      {speciesId === 'elf' && speciesChoices.elvenLineage === 'highElf' && (
        <div className={styles.speciesChoiceRow}>
          <label className={styles.speciesChoiceLabel} htmlFor="wiz-species-highElfCantrip">
            High Elf cantrip
          </label>
          <select
            id="wiz-species-highElfCantrip"
            className={`${styles.selectSmall} ${styles.speciesChoiceSelect}`}
            value={speciesChoices.highElfCantrip ?? ''}
            aria-label="High Elf cantrip"
            onChange={(e) => setSpeciesChoices((prev) => ({ ...prev, highElfCantrip: e.target.value }))}
          >
            <option value="">Prestidigitation (default)</option>
            {(() => {
              // A cantrip another source grants (a Magic Initiate pick, a class cantrip) cannot be the swap.
              const heldBySpells = heldSpells(['species-spells']);
              return highElfSwapOptions().map((id) => (
                <option key={id} value={id} disabled={heldBySpells[id] !== undefined && speciesChoices.highElfCantrip !== id}>
                  {getSpell(id)?.name ?? id}
                  {heldBySpells[id] !== undefined ? ` (already granted by ${heldBySpells[id]})` : ''}
                </option>
              ));
            })()}
          </select>
          <span className={styles.hint}>
            Optional. A High Elf can replace Prestidigitation with a Wizard cantrip after a Long Rest (PHB 2024 p.190).
          </span>
        </div>
      )}

      {speciesId === 'human' && (
        <>
          <VersatileFeatPicker
            value={versatileFeat}
            onChange={(featId) => {
              setVersatileFeat(featId);
              setVersatilePicks(EMPTY_ORIGIN_PICKS);
            }}
            backgroundFeatId={background?.originFeatId}
            backgroundName={background?.name}
          />
          {versatileFeat !== '' && (
            <OriginFeatChoices
              featId={versatileFeat}
              source="Versatile"
              picks={versatilePicks}
              onChange={setVersatilePicks}
              unavailableSkills={originSkillsTaken(originPicks)}
              unavailableTools={heldTools(['versatile-feat'])}
              unavailableSpells={heldSpells(['versatile-feat'])}
            />
          )}
        </>
      )}
      <LanguagePicker
        chosen={chosenLanguages}
        onChange={setChosenLanguages}
        known={knownLanguages({
          classes: classId === '' ? undefined : [{ id: classId as ClassId, level: 1 }],
          level: 1,
          languages: { chosen: chosenLanguages, granted: grantedLanguages },
        } as Character)}
        suggestions={languageSuggestions}
        speciesName={species?.name}
        unavailable={heldLanguages(['creation-languages'])}
      />

      {/* Quick build skips the Details step, so the name is asked here. */}
      {quick && (
        <div className={styles.genRow}>
          <label className={styles.fieldLabel} htmlFor="wiz-quick-name">
            Character name
          </label>
          <input
            id="wiz-quick-name"
            className={styles.textInput}
            type="text"
            value={name}
            placeholder="Enter a name"
            onChange={(e) => setName(e.target.value)}
          />
          <button type="button" className={styles.genBtn} onClick={genName} disabled={!speciesId} aria-label="Generate name">
            🎲
          </button>
        </div>
      )}
      {quickError && (
        <p className={styles.hint} role="status" data-testid="quick-error">
          {quickError}
        </p>
      )}
    </div>
  );

  /**
   * The score the character will actually have: the base score plus the
   * background increase chosen on the Background step (PHB 2024 L1720: "adjust them
   * according to your background"). Shown here so the player sees 17, not 15.
   */
  const finalScoreBreakdown = (ability: Ability, base: number): Breakdown => ({
    total: base + (allocation[ability] ?? 0),
    components: [
      { label: `${ABILITY_ABBR[ability]} base score`, value: base },
      { label: `${background?.name ?? 'Background'} increase`, value: allocation[ability] ?? 0 },
    ],
  });
  const finalModBreakdown = (finalScore: number): Breakdown => {
    const mod = abilityModifier(finalScore);
    return { total: mod, components: [{ label: 'From final score', value: mod }], note: `Score ${finalScore}` };
  };
  const bonusTag = (ability: Ability) =>
    (allocation[ability] ?? 0) > 0 ? (
      <span className={styles.bonusTag} data-testid={`bonus-${ability}`}>
        +{allocation[ability]} background
      </span>
    ) : null;

  const renderAbilityAssignRows = (pool: number[], isRoll: boolean) => {
    const assignment = isRoll ? rolledAssignment : arrayAssignment;
    return ABILITIES.map((ability) => {
      const idx = assignment[ability];
      const score = idx !== undefined ? pool[idx] : undefined;
      const breakdown = finalScoreBreakdown(ability, score ?? 10);
      const modBreakdown = finalModBreakdown(breakdown.total);
      const mod = modBreakdown.total;
      // Per-ability guidance tags + recommended value (DETERMINISTIC advisor;
      // read-only). From abilityHints/recommendedArray (class-guidance.ts), the
      // PHB "Standard Array by Class" placement + the class saves.
      const isPrimary = hints?.primaryPlacement === ability;
      const isDump = hints?.dumpPlacement === ability;
      const isSave = hints?.saveAbilities.includes(ability) ?? false;
      const recommendedScore = hints?.recommended[ability];
      return (
        <div key={ability} className={styles.allocRow}>
          <span className={styles.allocName}>
            <MaybeContentTooltip content={resolveAbilityTooltip(ability)} ariaLabel={`About ${ABILITY_NAMES[ability]}`}>
              {ABILITY_NAMES[ability]}
            </MaybeContentTooltip>
            {hints && (
              <span className={styles.abilityTags}>
                {' '}
                {isPrimary && (
                  <span
                    className={`${styles.tag} ${styles.tagPrimary}`}
                    title="Your primary ability — put your highest score here"
                  >
                    Primary
                  </span>
                )}
                {isSave && <span className={`${styles.tag} ${styles.tagSave}`}>Save</span>}
                {isDump && !isPrimary && (
                  <span
                    className={`${styles.tag} ${styles.tagDump}`}
                    title="Safe to dump — least important for this class"
                  >
                    Dump
                  </span>
                )}
              </span>
            )}
          </span>
          {recommendedScore !== undefined && (
            <CalculatedValue
              label={`${ABILITY_NAMES[ability]} — Recommended`}
              className={styles.recommendedNote}
              breakdown={{
                total: recommendedScore,
                components: [{ label: 'PHB Standard Array by Class', value: recommendedScore }],
                note: 'A flat PHB suggestion — not an additive total.',
              }}
            >
              Rec: {recommendedScore}
            </CalculatedValue>
          )}
          <select
            className={styles.selectSmall}
            value={idx ?? -1}
            aria-label={`${ABILITY_NAMES[ability]} score assignment`}
            onChange={(e) => assignScore(ability, Number(e.target.value), isRoll)}
          >
            <option value={-1}>—</option>
            {pool.map((v, i) => {
              const takenBy = ABILITIES.find((a) => assignment[a] === i && a !== ability);
              return (
                <option key={i} value={i} disabled={takenBy !== undefined}>
                  {v}
                </option>
              );
            })}
          </select>
          {bonusTag(ability)}
          {score !== undefined && (
            <span className={styles.totalCell}>
              <CalculatedValue label={`${ABILITY_NAMES[ability]} Score`} breakdown={breakdown}>
                {breakdown.total}
              </CalculatedValue>
              <CalculatedValue
                label={`${ABILITY_NAMES[ability]} Modifier`}
                breakdown={modBreakdown}
                className={styles.modValue}
              >
                {formatSigned(mod)}
              </CalculatedValue>
            </span>
          )}
        </div>
      );
    });
  };

  const renderAbilitiesStep = () => {
    const spent = pointBuyTotalCost(pointBuyScores);
    const remaining = POINT_BUY_BUDGET - spent;
    const spentBreakdown: Breakdown = {
      total: spent,
      components: ABILITIES.map((a) => ({
        label: ABILITY_ABBR[a],
        value: pointBuyCost(pointBuyScores[a]) ?? 0,
      })),
    };
    const remainingBreakdown: Breakdown = {
      total: remaining,
      components: [
        { label: 'Budget', value: POINT_BUY_BUDGET },
        { label: 'Spent', value: -spent },
      ],
    };

    return (
      <div className={styles.stepBody}>
        <h2 className={styles.stepTitle}>Step {stepNumber('abilities')}: Ability Scores</h2>
        <p className={styles.stepPurpose}>{STEP_PURPOSE.abilities}</p>
        <SegmentedControl
          ariaLabel="Ability score method"
          options={[
            { value: 'standard-array', label: 'Standard Array' },
            { value: 'point-buy', label: 'Point Buy' },
            { value: 'roll', label: 'Roll 4d6' },
          ]}
          value={abilityMethod}
          onChange={(v) => setAbilityMethod(v as AbilityMethod)}
        />
        <p className={styles.hint} data-testid="ability-method-info">
          {ABILITY_METHOD_INFO[abilityMethod]}
        </p>
        <p className={styles.guidanceCite}>Source: {ABILITY_METHOD_SOURCE}</p>
        {allocationList.length > 0 && (
          <p className={styles.hint} data-testid="ability-background-note">
            Your {background?.name} background adds{' '}
            {allocationList.map((a) => `+${a.amount} ${ABILITY_NAMES[a.ability]}`).join(' and ')}. The scores below
            include it.
          </p>
        )}

        {/* Optional one-tap recommended-array fill (SUGGEST-DON'T-AUTO-APPLY:
            the only state change this feature makes, on an explicit tap). Fills
            the Standard-Array slots from the PHB "Standard Array by Class"
            placement; fully editable afterward. Shown only when a class is
            selected. */}
        {classId !== '' && (
          <div className={styles.methodBody}>
            {renderUseSuggestions(abilityMethod === 'roll' && rolledPool ? placeRolledByClass : useRecommendedArray)}
            <p className={styles.hint}>
              {abilityMethod === 'roll' && rolledPool
                ? `Puts your highest roll where a ${CLASS_LIST.find((c) => c.id === classId)?.name} needs it most, following the PHB's suggested order. You can still move any of them.`
                : `Fills the standard array with the PHB suggested placement for a ${CLASS_LIST.find((c) => c.id === classId)?.name}. It is only a suggestion, so every score stays editable.`}
            </p>
          </div>
        )}

        {abilityMethod === 'standard-array' && (
          <div className={styles.methodBody}>
            <p className={styles.hint}>
              Assign each of {STANDARD_ARRAY.join(', ')} to one ability.
            </p>
            {renderAbilityAssignRows(STANDARD_ARRAY, false)}
          </div>
        )}

        {abilityMethod === 'point-buy' && (
          <div className={styles.methodBody}>
            <div className={styles.budgetRow}>
              <span>
                Spent:{' '}
                <CalculatedValue label="Point buy spent" breakdown={spentBreakdown}>
                  {spent}
                </CalculatedValue>
              </span>
              <span>
                Remaining:{' '}
                <CalculatedValue label="Point buy remaining" breakdown={remainingBreakdown}>
                  {remaining}
                </CalculatedValue>{' '}
                / {POINT_BUY_BUDGET}
              </span>
            </div>
            {!isPointBuyValid(pointBuyScores) && (
              <p className={styles.hint} role="status">
                Scores must be {POINT_BUY_MIN_SCORE}–{POINT_BUY_MAX_SCORE} and cost at most{' '}
                {POINT_BUY_BUDGET} points.
              </p>
            )}
            {ABILITIES.map((ability) => {
              const value = pointBuyScores[ability];
              const finalBreakdown = finalScoreBreakdown(ability, value);
              const modBreakdown = finalModBreakdown(finalBreakdown.total);
              const mod = modBreakdown.total;
              return (
                <div key={ability} className={styles.allocRow}>
                  <span className={styles.allocName}>
                    <MaybeContentTooltip content={resolveAbilityTooltip(ability)} ariaLabel={`About ${ABILITY_NAMES[ability]}`}>
                      {ABILITY_NAMES[ability]}
                    </MaybeContentTooltip>
                  </span>
                  <div className={styles.stepper}>
                    <button
                      type="button"
                      className={styles.stepBtn}
                      aria-label={`Decrease ${ABILITY_NAMES[ability]}`}
                      onClick={() => setPointBuy(ability, value - 1)}
                    >
                      −
                    </button>
                    <span className={styles.stepperValue}>{value}</span>
                    <button
                      type="button"
                      className={styles.stepBtn}
                      aria-label={`Increase ${ABILITY_NAMES[ability]}`}
                      onClick={() => setPointBuy(ability, value + 1)}
                    >
                      +
                    </button>
                  </div>
                  {bonusTag(ability)}
                  <span className={styles.totalCell}>
                    <CalculatedValue label={`${ABILITY_NAMES[ability]} Score`} breakdown={finalBreakdown}>
                      {finalBreakdown.total}
                    </CalculatedValue>
                    <CalculatedValue
                      label={`${ABILITY_NAMES[ability]} Modifier`}
                      breakdown={modBreakdown}
                      className={styles.modValue}
                    >
                      {formatSigned(mod)}
                    </CalculatedValue>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {abilityMethod === 'roll' && (
          <div className={styles.methodBody}>
            {rollVariantOptions.length > 1 && (
              <select
                className={styles.select}
                aria-label="Rolling method"
                value={rollVariant}
                onChange={(e) => {
                  setRollVariantChoice(e.target.value as RollVariant);
                  setRolledPool(null);
                  setRolledAssignment({});
                  setGridCells(null);
                  setGridLineId(null);
                  setRollInfo(null);
                }}
              >
                {rollVariantOptions.map((v) => (
                  <option key={v} value={v}>
                    {ROLL_VARIANT_LABEL[v]}
                  </option>
                ))}
              </select>
            )}
            {rollVariant !== 'standard' && (
              <p className={styles.hint} data-testid="roll-variant-info">
                House rule (not in the 2024 PHB): {ROLLING_HOUSE_RULES[variantRule(rollVariant) ?? '2d6-plus-6'].description}
              </p>
            )}
            <button type="button" className={styles.rollBtn} onClick={rollScores}>
              {rollVariant === 'standard' ? (
                <>
🎲 Roll 4d6 (drop lowest) × 6
</>
              ) : (
                <>Roll: {ROLL_VARIANT_LABEL[rollVariant]}</>
              )}
            </button>
            {gridCells && (
              <div data-testid="roll-grid">
                <p className={styles.hint}>
                  Pick one row, column or diagonal as your six scores.
                </p>
                <div
                  className={styles.rollGrid}
                  style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)` }}
                  role="group"
                  aria-label="6x6 score grid"
                >
                  {gridCells.map((score, i) => {
                    const selected = GRID_LINES.find((l) => l.id === gridLineId)?.cells.includes(i) ?? false;
                    return (
                      <span
                        key={i}
                        className={selected ? styles.rollGridCellSelected : styles.rollGridCell}
                        data-testid={`grid-cell-${i}`}
                        data-selected={selected}
                      >
                        {score}
                      </span>
                    );
                  })}
                </div>
                <select
                  className={styles.select}
                  aria-label="Grid line"
                  value={gridLineId ?? ''}
                  onChange={(e) => pickGridLine(e.target.value)}
                >
                  <option value="" disabled>
                    Choose a row, column or diagonal
                  </option>
                  {GRID_LINES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {rolledPool ? (
              <>
                <p className={styles.hint}>
                  Rolled: {rolledPool.join(', ')}. Assign each to an ability.
                  {rollInfo?.kind === 'twelve' && (
                    <> Twelve 3d6 rolls: {rollInfo.rolls.join(', ')}. The six highest are kept.</>
                  )}
                  {rollInfo?.kind === 'min-total' && (
                    <>
                      {' '}Total{' '}
                      <CalculatedValue
                        label="Total of six scores"
                        breakdown={{
                          total: rolledPool.reduce((s, n) => s + n, 0),
                          components: rolledPool.map((v, i) => ({ label: `Score ${i + 1}`, value: v })),
                          note: `Must be at least ${MIN_TOTAL_70}; ${rollInfo.attempts} ${rollInfo.attempts === 1 ? 'set' : 'sets'} rolled.`,
                        }}
                      />
                      {' '}(minimum {MIN_TOTAL_70}; {rollInfo.attempts} {rollInfo.attempts === 1 ? 'set' : 'sets'} rolled).
                    </>
                  )}
                </p>
                {renderAbilityAssignRows(rolledPool, true)}
              </>
            ) : (
              <p className={styles.hint}>{gridCells ? 'Choose a line of the grid above.' : 'Roll to generate six scores.'}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderDetailsStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('details')}: Alignment &amp; Details</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.details}</p>
      <div className={styles.genRow}>
        <span className={styles.fieldLabel}>Name</span>
        <input
          className={styles.textInput}
          type="text"
          value={name}
          aria-label="Name"
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="button"
          className={styles.genBtn}
          onClick={genName}
          disabled={!speciesId}
          aria-label="Generate name"
        >
          🎲
        </button>
      </div>

      <details className={styles.optionalDetails}>
        <summary className={styles.optionalDetailsSummary}>Optional details: gender, alignment, faith, appearance and story</summary>
      <label className={styles.fieldLabel} htmlFor="wiz-gender">
        Gender (drives name/appearance generation)
      </label>
      <select
        id="wiz-gender"
        className={styles.select}
        value={gender}
        aria-label="Gender"
        onChange={(e) => setGender(e.target.value as NameGender)}
      >
        {GENDERS.map((g) => (
          <option key={g.value} value={g.value}>
            {g.label}
          </option>
        ))}
      </select>

      <div className={styles.genRow}>
        <label className={styles.fieldLabel} htmlFor="wiz-alignment">
          Alignment
        </label>
        <select
          id="wiz-alignment"
          className={styles.select}
          value={alignment}
          aria-label="Alignment"
          onChange={(e) => setAlignment(e.target.value)}
        >
          <option value="">— None —</option>
          {ALIGNMENTS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <button type="button" className={styles.genBtn} onClick={genAlignment} aria-label="Generate alignment">
          🎲
        </button>
      </div>
      {alignment && ALIGNMENT_INFO[alignment] && (
        <p className={styles.hint} data-testid="wiz-alignment-info">
          {ALIGNMENT_INFO[alignment].summary}
          {isEvilAlignment(alignment) ? ` ${EVIL_ALIGNMENT_NOTE}` : ''}
        </p>
      )}
      <details className={styles.bgCompare}>
        <summary className={styles.bgCompareSummary}>What do the alignments mean?</summary>
        <p className={styles.hint}>
          Alignment is a shorthand for your character&apos;s moral compass: good, evil, or neutral, and lawful,
          chaotic, or neutral about order. It has no effect on your numbers; it&apos;s a guide to how you play.
        </p>
        <dl className={styles.bgFacts}>
          {ALIGNMENTS.map((a) => (
            <div key={a} className={styles.alignmentRow}>
              <dt>{a}</dt>
              <dd>{ALIGNMENT_INFO[a]?.summary}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.guidanceCite}>Source: PHB 2024 "Choose an Alignment" (pp. 33, 39).</p>
      </details>

      {/* Faith / Deity: a <datalist> of the 27 Gods of Greyhawk suggestions
          plus free text (homebrew / other-setting deities stay allowed). The
          🎲 picks a random catalog deity. */}
      <div className={styles.genRow}>
        <label className={styles.fieldLabel} htmlFor="wiz-faith">
          Faith / Deity (optional)
        </label>
        <input
          id="wiz-faith"
          className={styles.textInput}
          type="text"
          list="wiz-faith-list"
          value={details.faith}
          aria-label="Faith / Deity"
          placeholder="Deity name or homebrew"
          onChange={(e) => setDetails((prev) => ({ ...prev, faith: e.target.value }))}
        />
        <datalist id="wiz-faith-list">
          {allDeityOptions().map((d) => (<option key={d.name} value={d.name}>{d.label}</option>))}
        </datalist>
        <button type="button" className={styles.genBtn} onClick={genFaith} aria-label="Generate deity">
          🎲
        </button>
      </div>
      <DeitySuggestions
        classId={classId}
        speciesId={speciesId}
        speciesChoices={speciesChoices}
        alignment={alignment}
        faith={details.faith}
        onChoose={(faithName) => setDetails((prev) => ({ ...prev, faith: faithName }))}
      />

      <div className={styles.genRow}>
        <label className={styles.fieldLabel} htmlFor="wiz-age">
          Age
        </label>
        <input
          id="wiz-age"
          className={styles.textInput}
          type="text"
          inputMode="numeric"
          value={details.age}
          placeholder="Years"
          onChange={(e) => setDetail('age', e.target.value)}
        />
        <button
          type="button"
          className={styles.genBtn}
          onClick={genAge}
          disabled={!speciesId}
          aria-label="Generate age"
        >
          🎲
        </button>
      </div>

      <fieldset className={styles.fieldset}>
        <legend className={styles.fieldLabel}>Appearance</legend>
        <div className={styles.genRow}>
          <span className={styles.hint}>Type your own, or roll a look that suits your species.</span>
          <button
            type="button"
            className={styles.genBtn}
            onClick={genAppearance}
            disabled={!speciesId}
            aria-label="Generate appearance"
          >
            🎲
          </button>
        </div>
        <div className={styles.appearanceGrid}>
          {(
            [
              ['height', 'Height'],
              ['weight', 'Weight'],
              ['eyes', 'Eyes'],
              ['hair', 'Hair'],
              ['skin', 'Skin'],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className={styles.appearanceField}>
              <span className={styles.fieldLabel}>{label}</span>
              <input
                className={styles.textInput}
                type="text"
                value={details[field]}
                aria-label={label}
                onChange={(e) => setDetail(field, e.target.value)}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <p className={styles.hint}>
        The 🎲 buttons write a description, ideal, flaw and goals that fit your class and alignment (pick those
        first for the best fit). Change anything you like.{' '}
        <button type="button" className={styles.linkBtn} onClick={genWholeProfile}>
          Roll all five
        </button>
      </p>
      {(
        [
          { field: 'personality', label: 'Character description', rows: 5 },
          { field: 'ideal', label: 'Ideal', rows: 2 },
          { field: 'flaw', label: 'Flaw', rows: 2 },
          { field: 'shortTermGoal', label: 'Short-term goal', rows: 2 },
          { field: 'longTermGoal', label: 'Long-term goal', rows: 2 },
        ] as const
      ).map((f) => (
        <div key={f.field} className={styles.genRow}>
          <label className={styles.fieldLabel} htmlFor={`wiz-${f.field}`}>
            {f.label}
          </label>
          <textarea
            id={`wiz-${f.field}`}
            className={styles.textarea}
            value={details[f.field]}
            rows={f.rows}
            onChange={(e) => setDetail(f.field, e.target.value)}
          />
          <button
            type="button"
            className={styles.genBtn}
            onClick={() => genProfileField(f.field)}
            aria-label={`Generate ${f.label.toLowerCase()}`}
          >
            🎲
          </button>
        </div>
      ))}
      <details className={styles.bgCompare}>
        <summary className={styles.bgCompareSummary}>Stuck? Questions to imagine your past</summary>
        <ul className={styles.promptList}>
          {PAST_PROMPTS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
        <p className={styles.guidanceCite}>Source: {PAST_PROMPTS_SOURCE}.</p>
      </details>
      </details>
    </div>
  );

  /** The open items one step owns, for its inline warning. */
  const stepItems = (target: ReviewEditTarget): CreationOpenItem[] =>
    openItems().filter((i) => i.editTarget === target);

  /**
   * Weapons chosen for Weapon Mastery that the starting gear does not include
   * (names). A hint on the Equipment step; never blocks.
   */
  const masteryGaps = (): string[] => {
    const built = previewOnce();
    const owned = new Set((built.inventory ?? []).map((i) => i.catalogId).filter(Boolean));
    return (built.weaponMasteries ?? []).filter((id) => !owned.has(id)).map((id) => getWeapon(id)?.name ?? id);
  };

  const renderEquipmentStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('equipment')}: Equipment</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.equipment}</p>
      <OpenItemsNotice items={stepItems('equipment')} />
      <EquipmentStep
        granted={choiceGrantedProficiencies(previewOnce())}
        masteryGaps={masteryGaps()}
        classId={classId}
        background={background}
        classOption={classOption}
        onClassOption={chooseClassOption}
        classPicks={classPicks}
        onClassPick={(entry, name) => setClassPicks((p) => ({ ...p, [entry]: name }))}
        backgroundTool={toolProficiency}
        carriedCharacter={previewOnce()}
        backgroundChoice={equipmentChoice}
        onBackgroundChoice={chooseBackgroundEquipment}
        cart={cart}
        onCartChange={changeCart}
        trinketRoll={trinketRoll}
        onTrinketRoll={setTrinketRoll}
        scores={effectiveScores}
        plan={startPlan}
        startRules={startRules}
        onStartRules={setStartRules}
        sellBack={sellBack}
        onSellBack={changeSellBack}
      />
    </div>
  );

  /** What the class skill list can still supply: free class skills, then replacements (proficiency-granted.ts). */
  const classSkillPool = () => {
    const data = getClass(classId);
    if (!data || backgroundId === '') return undefined;
    const own: string[] = data.skillChoices.from === 'any' ? SKILLS.map((s) => s.id) : [...data.skillChoices.from];
    return pickOptions(previewOnce(), 'skill', own, data.skillChoices.count, [`class-skills:${classId}`]);
  };

  const renderSkillsStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('skills')}: Skills</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.skills}</p>
      <OpenItemsNotice items={stepItems('skills')} />
      <SkillsStep
        classId={classId}
        backgroundId={backgroundId}
        speciesId={speciesId}
        speciesChoices={speciesChoices}
        originSkills={[...originPicks.skills, ...versatilePicks.skills]}
        chosen={skillChoices}
        onChange={(next) => {
          setSkillChoices(next);
          setRemovedSkillPicks([]);
        }}
        removed={removedSkillPicks}
        pool={classSkillPool()}
      />
    </div>
  );

  const renderFeaturesStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('features')}: Class Features</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.features}</p>
      <OpenItemsNotice items={stepItems('features')} />
      <ClassFeaturesStep
        classId={classId}
        preview={previewOnce()}
        onChange={(next) => {
          const picked = extractWizardFeatures(next, classId);
          // The Monk's tool proficiency is also the tool in the starting equipment (PHB 2024 Core Monk Traits).
          setClassPicks((p) => prefillMonkToolPick(classId, picked, features, p));
          setFeatures(picked);
        }}
        languageGrant={featureGrant}
        grantedLanguages={grantedLanguages}
        onToggleGrantedLanguage={toggleGrantedLanguage}
        languageUnavailable={heldLanguages(['feature-languages'])}
      />
    </div>
  );

  const warlockHasInvocation = (id: string): boolean =>
    (features.classChoices?.['warlock.invocations'] ?? []).some((e) => parseInvocationEntry(e).id === id);

  const renderSpellsStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('spells')}: Spells</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.spells}</p>
      <OpenItemsNotice items={stepItems('spells')} />
      <SpellsStep
        classId={classId}
        value={spellPicks}
        onChange={setSpellPicks}
        // Divine Order Thaumaturge / Primal Order Magician (Class Features step) add a cantrip.
        extraCantrips={classId ? extraCantrips(previewOnce(), classId) : 0}
        extraCantripSource={classId ? extraCantripLabel(previewOnce(), classId) : undefined}
        // Warlock invocations (PHB 2024 p.156): the Tome adds picks, the Chain adds Find Familiar.
        withPactTome={classId === 'warlock' && warlockHasInvocation('pact-of-the-tome')}
        extraAlways={classId === 'warlock' && warlockHasInvocation('pact-of-the-chain') ? ['find-familiar'] : []}
        // Spells another source grants (species, Magic Initiate, the Book of Shadows) cannot be picked again.
        unavailableClass={heldSpells([`class-spells:${classId}`])}
        unavailableTome={heldSpells(['pact-tome'])}
      />
    </div>
  );

  const renderReviewStep = () => (
    <div className={styles.stepBody}>
      <h2 className={styles.stepTitle}>Step {stepNumber('review')}: Review</h2>
      <p className={styles.stepPurpose}>{STEP_PURPOSE.review}</p>
      <ReviewStep
        character={previewOnce()}
        openItems={openItems()}
        coinsBreakdown={purseBreakdown(startPlan)}
        startingPlan={startPlan}
        onEdit={editStep}
        quickSummary={quick && quickAppliedFor !== null}
      />
    </div>
  );

  const stepRenderers: Record<StepId, () => ReactElement> = {
    class: renderClassStep,
    background: renderBackgroundStep,
    species: renderSpeciesStep,
    skills: renderSkillsStep,
    features: renderFeaturesStep,
    abilities: renderAbilitiesStep,
    details: renderDetailsStep,
    equipment: renderEquipmentStep,
    spells: renderSpellsStep,
    review: renderReviewStep,
  };

  return (
    <div className={styles.wizard} role="region" aria-label="Character creation wizard">
      {savedDraft && (
        <div className={styles.resumeBanner} role="region" aria-label="Unfinished character">
          <p className={styles.hint}>
            You have an unfinished character
            {savedDraft.name.trim() ? `, ${savedDraft.name.trim()}` : ''}
            {savedDraft.classId ? ` (${CLASS_LIST.find((c) => c.id === savedDraft.classId)?.name})` : ''}, saved{' '}
            {new Date(savedDraft.savedAt).toLocaleString()}. Pick up where you left off?
          </p>
          <div className={styles.resumeButtons}>
            <button type="button" className={styles.primaryBtn} onClick={() => resumeDraft(savedDraft)}>
              Resume
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => setConfirmDiscard(true)}>
              Start over
            </button>
          </div>
        </div>
      )}
      <StepIndicator steps={stepLabels} currentStep={step} canJumpTo={canJumpTo} onStepClick={jumpTo} />
      {removedDuplicates.length > 0 && (
        <div className={styles.warnPanel} role="status" aria-label="Picks removed" data-testid="wizard-removed-picks">
          <strong>Picks removed because another source already grants them</strong>
          <ul>
            {removedDuplicates.map((r, i) => (
              <li key={`${r.kind}-${r.item}-${i}`}>{removedPickText(r)}</li>
            ))}
          </ul>
          <button type="button" className={styles.secondaryBtn} onClick={() => setRemovedDuplicates([])}>
            Dismiss
          </button>
        </div>
      )}
      <div ref={stepRef}>{stepRenderers[currentStepId]()}</div>
      {confirmDiscard && (
        <ConfirmDialog
          title="Start over"
          message="Discard your saved unfinished character and start a new one? This cannot be undone."
          confirmLabel="Start over"
          cancelLabel="Keep draft"
          onConfirm={() => {
            discardDraft();
            setConfirmDiscard(false);
          }}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
      {pendingChange && (
        <ConfirmDialog
          message={pendingChange.message}
          confirmLabel="Change"
          cancelLabel="Keep"
          onConfirm={() => {
            if (pendingChange.kind === 'class') selectClass(pendingChange.id);
            else selectBackground(pendingChange.id);
            setPendingChange(null);
          }}
          onCancel={() => setPendingChange(null)}
        />
      )}
      {/* Sticky footer: what is missing sits right above Back and Next, so it is never off screen on a long step. */}
      <div className={styles.stickyFooter}>
        {missing.length > 0 && (
          <p id="wizard-missing-note" className={styles.blockedNote} role="status" data-testid="wizard-missing">
            To {step === steps.length - 1 ? 'finish' : 'continue'}: {listText(missing)}.
          </p>
        )}
        <div className={styles.footer}>
          <button type="button" className={styles.secondaryBtn} onClick={goBack}>
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={quick && quickAppliedFor !== null && currentStepId !== 'review' ? backToReview : goNext}
            disabled={!canProceed()}
            aria-describedby={missing.length > 0 ? 'wizard-missing-note' : undefined}
          >
            {step === steps.length - 1
              ? 'Finish'
              : quickShort && currentStepId === 'species'
                ? 'Apply suggestions and review'
                : quick && quickAppliedFor !== null
                  ? 'Back to Review'
                  : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
