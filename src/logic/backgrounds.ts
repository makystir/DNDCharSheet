/**
 * Background application (D&D 5.5e / 2024), Stage A7 PART 1 — PURE logic.
 *
 * Applies a 2024 background to a character through the audited A6b
 * effective-score layer: the background's Origin feat plus the chosen ability
 * allocation are recorded as a single FeatSelection on advancement.feats[] (so
 * effectiveAbilityScores sums the increases and the BASE `abilities` is never
 * mutated). The two skill proficiencies are merged (expertise preserved), the
 * tool proficiency + choices are recorded on the additive-optional
 * `backgroundSelection` field, and the equipment choice is resolved into
 * inventory + coins. Nothing mutates its input.
 *
 * PHB 2024 "Parts of a Background" (Docs/PlayersHandbook.md L7806-7820) and
 * "Adjust Ability Scores" (L1718-1720): increase one of the three listed
 * abilities by 2 and another by 1, OR increase all three by 1; none above 20.
 */

import type { Ability, Character, FeatSelection, InventoryItem, SkillId } from '../types/character';
import { BACKGROUND_CATALOG, getBackground, type BackgroundData, type BackgroundId } from '../data/backgrounds';
import { applyFeat, effectiveAbilityScores } from './feats';
import { resolveEquipment, resolveEquipmentRandom, type ResolvedItem } from './equipment-resolver';
import { applyCurrencyDelta, ZERO_CURRENCY, type CurrencyAmount } from './currency';
import type { RNG } from './random';

/** A single ability increase the player allocated from the background. */
export interface BackgroundAbilityAllocation {
  ability: Ability;
  amount: number;
}

/**
 * Whether an ability allocation is a legal background allocation (PHB 2024
 * "Parts of a Background" L7810 / "Adjust Ability Scores" L1718): the increases
 * fall ONLY on the background's three listed abilities, the shape is exactly
 * +2/+1 on two distinct abilities OR +1/+1/+1 on all three, and no resulting
 * score exceeds 20. `before` (optional) supplies the EFFECTIVE pre-allocation
 * scores for the max-20 check; when omitted the shape is validated but the cap
 * check is skipped (the catalog/golden shape cases don't pin starting scores).
 */
export function isBackgroundAbilityAllocationValid(
  abilities: readonly Ability[],
  allocation: readonly BackgroundAbilityAllocation[],
  before?: Partial<Record<Ability, number>>,
): boolean {
  const allowed = new Set(abilities);

  // Every allocated ability must be one of the background's three, with a
  // positive integer amount, and no ability may be allocated twice.
  const seen = new Set<Ability>();
  for (const { ability, amount } of allocation) {
    if (!allowed.has(ability)) return false;
    if (!Number.isInteger(amount) || amount < 1) return false;
    if (seen.has(ability)) return false;
    seen.add(ability);
  }

  // Shape: +2 then +1 on two distinct abilities, OR +1 on each of all three.
  const amounts = allocation.map((a) => a.amount).sort((x, y) => y - x);
  const isTwoOne = amounts.length === 2 && amounts[0] === 2 && amounts[1] === 1;
  const isOneOneOne = amounts.length === 3 && amounts.every((v) => v === 1);
  if (!isTwoOne && !isOneOneOne) return false;

  // PHB 2024 L1720: none of these increases can raise a score above 20.
  if (before) {
    for (const { ability, amount } of allocation) {
      const start = before[ability];
      if (start !== undefined && start + amount > 20) return false;
    }
  }

  return true;
}

/** Choices made when applying a background. */
export interface BackgroundChoices {
  /** The +2/+1 or +1/+1/+1 ability allocation across the background's three abilities. */
  abilityAllocation: BackgroundAbilityAllocation[];
  /**
   * The resolved tool proficiency id. For a specific-tool background this is the
   * catalog id; for a category background (Gaming Set / Artisan's Tools /
   * Musical Instrument) it is the player's chosen tool. Optional (may be chosen
   * later in the UI).
   */
  toolProficiency?: string;
  /** Equipment option: 'A' = the package (+ its GP), 'B' = 50 GP. PHB 2024 L7820. */
  equipmentChoice: 'A' | 'B';
  /**
   * The picks the background's Origin feat asks for (Crafter or Musician tools,
   * Skilled skills and tools; PHB 2024 ch.5). Stored on the level 0 feat
   * selection beside the background's own skills and tool.
   */
  featChoices?: { skills?: SkillId[]; tools?: string[]; spells?: NonNullable<FeatSelection['choices']>['spells'] };
  /**
   * When provided, choice-bearing package entries (e.g. "Gaming Set (any)") are
   * resolved to concrete items via this RNG (resolveEquipmentRandom); otherwise
   * the default resolver is used and unresolved choices are dropped from the
   * granted inventory (the UI resolves them separately).
   */
  rng?: RNG;
  /**
   * The player's pick for each package entry that offers one, keyed by the entry as
   * printed (Acolyte 'Holy Symbol', Wayfarer 'Gaming Set (any)'). Entries marked
   * 'same as above' (Artisan's Tools, Musical Instrument, Gaming Set) use the tool
   * the player picked instead.
   */
  equipmentPicks?: Record<string, string>;
}

/**
 * Package entries the PHB prints as '(same as above)': the item is the tool picked for the
 * background's tool proficiency. PHB 2024 Artisan p.178, Entertainer p.180, Guard p.181,
 * Noble p.183, Soldier p.185.
 */
const SAME_AS_ABOVE: Record<string, NonNullable<BackgroundData['tool']['category']>> = {
  "Artisan's Tools": 'artisans-tools',
  'Musical Instrument': 'musical-instrument',
  'Gaming Set': 'gaming-set',
};

/**
 * The tool a background grants, by display name. A specific-tool background
 * stores its name (older saves stored the catalog id, and this reads both); a category background stores the player's choice as picked.
 */
export function backgroundToolName(bg: BackgroundData, chosen: string | undefined): string | undefined {
  if (chosen === undefined || chosen === '') return undefined;
  return bg.tool.id !== undefined && chosen === bg.tool.id ? bg.tool.label : chosen;
}

/** A stored background tool as a display name: an older save's catalog id becomes its tool's name. */
export function backgroundToolDisplayName(stored: string): string {
  const bg = Object.values(BACKGROUND_CATALOG).find((b) => (b as BackgroundData).tool.id === stored);
  return bg ? (bg as BackgroundData).tool.label : stored;
}

/** Whether a package entry is one the PHB prints as '(same as above)' for this background's tool. */
export function isSameAsAbove(bg: BackgroundData, entry: string): boolean {
  return SAME_AS_ABOVE[entry] !== undefined && SAME_AS_ABOVE[entry] === bg.tool.category;
}

/** Key prefix under which the wizard stores a background package pick (beside the class picks). */
export const BACKGROUND_PICK_PREFIX = 'Background: ';

/**
 * The package entries of a background that still need a player pick: a generic choice that is
 * not a '(same as above)' entry (Acolyte 'Holy Symbol', Wayfarer 'Gaming Set (any)').
 */
export function backgroundPickEntries(bg: BackgroundData): string[] {
  return bg.equipment.packageItems.filter(
    (entry) =>
      !isSameAsAbove(bg, entry) &&
      resolveEquipment(entry).some((r) => r.kind === 'choice'),
  );
}

/** The background package picks held in a wizard pick record (keys carry BACKGROUND_PICK_PREFIX). */
export function backgroundEquipmentPicks(picks: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(picks)) {
    if (key.startsWith(BACKGROUND_PICK_PREFIX) && value) out[key.slice(BACKGROUND_PICK_PREFIX.length)] = value;
  }
  return out;
}

/**
 * The inventory items a background's option A package resolves to.
 * BG-11 / BG-12: a 'same as above' entry is the tool the player picked; any other entry that
 * offers a choice uses the stored pick (else the optional rng, else it is skipped).
 */
export function backgroundPackageItems(
  bg: BackgroundData,
  toolName: string | undefined,
  equipmentPicks?: Record<string, string>,
  rng?: RNG,
): InventoryItem[] {
  const resolve = (entry: string): ResolvedItem[] => (rng ? resolveEquipmentRandom(entry, rng) : resolveEquipment(entry));
  const resolveEntry = (entry: string): ResolvedItem[] => {
    if (toolName && SAME_AS_ABOVE[entry] !== undefined && SAME_AS_ABOVE[entry] === bg.tool.category) {
      return resolveEquipment(toolName);
    }
    const picked = equipmentPicks?.[entry];
    return picked ? resolveEquipment(picked) : resolve(entry);
  };
  return bg.equipment.packageItems
    .flatMap(resolveEntry)
    .filter((r) => r.kind !== 'choice')
    .map((r) => (r as Exclude<ResolvedItem, { kind: 'choice' }>).item);
}

/** Option B's flat gold. PHB 2024 "Parts of a Background" (L7820). */
const OPTION_B_GOLD = 50;

/**
 * Apply a background to a character, returning a NEW Character (never mutates).
 *
 * (a) Records the Origin feat + the chosen ability allocation as ONE
 *     FeatSelection at `level: 0` (a sentinel that is never an asi-marker slot,
 *     so featSlotAssignments never binds it) via applyFeat — reusing the A6b
 *     effective-score path, so base `abilities` stays untouched.
 * (b) Sets the two skill proficiencies to proficient, merging so existing
 *     expertise is preserved.
 * (c) Records the tool proficiency + equipment choice on `backgroundSelection`.
 * (d) Resolves the equipment choice into inventory + coins (option A = package
 *     items + package GP; option B = 50 GP).
 *
 * An unknown background id returns the character unchanged.
 */
export function applyBackground(
  character: Character,
  backgroundId: BackgroundId,
  choices: BackgroundChoices,
  timestamp: number,
): Character {
  const bg = getBackground(backgroundId);
  if (!bg) return character;

  // (a) Origin feat + ability allocation as a single A6b feat selection.
  const abilityIncreases: Partial<Record<Ability, number>> = {};
  for (const { ability, amount } of choices.abilityAllocation) {
    abilityIncreases[ability] = (abilityIncreases[ability] ?? 0) + amount;
  }
  // One stored form for the tool (BG-08): its display name, never a catalog id.
  const toolName = backgroundToolName(bg, choices.toolProficiency);
  const featTools = choices.featChoices?.tools ?? [];
  const toolList = [...(toolName ? [toolName] : []), ...featTools];
  const selection: FeatSelection = {
    featId: bg.originFeatId,
    level: 0, // sentinel: background feat occupies no asi-marker slot.
    abilityIncreases,
    choices: {
      skills: [...bg.skills, ...(choices.featChoices?.skills ?? [])],
      tools: toolList.length > 0 ? toolList : undefined,
      // Magic Initiate (Acolyte, Guide, Sage): its spell picks (PHB 2024 p.201).
      ...(choices.featChoices?.spells ? { spells: choices.featChoices.spells } : {}),
      notes: `Background: ${bg.name}`,
    },
  };
  let next = applyFeat(character, selection, timestamp);

  // (b) Skill proficiencies — merge, preserving any existing expertise.
  const skills = { ...(next.skills ?? {}) };
  for (const skillId of bg.skills) {
    skills[skillId] = { ...skills[skillId], proficient: true };
  }
  next = { ...next, skills };

  // (c) Structured background selection record (tool + choices + equipment),
  // plus the free-text `background` label the Personal Details card shows. The
  // structured `backgroundSelection` carries the mechanics; `background` is the
  // human-readable name (editable notes). Only fill it when empty so a manual
  // edit is never overwritten (on a fresh creation character it is always
  // empty, so the chosen background's name shows up as the user expects).
  const hasBackgroundNote = (next.background ?? '').trim().length > 0;
  next = {
    ...next,
    ...(hasBackgroundNote ? {} : { background: bg.name }),
    backgroundSelection: {
      id: backgroundId,
      abilities: choices.abilityAllocation.map((a) => ({ ...a })),
      toolProficiency: toolName,
      equipmentChoice: choices.equipmentChoice,
    },
  };

  // (d) Equipment resolution into inventory + coins.
  const currentCoins: CurrencyAmount = next.coins ?? { ...ZERO_CURRENCY };
  if (choices.equipmentChoice === 'B') {
    next = {
      ...next,
      coins: applyCurrencyDelta(currentCoins, { ...ZERO_CURRENCY, gp: OPTION_B_GOLD }),
    };
  } else {
    const granted = backgroundPackageItems(bg, toolName, choices.equipmentPicks, choices.rng);
    next = {
      ...next,
      inventory: [...(next.inventory ?? []), ...granted],
      coins: applyCurrencyDelta(currentCoins, { ...ZERO_CURRENCY, gp: bg.equipment.packageGold }),
    };
  }

  return next;
}

/**
 * The EFFECTIVE pre-allocation scores helper, for callers (e.g. the wizard) that
 * want to validate an allocation against the max-20 cap before applying it.
 * Re-exported here so the background layer owns the convenience.
 */
export function effectiveScoresBeforeBackground(
  character: Character,
): Partial<Record<Ability, number>> {
  return effectiveAbilityScores(character);
}
