/**
 * Spells a character has from somewhere other than a class: species traits, the
 * Elf lineage, the Gnome lineage, the Tiefling legacy and the Magic Initiate feat.
 *
 * Only the choices are stored (the lineage or legacy, the spellcasting ability, the
 * High Elf cantrip, the Magic Initiate picks). The sources are DERIVED here, so a
 * character that levels up to 3 or 5 gains the lineage spells without a data change.
 *
 * RULES (PHB 2024, verified on the page images):
 *  - Aasimar p.186 Light Bearer: Light; Charisma is the spellcasting ability for it.
 *  - Elf p.190 Elven Lineage: cantrip at level 1, a spell at character levels 3 and 5,
 *    always prepared, cast once per Long Rest without a slot or with a slot; the
 *    spellcasting ability (Int, Wis or Cha) is chosen with the lineage. High Elf may
 *    replace Prestidigitation with a Wizard cantrip after a Long Rest.
 *  - Gnome p.191 Gnomish Lineage: Forest Gnome Minor Illusion and Speak with Animals
 *    (always prepared, free casts = Proficiency Bonus per Long Rest); Rock Gnome Mending
 *    and Prestidigitation; Int, Wis or Cha chosen with the lineage.
 *  - Tiefling p.197 Fiendish Legacy and Otherworldly Presence: Thaumaturgy plus the legacy
 *    cantrip and the level 3 and 5 spells, using the legacy's chosen ability.
 *  - Magic Initiate p.201: two cantrips and one level 1 spell from the Cleric, Druid or
 *    Wizard list; Int, Wis or Cha chosen when the feat is selected; the level 1 spell is
 *    always prepared and can be cast once per Long Rest without a slot.
 *  - Fey-Touched, Shadow-Touched, Ritual Caster, Telekinetic and Telepathic (PHB 2024 chapter 5
 *    "Feat List"): see feat-spell-rules.ts. Their ability is the one the feat increased.
 *
 * Spell save DC and spell attack bonus follow PHB 2024 ch.7 "Spellcasting":
 * 8 + Proficiency Bonus + ability modifier, and Proficiency Bonus + ability modifier.
 *
 * Pure: no React, no storage.
 */
import type { Ability, Character } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import { getFeat } from '../data/feats';
import { getSpecies } from '../data/species';
import type { SpeciesChoiceOption, SpeciesSpellGrant } from '../data/species';
import { getSpell, spellsForClass } from '../data/spells';
import type { SpellId } from '../data/spells';
import { abilityModifier, proficiencyBonus } from './abilities';
import type { Breakdown } from './breakdown';
import { exhaustionLevelOf, withExhaustion } from './conditions';
import { characterFeats, effectiveAbilityScores } from './feats';
import { featSpellAbility, featSpellRule, legalFeatSpellPicks } from './feat-spell-rules';
import { hasPactOfTheTome, pactTomePicks } from './pact-tome';
import { anySpellcaster } from './spellcasting';

/** A spell that is part of a source but not unlocked yet (a lineage spell above the character's level). */
export interface UpcomingGrantedSpell {
  spellId: SpellId;
  minLevel: number;
}

/** How often a granted spell can be cast without a slot. */
export interface GrantedFreeCast {
  spellId: SpellId;
  per: 'long-rest' | 'proficiency-bonus';
  /** The resource tracker id (resources.ts) when one exists. */
  resource?: string;
}

export interface GrantedSpellSource {
  /** Stable id, e.g. 'species:elf' or 'feat:magic-initiate-cleric'. */
  id: string;
  origin: 'feat' | 'species' | 'invocation';
  /** The species id or feat id. */
  originId: string;
  /** Heading shown on the Spells page, e.g. "Elf (High Elf)" or "Magic Initiate (Cleric)". */
  label: string;
  /** The spellcasting ability, or undefined until the player chooses it. */
  ability: Ability | undefined;
  /** Cantrips known from this source. */
  cantrips: SpellId[];
  /** Leveled spells unlocked at the character's level (always prepared when `alwaysPrepared`). */
  spells: SpellId[];
  alwaysPrepared: boolean;
  freeCasts: GrantedFreeCast[];
  /** Leveled spells the source grants at a higher character level. */
  upcoming: UpcomingGrantedSpell[];
  /** The spell list a replacement cantrip comes from (High Elf swap: Wizard). */
  swappableCantrip?: SpellId;
  /** The class whose casting the spells count as (the Pact of the Tome, FEAT-008). */
  asClass?: string;
  minLevel?: number;
}

/** The option of the species' choice spec the character picked (lineage or legacy), if any. */
function chosenOption(character: Character): SpeciesChoiceOption | undefined {
  const sel = character.species;
  const species = getSpecies(sel?.id);
  if (!sel || !species) return undefined;
  const raw = sel as unknown as Record<string, unknown>;
  for (const spec of species.choices ?? []) {
    if (spec.kind !== 'elvenLineage' && spec.kind !== 'gnomishLineage' && spec.kind !== 'fiendishLegacy') continue;
    const value = raw[spec.field];
    const option = spec.options.find((o) => o.id === value);
    if (option) return option;
  }
  return undefined;
}

/** Whether the species lets the player choose the ability (a lineage or legacy species). */
export function speciesNeedsSpellAbility(speciesId: string | undefined): boolean {
  const species = getSpecies(speciesId);
  return !!species?.choices?.some((c) => c.kind === 'spellcastingAbility');
}

/** Replace the High Elf's Prestidigitation with the stored Wizard cantrip. */
function applyHighElfSwap(character: Character, grants: SpeciesSpellGrant[]): SpeciesSpellGrant[] {
  const swap = character.species?.highElfCantrip;
  if (character.species?.elvenLineage !== 'highElf' || !swap || getSpell(swap)?.level !== 0) return grants;
  return grants.map((g) => (g.swappable ? { ...g, spellId: swap } : g));
}

function speciesSource(character: Character): GrantedSpellSource | undefined {
  const sel = character.species;
  const species = getSpecies(sel?.id);
  if (!sel || !species) return undefined;
  const option = chosenOption(character);
  const grants = applyHighElfSwap(character, [...(species.spells ?? []), ...(option?.spells ?? [])]);
  if (grants.length === 0) return undefined;
  const level = character.level;
  const unlocked = grants.filter((g) => g.minLevel <= level);
  const cantrips = unlocked.filter((g) => getSpell(g.spellId)?.level === 0).map((g) => g.spellId);
  const spells = unlocked.filter((g) => (getSpell(g.spellId)?.level ?? 0) > 0).map((g) => g.spellId);
  const upcoming = grants
    .filter((g) => g.minLevel > level && (getSpell(g.spellId)?.level ?? 0) > 0)
    .map((g) => ({ spellId: g.spellId, minLevel: g.minLevel }));
  const ability = species.fixedSpellAbility ?? sel.spellcastingAbility;
  const swappable = grants.find((g) => g.swappable)?.spellId;
  return {
    id: `species:${species.id}`,
    origin: 'species',
    originId: species.id,
    label: option ? `${species.name} (${option.label})` : species.name,
    ability,
    cantrips,
    spells,
    alwaysPrepared: true,
    freeCasts: unlocked
      .filter((g) => g.freeCast !== undefined && (getSpell(g.spellId)?.level ?? 0) > 0)
      .map((g) => ({ spellId: g.spellId, per: g.freeCast as GrantedFreeCast['per'], resource: `species.${g.spellId}` })),
    upcoming,
    ...(swappable ? { swappableCantrip: swappable } : {}),
  };
}

function featSources(character: Character): GrantedSpellSource[] {
  const out: GrantedSpellSource[] = [];
  const seen = new Map<string, number>();
  for (const selection of characterFeats(character)) {
    const n = seen.get(selection.featId) ?? 0;
    seen.set(selection.featId, n + 1);
    const rule = featSpellRule(selection.featId);
    if (!rule) continue;
    const feat = getFeat(selection.featId);
    const picks = legalFeatSpellPicks(selection);
    // Same owner key as resourceTrackers (resources.ts), so the free cast reads the same pool.
    const ownerKey = n === 0 ? `feat:${selection.featId}` : `feat:${selection.featId}@${n}`;
    const fixedSpells = rule.fixedSpells.filter((id) => getSpell(id) !== undefined);
    const freeCasts: GrantedFreeCast[] = [];
    // Resource ids follow the feat's `uses` (data/feats.ts): one pool, or one tracker per variant (Fey-Touched, Shadow-Touched).
    if (rule.freeCast === 'level1') {
      for (const spellId of picks.level1) freeCasts.push({ spellId, per: 'long-rest', resource: `${ownerKey}.free-cast` });
    } else if (rule.freeCast === 'chosen-and-fixed') {
      for (const spellId of picks.level1) freeCasts.push({ spellId, per: 'long-rest', resource: `${ownerKey}.free-cast#0` });
      for (const spellId of fixedSpells) freeCasts.push({ spellId, per: 'long-rest', resource: `${ownerKey}.free-cast#1` });
    } else if (rule.freeCast === 'fixed-only') {
      for (const spellId of fixedSpells) freeCasts.push({ spellId, per: 'long-rest', resource: `${ownerKey}.detect-thoughts` });
    }
    out.push({
      id: ownerKey,
      origin: 'feat',
      originId: selection.featId,
      label: feat?.name ?? selection.featId,
      ability: featSpellAbility(selection),
      cantrips: [...picks.cantrips, ...fixedSpells.filter((id) => getSpell(id)?.level === 0)],
      spells: [...picks.level1, ...fixedSpells.filter((id) => (getSpell(id)?.level ?? 0) > 0)],
      alwaysPrepared: true,
      freeCasts,
      upcoming: [],
    });
  }
  return out;
}

/**
 * The Pact of the Tome's Book of Shadows (PHB 2024 p.156): three cantrips and two level 1 Ritual
 * spells from any class list. They function as Warlock spells (`asClass`), so the Warlock's own
 * spell list shows them (known-spells.ts) and this source is not drawn as a separate card.
 */
function tomeSource(character: Character): GrantedSpellSource | undefined {
  if (!hasPactOfTheTome(character)) return undefined;
  const picks = pactTomePicks(character);
  return {
    id: 'invocation:pact-of-the-tome',
    origin: 'invocation',
    originId: 'pact-of-the-tome',
    label: 'Pact of the Tome (Book of Shadows)',
    ability: 'cha',
    cantrips: picks.cantrips,
    spells: picks.rituals,
    alwaysPrepared: false,
    freeCasts: [],
    upcoming: [],
    asClass: 'warlock',
  };
}

/** Every granted spell source the character has: species, then feats, then invocations. */
export function grantedSpellSources(character: Character): GrantedSpellSource[] {
  const species = speciesSource(character);
  const tome = tomeSource(character);
  return [...(species ? [species] : []), ...featSources(character), ...(tome ? [tome] : [])];
}

/**
 * Whether the Spells page is shown: a class caster, or a character with species or feat
 * spells (a Tiefling Fighter, an Acolyte Barbarian), who sees only those spells there.
 */
export function hasSpellsPage(character: Character): boolean {
  return anySpellcaster(character) || grantedSpellSources(character).length > 0;
}

/**
 * The granted spells the Combat page lists (audit A3). Sources that work as a class's spells
 * (`asClass`, the Pact of the Tome) are left out: the class list already shows them. A spell the
 * class lists already show (`alreadyShown`) is dropped so it appears once, unless it has a free
 * cast here, since the free cast is a separate way to cast it. Sources left with no spell are dropped.
 */
export function combatGrantedSources(character: Character, alreadyShown: ReadonlySet<string> = new Set()): GrantedSpellSource[] {
  const out: GrantedSpellSource[] = [];
  for (const source of grantedSpellSources(character)) {
    if (source.asClass) continue;
    const keep = (id: SpellId) => !alreadyShown.has(id) || source.freeCasts.some((f) => f.spellId === id);
    const cantrips = source.cantrips.filter(keep);
    const spells = source.spells.filter(keep);
    if (cantrips.length + spells.length === 0) continue;
    out.push({ ...source, cantrips, spells });
  }
  return out;
}

/** The spell ids of one source (cantrips then leveled spells). */
export function sourceSpellIds(source: GrantedSpellSource): SpellId[] {
  return [...source.cantrips, ...source.spells];
}

/** The Wizard cantrips a High Elf can swap to (PHB 2024 p.190). */
export function highElfSwapOptions(): SpellId[] {
  return spellsForClass('wizard')
    .filter((s) => s.level === 0)
    .map((s) => s.id);
}

/**
 * Spell save DC for a source: 8 + Proficiency Bonus + the source's ability modifier
 * (PHB 2024 ch.7 "Spellcasting"). Undefined until the ability is chosen.
 */
export function grantedSaveDcBreakdown(character: Character, source: GrantedSpellSource): Breakdown | undefined {
  if (!source.ability) return undefined;
  const pb = proficiencyBonus(character.level);
  const mod = abilityModifier(effectiveAbilityScores(character)[source.ability]);
  return {
    total: 8 + pb + mod,
    components: [
      { label: 'Base', value: 8 },
      { label: 'Proficiency', value: pb },
      { label: `${ABILITY_NAMES[source.ability]} mod`, value: mod },
    ],
  };
}

/** Spell attack bonus for a source: Proficiency Bonus + the source's ability modifier. */
export function grantedAttackBreakdown(character: Character, source: GrantedSpellSource): Breakdown | undefined {
  if (!source.ability) return undefined;
  const pb = proficiencyBonus(character.level);
  const mod = abilityModifier(effectiveAbilityScores(character)[source.ability]);
  // A spell attack roll is a D20 Test: Exhaustion (PHB 2024 L21024) is its own component.
  return withExhaustion(
    {
      total: pb + mod,
      components: [
        { label: 'Proficiency', value: pb },
        { label: `${ABILITY_NAMES[source.ability]} mod`, value: mod },
      ],
    },
    exhaustionLevelOf(character),
  );
}

/**
 * Normalise the optional High Elf cantrip of an untrusted species object, in place:
 * it survives only on a High Elf and only as a Wizard-list cantrip.
 */
export function sanitizeSpeciesSpells(species: unknown): void {
  if (!species || typeof species !== 'object' || Array.isArray(species)) return;
  const s = species as Record<string, unknown>;
  if ('highElfCantripRestAt' in s) {
    const at = s.highElfCantripRestAt;
    if (s.id !== 'elf' || s.elvenLineage !== 'highElf' || typeof at !== 'number' || !Number.isFinite(at) || at < 0) {
      delete s.highElfCantripRestAt;
    }
  }
  if (!('highElfCantrip' in s)) return;
  const id = s.highElfCantrip;
  const ok =
    typeof id === 'string' &&
    s.id === 'elf' &&
    s.elvenLineage === 'highElf' &&
    highElfSwapOptions().includes(id as SpellId);
  if (!ok) delete s.highElfCantrip;
}
