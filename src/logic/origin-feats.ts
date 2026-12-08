/**
 * Origin feat picks at character creation (PHB 2024 chapter 5 "Origin Feats").
 *
 * Three Origin feats ask the player for proficiencies when they are gained:
 *  - Crafter: three different Artisan's Tools from the Fast Crafting table (L8474).
 *  - Musician: three Musical Instruments (L8520).
 *  - Skilled: any combination of three skills or tools (L8532).
 * (Magic Initiate's spells are collected by a later step; its picks are not
 * counted here.) The picks are stored in `FeatSelection.choices`: `tools` and
 * `skills`. A background's level 0 selection also holds the background's own two
 * skills and its tool there, so the readers below take those out again.
 *
 * Duplicate rule: PHB 2024 "Parts of a Feat" (L8364): "A feat can be taken only
 * once unless its description states otherwise in a 'Repeatable' subsection."
 * Skilled (L8536) and the Magic Initiate feats (L8518, a different spell list
 * each time) are repeatable; every other Origin feat is not. So Human Versatile
 * may not repeat the background's Origin feat unless that feat is repeatable.
 *
 * Pure: no React, no storage. Imports data only (feats.ts imports this module).
 */

import type { Character, FeatSelection, SkillId, SpeciesSelection } from '../types/character';
import { SKILLS } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { EQUIPMENT_LIST } from '../data/equipment';
import { allFeats, getFeat, type FeatData } from '../data/feats';
import { getSpell, type SpellId } from '../data/spells';
import { getWeapon } from '../data/weapons';
import { BOON_RESISTANCE_TYPES } from '../data/damage-types';

/** Fast Crafting Artisan's Tools (PHB 2024 "Crafter", Fast Crafting table L8476). */
export const FAST_CRAFTING_TOOLS: readonly string[] = [
  "Carpenter's Tools",
  "Leatherworker's Tools",
  "Mason's Tools",
  "Potter's Tools",
  "Smith's Tools",
  "Tinker's Tools",
  "Weaver's Tools",
  "Woodcarver's Tools",
];

/** The Musical Instruments (PHB 2024 "Musical Instrument" L9896), by catalog name. */
export const INSTRUMENT_NAMES: readonly string[] = EQUIPMENT_LIST.filter((e) => e.id.startsWith('instrument-')).map(
  (e) => e.name,
);

/** Every tool in the equipment catalog, by name, for a Skilled tool pick. */
export const TOOL_NAMES: readonly string[] = [
  ...new Set(EQUIPMENT_LIST.filter((e) => e.kind === 'tool').map((e) => e.name)),
].sort();

const SKILL_IDS: readonly string[] = SKILLS.map((s) => s.id);

/** No Origin feat picks made (the wizard's starting state). */
export const EMPTY_ORIGIN_PICKS: { skills: SkillId[]; tools: string[] } = { skills: [], tools: [] };

/** The spell lists Magic Initiate offers (PHB 2024 p.201). */
export type MagicInitiateList = 'cleric' | 'druid' | 'wizard';

/** The list of a Magic Initiate feat id, or undefined for any other feat. */
export function magicInitiateList(featId: string | undefined): MagicInitiateList | undefined {
  const m = /^magic-initiate-(cleric|druid|wizard)$/.exec(featId ?? '');
  return m ? (m[1] as MagicInitiateList) : undefined;
}

/** What an Origin feat asks the player to pick. */
export interface OriginFeatNeeds {
  /** Tools or instruments to pick (Crafter, Musician), from `toolOptions`. */
  tools: number;
  /** The names the tool picks may be. */
  toolOptions: readonly string[];
  /** Picks that may each be a skill or a tool (Skilled). */
  skillsOrTools: number;
  /** Magic Initiate: the spell list its cantrips and level 1 spell come from (PHB 2024 p.201). */
  spellList?: MagicInitiateList;
}

/** The picks an Origin feat needs; all zero for a feat with none (Alert, Lucky, ...). */
export function originFeatNeeds(featId: string | undefined): OriginFeatNeeds {
  const feat = featId ? getFeat(featId) : undefined;
  const grants = feat?.mechanics.grants;
  const toolsFrom = feat?.mechanics.toolsFrom;
  return {
    tools: grants?.tools ?? 0,
    toolOptions: toolsFrom === 'musical-instruments' ? INSTRUMENT_NAMES : toolsFrom ? FAST_CRAFTING_TOOLS : TOOL_NAMES,
    skillsOrTools: grants?.skillsOrTools ?? 0,
    ...(magicInitiateList(featId) ? { spellList: magicInitiateList(featId) } : {}),
  };
}

/** Whether the feat asks for any proficiency pick. */
export function originFeatHasPicks(featId: string | undefined): boolean {
  const n = originFeatNeeds(featId);
  return n.tools > 0 || n.skillsOrTools > 0 || n.spellList !== undefined;
}

/** The Origin feats a Human may take with Versatile, in catalog order. */
export function versatileFeatOptions(): FeatData[] {
  return allFeats().filter((f) => f.category === 'origin');
}

/**
 * Whether a Human may take `featId` with Versatile, given the background's Origin
 * feat (PHB 2024 "Parts of a Feat" L8364: only a Repeatable feat can be taken twice).
 */
export function versatileFeatAllowed(featId: string, backgroundFeatId: string | undefined): boolean {
  const feat = getFeat(featId);
  if (!feat || feat.category !== 'origin') return false;
  return featId !== backgroundFeatId || feat.repeatable === true;
}

/** Picks made and picks owed for one feat's choices. */
export interface OriginFeatProgress {
  have: number;
  need: number;
  /** Explains a replacement tool pick or a lowered requirement (see `originToolPool`). */
  note?: string;
}

/** What a Crafter or Musician tool pick can still supply. */
export interface OriginToolPool {
  /** Own-list tools (Fast Crafting table or Musical Instruments) the character does not already have. */
  freeOwn: string[];
  /** Other tools, free, offered once the own list is exhausted (house rule). */
  replacements: string[];
  /** The picks that can be made: never above the feat's count, never above what is pickable. */
  effectiveNeed: number;
  replacementsAllowed: number;
  note?: string;
}

/**
 * The pool of a Crafter or Musician pick given the tools another source already grants (`held`, lowercase names,
 * from proficienciesAlreadyGranted with the feat's own source left out). When the own list has fewer unused tools
 * than the feat asks for, the rest open to any tool (house rule "Replacement proficiency when a list is exhausted",
 * `ruleOn`), or the requirement is lowered when the rule is off. Undefined for a feat without a tool list.
 */
export function originToolPool(featId: string | undefined, held: Readonly<Record<string, string>>, ruleOn = true): OriginToolPool | undefined {
  const n = originFeatNeeds(featId);
  if (n.tools === 0) return undefined;
  const isHeld = (t: string) => held[t.trim().toLowerCase()] !== undefined;
  const freeOwn = n.toolOptions.filter((t) => !isHeld(t));
  const ownKeys = new Set(n.toolOptions.map((t) => t.toLowerCase()));
  const replacements = freeOwn.length >= n.tools || !ruleOn ? [] : TOOL_NAMES.filter((t) => !ownKeys.has(t.toLowerCase()) && !isHeld(t));
  const effectiveNeed = Math.min(n.tools, freeOwn.length + replacements.length);
  const replacementsAllowed = Math.max(0, effectiveNeed - freeOwn.length);
  const note =
    freeOwn.length >= n.tools
      ? undefined
      : effectiveNeed < n.tools
        ? `Only ${effectiveNeed} of ${n.tools} tool picks can be made because no unused tool is left${ruleOn ? '' : ' (the house rule "Replacement proficiency when a list is exhausted" is off)'}, so the requirement is lowered.`
        : `Your list has ${freeOwn.length} unused tool${freeOwn.length === 1 ? '' : 's'} left, so ${replacementsAllowed} pick${replacementsAllowed === 1 ? ' is a replacement' : 's are replacements'}: any tool you do not have yet (house rule; the 2014 PHB allowed this, the 2024 PHB is silent).`;
  return { freeOwn, replacements, effectiveNeed, replacementsAllowed, ...(note ? { note } : {}) };
}

/**
 * Picks made and owed for an Origin feat. `choices` holds ONLY the feat's own
 * picks (see `featOwnChoices` for a background selection).
 */
export function originFeatProgress(
  featId: string | undefined,
  choices: FeatSelection['choices'] | undefined,
  /** Tools other sources grant (lowercase names); when given, an exhausted list opens to replacements or lowers the need. */
  heldTools?: Readonly<Record<string, string>>,
  ruleOn = true,
): OriginFeatProgress {
  const n = originFeatNeeds(featId);
  // Magic Initiate (PHB 2024 p.201): two cantrips, one level 1 spell, and the spellcasting ability.
  if (n.spellList) {
    const s = choices?.spells;
    return {
      have: Math.min(2, s?.cantrips.length ?? 0) + Math.min(1, s?.level1.length ?? 0) + (s?.ability ? 1 : 0),
      need: 4,
    };
  }
  const tools = new Set(choices?.tools ?? []);
  const skills = new Set(choices?.skills ?? []);
  if (n.skillsOrTools > 0) return { have: Math.min(n.skillsOrTools, tools.size + skills.size), need: n.skillsOrTools };
  if (n.tools > 0) {
    const ownPicked = [...tools].filter((t) => n.toolOptions.includes(t)).length;
    const pool = heldTools ? originToolPool(featId, heldTools, ruleOn) : undefined;
    if (!pool || pool.freeOwn.length >= n.tools) return { have: Math.min(n.tools, ownPicked), need: n.tools };
    const replPicked = [...tools].filter((t) => pool.replacements.includes(t)).length;
    return {
      have: Math.min(pool.effectiveNeed, ownPicked + Math.min(replPicked, pool.replacementsAllowed)),
      need: pool.effectiveNeed,
      ...(pool.note ? { note: pool.note } : {}),
    };
  }
  return { have: 0, need: 0 };
}

/**
 * The feat's own picks out of a level 0 BACKGROUND selection: the background's
 * two skills and its tool are removed from `choices.skills` and `choices.tools`.
 */
export function backgroundFeatOwnChoices(character: Character): FeatSelection['choices'] | undefined {
  const bg = getBackground(character.backgroundSelection?.id);
  const selection = (character.advancement?.feats ?? []).find(
    (f) => f.level === 0 && f.grantedBy === undefined && f.featId === bg?.originFeatId,
  );
  if (!selection?.choices) return undefined;
  const bgTool = character.backgroundSelection?.toolProficiency;
  const skills = (selection.choices.skills ?? []).filter((s) => !(bg?.skills as readonly string[] | undefined)?.includes(s));
  const tools = (selection.choices.tools ?? []).filter((t) => t !== bgTool);
  const out: NonNullable<FeatSelection['choices']> = {};
  if (skills.length > 0) out.skills = skills;
  if (tools.length > 0) out.tools = tools;
  if (selection.choices.spells) out.spells = selection.choices.spells;
  return Object.keys(out).length > 0 ? out : undefined;
}

// ─── Sanitising untrusted saves, drafts and share codes ──────────────────────

const MAX_NAME = 64;

/** Distinct, bounded strings from an unknown value (empty or absent when none). */
function strings(value: unknown, allow?: (s: string) => boolean): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== 'string' || v.length === 0 || v.length > MAX_NAME || out.includes(v)) continue;
    if (allow && !allow(v)) continue;
    out.push(v);
    if (out.length >= 12) break;
  }
  return out;
}

/** Feat choices from an untrusted value: skills must be real skill ids; the rest is bounded strings. */
export function sanitizeFeatChoices(value: unknown): FeatSelection['choices'] | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const out: NonNullable<FeatSelection['choices']> = {};
  const skills = strings(raw.skills, (s) => SKILL_IDS.includes(s)) as SkillId[];
  const expertise = strings(raw.expertise, (s) => SKILL_IDS.includes(s)) as SkillId[];
  const tools = strings(raw.tools);
  if (skills.length > 0) out.skills = skills;
  if (expertise.length > 0) out.expertise = expertise;
  if (tools.length > 0) out.tools = tools;
  if (typeof raw.notes === 'string' && raw.notes.length <= 200) out.notes = raw.notes;
  const spells = raw.spells;
  if (spells && typeof spells === 'object' && !Array.isArray(spells)) {
    const s = spells as Record<string, unknown>;
    const ability = s.ability;
    const cantrips = strings(s.cantrips, (id) => getSpell(id)?.level === 0).slice(0, 2) as SpellId[];
    const level1 = strings(s.level1, (id) => getSpell(id)?.level === 1).slice(0, 1) as SpellId[];
    const validAbility = ['int', 'wis', 'cha'].includes(ability as string);
    // Keep the block while any pick is made; the ability is optional until chosen.
    if (cantrips.length > 0 || level1.length > 0 || validAbility) {
      out.spells = { cantrips, level1, ...(validAbility ? { ability: ability as 'int' | 'wis' | 'cha' } : {}) };
    }
  }
  if (typeof raw.weaponMastery === 'string' && getWeapon(raw.weaponMastery) !== undefined) {
    out.weaponMastery = raw.weaponMastery;
    if (typeof raw.weaponMasteryRestAt === 'number' && Number.isFinite(raw.weaponMasteryRestAt) && raw.weaponMasteryRestAt >= 0) {
      out.weaponMasteryRestAt = raw.weaponMasteryRestAt;
    }
  }
  if (Array.isArray(raw.resistanceTypes)) {
    const types = raw.resistanceTypes.filter((t): t is string => typeof t === 'string' && BOON_RESISTANCE_TYPES.some((b) => b === t));
    const distinct = Array.from(new Set(types)).slice(0, 2);
    if (distinct.length > 0) {
      out.resistanceTypes = distinct;
      if (typeof raw.resistanceRestAt === 'number' && Number.isFinite(raw.resistanceRestAt) && raw.resistanceRestAt >= 0) {
        out.resistanceRestAt = raw.resistanceRestAt;
      }
    }
  }
  if (raw.damageType === 'acid' || raw.damageType === 'cold' || raw.damageType === 'fire' || raw.damageType === 'lightning' || raw.damageType === 'thunder') {
    out.damageType = raw.damageType;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Normalise the optional Versatile fields of an untrusted species object, in
 * place: an unknown or non-Origin feat id, or a wrong-typed value, drops both
 * fields. Old saves (no Versatile fields) come back untouched.
 */
export function sanitizeVersatile(species: unknown): void {
  if (!species || typeof species !== 'object' || Array.isArray(species)) return;
  const s = species as Record<string, unknown>;
  if (!('versatileFeat' in s) && !('versatileFeatChoices' in s)) return;
  const feat = typeof s.versatileFeat === 'string' ? getFeat(s.versatileFeat) : undefined;
  if (!feat || feat.category !== 'origin') {
    delete s.versatileFeat;
    delete s.versatileFeatChoices;
    return;
  }
  const choices = sanitizeFeatChoices(s.versatileFeatChoices);
  if (choices) s.versatileFeatChoices = choices;
  else delete s.versatileFeatChoices;
}

/**
 * The Human Versatile feat as a level 0 feat selection, or undefined (not a
 * Human, none chosen, or an unusable id). Defensive: a species object that
 * came from an untrusted source is read, never trusted.
 */
export function versatileSelection(species: SpeciesSelection | undefined): FeatSelection | undefined {
  if (species?.id !== 'human' || typeof species.versatileFeat !== 'string') return undefined;
  const feat = getFeat(species.versatileFeat);
  if (!feat || feat.category !== 'origin') return undefined;
  const choices = sanitizeFeatChoices(species.versatileFeatChoices);
  return {
    featId: feat.id,
    level: 0,
    choices: { ...(choices ?? {}), notes: 'Species: Human (Versatile)' },
  };
}
