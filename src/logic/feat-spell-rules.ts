/**
 * The spell picks a feat takes in a later feat slot (PHB 2024 chapter 5 "Feat List"), as pure data and readers.
 * Imports no UI and none of the duplicate-checking modules, so granted-spells and proficiency-granted can use it.
 *
 * RULES (PHB 2024, Docs/PlayersHandbook.md; printed page numbers follow the book):
 *  - Magic Initiate (L8506, p.201): two cantrips and one level 1 spell from the Cleric, Druid or Wizard list the
 *    feat names; Intelligence, Wisdom or Charisma is the spellcasting ability, chosen when the feat is selected.
 *    Repeatable with a different list each time (the catalog models one record per list).
 *  - Fey-Touched (L8690): one level 1 Divination or Enchantment spell, plus Misty Step, always prepared. The
 *    spellcasting ability is the ability the feat increased. Each can be cast once per Long Rest without a slot.
 *  - Shadow-Touched (L8914): one level 1 Illusion or Necromancy spell, plus Invisibility, same terms.
 *  - Ritual Caster (L8884): a number of level 1 spells with the Ritual tag equal to your Proficiency Bonus, always
 *    prepared; "Whenever your Proficiency Bonus increases thereafter, you can add an additional level 1 spell with the
 *    Ritual tag". The spellcasting ability is the ability the feat increased.
 *  - Telekinetic (L9016): learn Mage Hand. Telepathic (L9028): Detect Thoughts always prepared, once per Long Rest
 *    without a slot. Both use the ability the feat increased. They need no pick.
 */
import type { Ability, Character, FeatSelection } from '../types/character';
import { SPELL_CATALOG, getSpell, spellsForClass } from '../data/spells';
import type { CatalogSpell, SpellId, SpellSchool } from '../data/spells';
import { proficiencyBonus } from './abilities';
import { magicInitiateList } from './origin-feats';
import type { MagicInitiateList } from './origin-feats';

/** The abilities a feat's spells may use when the player picks it (Magic Initiate). */
export const FEAT_SPELL_ABILITIES: readonly Ability[] = ['int', 'wis', 'cha'];

export interface FeatSpellRule {
  featId: string;
  /** Magic Initiate: the list the cantrips and the level 1 spell come from. */
  list?: MagicInitiateList;
  /** Cantrips to pick. */
  cantrips: number;
  /** Level 1 spells to pick: a number, or the Proficiency Bonus (Ritual Caster). */
  level1: number | 'proficiency-bonus';
  /** Fey-Touched and Shadow-Touched: the schools the level 1 spell may be from. */
  schools?: readonly SpellSchool[];
  /** Ritual Caster: the level 1 spells must have the Ritual tag. */
  ritualOnly?: boolean;
  /** `chosen`: the player picks Int, Wis or Cha (Magic Initiate). `increase`: the ability the feat increased. */
  abilityFrom: 'chosen' | 'increase';
  /** Spells the feat always grants, with no pick (Misty Step, Invisibility, Mage Hand, Detect Thoughts). */
  fixedSpells: readonly SpellId[];
  /** Spells the feat grants that are cast once per Long Rest without a slot, in the order of the tracker variants. */
  freeCast: 'chosen-and-fixed' | 'fixed-only' | 'level1' | 'none';
}

const fixed = (...ids: string[]): SpellId[] => ids as SpellId[];

/** The rule of a feat that grants spells, or undefined for any other feat. */
export function featSpellRule(featId: string | undefined): FeatSpellRule | undefined {
  const list = magicInitiateList(featId);
  if (list) {
    return { featId: featId as string, list, cantrips: 2, level1: 1, abilityFrom: 'chosen', fixedSpells: [], freeCast: 'level1' };
  }
  switch (featId) {
    case 'fey-touched':
      return { featId, cantrips: 0, level1: 1, schools: ['divination', 'enchantment'], abilityFrom: 'increase', fixedSpells: fixed('misty-step'), freeCast: 'chosen-and-fixed' };
    case 'shadow-touched':
      return { featId, cantrips: 0, level1: 1, schools: ['illusion', 'necromancy'], abilityFrom: 'increase', fixedSpells: fixed('invisibility'), freeCast: 'chosen-and-fixed' };
    case 'ritual-caster':
      return { featId, cantrips: 0, level1: 'proficiency-bonus', ritualOnly: true, abilityFrom: 'increase', fixedSpells: [], freeCast: 'none' };
    case 'telekinetic':
      return { featId, cantrips: 0, level1: 0, abilityFrom: 'increase', fixedSpells: fixed('mage-hand'), freeCast: 'none' };
    case 'telepathic':
      return { featId, cantrips: 0, level1: 0, abilityFrom: 'increase', fixedSpells: fixed('detect-thoughts'), freeCast: 'fixed-only' };
    default:
      return undefined;
  }
}

/** Whether the feat asks the player for any spell pick or a spellcasting ability. */
export function featNeedsSpellPicks(featId: string | undefined): boolean {
  const rule = featSpellRule(featId);
  return !!rule && (rule.cantrips > 0 || rule.level1 !== 0 || rule.abilityFrom === 'chosen');
}

/** Whether the feat takes a level 1 spell pick (so the Spells page can say "none chosen yet"). */
export function featNeedsLevel1(featId: string | undefined): boolean {
  const rule = featSpellRule(featId);
  return !!rule && rule.level1 !== 0;
}

/** Whether the feat takes cantrip picks. */
export function featNeedsCantrips(featId: string | undefined): boolean {
  return (featSpellRule(featId)?.cantrips ?? 0) > 0;
}

/** How many level 1 spells the feat takes at a character level (Ritual Caster: the Proficiency Bonus). */
export function featLevel1Count(rule: FeatSpellRule, characterLevel: number): number {
  return rule.level1 === 'proficiency-bonus' ? proficiencyBonus(characterLevel) : rule.level1;
}

/** The spells a cantrip or level 1 pick may be, from the feat's list, schools or Ritual tag. */
export function featSpellOptions(rule: FeatSpellRule, kind: 'cantrip' | 'level1'): CatalogSpell[] {
  const level = kind === 'cantrip' ? 0 : 1;
  const pool = rule.list ? spellsForClass(rule.list) : [...SPELL_CATALOG];
  return pool.filter(
    (s) =>
      s.level === level &&
      (!rule.schools || rule.schools.includes(s.school)) &&
      (!rule.ritualOnly || s.ritual === true),
  );
}

/** The picks of a feat selection, read defensively (an old or imported save may hold anything). */
export interface FeatSpellPicks {
  cantrips: SpellId[];
  level1: SpellId[];
  ability?: Ability;
}

const asIds = (value: unknown, level: number): SpellId[] =>
  Array.isArray(value)
    ? ([...new Set(value.filter((v): v is string => typeof v === 'string' && getSpell(v)?.level === level))] as SpellId[])
    : [];

/** The spell picks stored on a feat selection, cleaned of unknown ids and wrong spell levels. */
export function readFeatSpellPicks(selection: Pick<FeatSelection, 'choices'>): FeatSpellPicks {
  const raw = selection.choices?.spells as { cantrips?: unknown; level1?: unknown; ability?: unknown } | undefined;
  const ability = FEAT_SPELL_ABILITIES.find((a) => a === raw?.ability);
  return { cantrips: asIds(raw?.cantrips, 0), level1: asIds(raw?.level1, 1), ...(ability ? { ability } : {}) };
}

/**
 * The stored picks that are options for the feat (right school and Ritual tag; an imported stray pick does not count).
 * Magic Initiate stays as lenient as its Origin picker and originFeatProgress: any cantrip or level 1 spell counts.
 */
export function legalFeatSpellPicks(selection: Pick<FeatSelection, 'choices' | 'featId'>): FeatSpellPicks {
  const picks = readFeatSpellPicks(selection);
  const rule = featSpellRule(selection.featId);
  if (!rule || rule.list) return picks;
  const cantrips = new Set<string>(featSpellOptions(rule, 'cantrip').map((s) => s.id));
  const level1 = new Set<string>(featSpellOptions(rule, 'level1').map((s) => s.id));
  return { ...picks, cantrips: picks.cantrips.filter((id) => cantrips.has(id)), level1: picks.level1.filter((id) => level1.has(id)) };
}

/**
 * The spellcasting ability of a feat's spells: the one the player chose (Magic Initiate) or the ability the feat
 * increased (the others). Undefined until it is known.
 */
export function featSpellAbility(selection: FeatSelection): Ability | undefined {
  const rule = featSpellRule(selection.featId);
  if (!rule) return undefined;
  if (rule.abilityFrom === 'chosen') return readFeatSpellPicks(selection).ability;
  return FEAT_SPELL_ABILITIES.find((a) => (selection.abilityIncreases?.[a] ?? 0) > 0);
}

/** Picks made and picks owed for a feat selection at a character level (the ability counts for Magic Initiate). */
export function featSpellProgress(selection: FeatSelection, characterLevel: number): { have: number; need: number } {
  const rule = featSpellRule(selection.featId);
  if (!rule) return { have: 0, need: 0 };
  const picks = legalFeatSpellPicks(selection);
  const level1 = featLevel1Count(rule, characterLevel);
  return {
    have: Math.min(rule.cantrips, picks.cantrips.length) + Math.min(level1, picks.level1.length) + (rule.abilityFrom === 'chosen' && picks.ability ? 1 : 0),
    need: rule.cantrips + level1 + (rule.abilityFrom === 'chosen' ? 1 : 0),
  };
}

/**
 * Why a selection's spell picks are not allowed, or undefined when they are: a spell of the wrong level, off the
 * feat's list, school or Ritual tag, more picks than the feat takes, a repeat, or an ability the feat does not allow.
 * Fewer picks than owed are fine (the player is still choosing).
 */
export function invalidFeatSpellPicks(character: Character, selection: FeatSelection): string | undefined {
  const rule = featSpellRule(selection.featId);
  const spells = selection.choices?.spells;
  if (!spells) return undefined;
  if (!rule) return 'This feat has no spell picks.';
  const raw = spells as { cantrips?: unknown; level1?: unknown; ability?: unknown };
  const cantrips = Array.isArray(raw.cantrips) ? (raw.cantrips as unknown[]) : [];
  const level1 = Array.isArray(raw.level1) ? (raw.level1 as unknown[]) : [];
  if (cantrips.length > rule.cantrips) return `Choose at most ${rule.cantrips} cantrips.`;
  if (level1.length > featLevel1Count(rule, character.level)) return 'Too many level 1 spells.';
  if (new Set([...cantrips, ...level1]).size !== cantrips.length + level1.length) return 'The same spell is picked twice.';
  const cantripOk = new Set(featSpellOptions(rule, 'cantrip').map((s) => s.id as string));
  const level1Ok = new Set(featSpellOptions(rule, 'level1').map((s) => s.id as string));
  if (!cantrips.every((id) => typeof id === 'string' && cantripOk.has(id))) return 'A cantrip is not an option for this feat.';
  if (!level1.every((id) => typeof id === 'string' && level1Ok.has(id))) return 'A level 1 spell is not an option for this feat.';
  if (raw.ability !== undefined && (rule.abilityFrom !== 'chosen' || !FEAT_SPELL_ABILITIES.includes(raw.ability as Ability))) {
    return 'That spellcasting ability is not allowed.';
  }
  return undefined;
}
