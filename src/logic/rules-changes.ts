import type { Character, HouseRules } from '../types/character';
import type { Breakdown, BreakdownComponent } from './breakdown';
import type { RollingHouseRuleId } from './house-rule-rolling';

/**
 * The opt-in rules a player can switch on in Settings, "Rules and options". Each one is OFF by default
 * (rules-as-written; the sources are cited in the Settings hints), so a character with none on plays the core
 * rules. This list only reports which of them differ from the book; it computes no mechanics.
 *
 * Replacement proficiency is not listed: it is ON by default (the PHB 2024 is silent, the 2014 PHB had it), so
 * its default is not a change from the book and "Core rules only" leaves it as it is.
 */
export const BOOK_VARIANT_RULES = [
  { key: 'variantEncumbrance', label: 'Variant encumbrance' },
  { key: 'allowIllegalMulticlass', label: 'Multiclass without prerequisites' },
  { key: 'bonusFeatsAfter20', label: 'Bonus feats at level 20' },
  { key: 'retraining', label: 'Retraining' },
  { key: 'bastions', label: 'Bastions' },
  { key: 'sidekicks', label: 'Sidekicks' },
  { key: 'loyalty', label: 'Loyalty' },
] as const satisfies readonly { key: keyof HouseRules; label: string }[];

export type BookVariantKey = (typeof BOOK_VARIANT_RULES)[number]['key'];

/** The rules (and ability-score rolling methods) that differ from the book, with the count and a breakdown. */
export interface RulesChanges {
  /** Names of the character rules that are on. */
  active: string[];
  /** Number of device-wide ability-score rolling methods that are on. */
  rolling: number;
  /** Total number of changes from the book. */
  total: number;
  /** One component per rule, zeros included, so the tooltip shows every factor. */
  breakdown: Breakdown;
}

export function rulesChangedFromBook(
  houseRules: HouseRules | undefined,
  rollingOn: readonly RollingHouseRuleId[],
): RulesChanges {
  const components: BreakdownComponent[] = BOOK_VARIANT_RULES.map((r) => ({ label: r.label, value: houseRules?.[r.key] ? 1 : 0 }));
  components.push({ label: 'Ability score rolling methods', value: rollingOn.length });
  const total = components.reduce((sum, c) => sum + c.value, 0);
  return {
    active: BOOK_VARIANT_RULES.filter((r) => houseRules?.[r.key]).map((r) => r.label),
    rolling: rollingOn.length,
    total,
    breakdown: {
      total,
      components,
      note: 'Each rule that is on counts 1 (each rolling method counts 1). Core rules only turns them all off.',
    },
  };
}

/** The visible summary line: "Core rules only" or "N changes from the book". */
export function rulesSummaryText(total: number): string {
  if (total === 0) return 'Core rules only';
  return `${total} ${total === 1 ? 'change' : 'changes'} from the book`;
}

/** The character with every opt-in rule above switched off. Other house rules and every default stay as they are. */
export function withCoreRulesOnly(character: Character): Character {
  const houseRules: HouseRules = { ...character.houseRules };
  for (const r of BOOK_VARIANT_RULES) if (houseRules[r.key]) houseRules[r.key] = false;
  return { ...character, houseRules };
}
