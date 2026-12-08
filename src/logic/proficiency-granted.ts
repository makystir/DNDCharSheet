/**
 * Duplicate prevention for every kind of proficiency pick (skills, tools, languages, spells).
 *
 * One source of truth: `proficienciesAlreadyGranted(character, kind, excluding)` lists what a
 * character already has from every source, each with the source named in words ("your Criminal
 * background", "your Musician feat picks"). A picker passes the source of its OWN picks in
 * `excluding`, so a pick never blocks itself, and disables every other entry with that reason.
 * `findDuplicatePicks` is the matching clean-up: when an earlier change makes an existing pick a
 * duplicate, the later pick is removed and the notice names what now grants it.
 *
 * RULES: the PHB 2024 prints no "pick another" rule for skills, tools, languages or spells. It says
 * the Proficiency Bonus is never added twice ("Proficiency Bonus"), a feat is taken once unless it is
 * Repeatable ("Parts of a Feat", Magic Initiate needs a different list each time, L8518), the Pact of
 * the Tome may not repeat a spell you already have prepared (p.156), and the Illusionist's Minor
 * Illusion becomes a different Wizard cantrip if already known (L7770). A second source of the same
 * proficiency, tool, language or spell is wasted, so the wizard audit decision (Q2) is to PREVENT it.
 * This is a product decision, not a printed rule. Open question flagged in the audit report: the
 * same spell from two sources with different spellcasting abilities.
 *
 * Pure: no React, no storage. The skill rules stay in skill-picks.ts and are reused here.
 */

import type { Character, ClassChoiceKey, SkillId } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { ARTISANS_TOOLS, MUSICAL_INSTRUMENTS } from '../data/class-options';
import { getFeat } from '../data/feats';
import { getSpell } from '../data/spells';
import { backgroundToolDisplayName } from './backgrounds';
import { classProficiencies, resolveClasses } from './classes';
import { choiceGrantedSkills } from './class-choice-effects';
import { characterFeats } from './feats';
import { alternativeCantripsForClass } from './fighting-style-alternative';
import { grantedSpellSources } from './granted-spells';
import { COMMON_LANGUAGE, featureLanguageGrants } from './languages';
import { backgroundFeatOwnChoices, magicInitiateList, sanitizeFeatChoices } from './origin-feats';
import { skillsAlreadyGranted } from './skill-picks';
import { classAlwaysPreparedSpells } from './spellcasting';

export type ProficiencyKind = 'skill' | 'tool' | 'language' | 'spell';

/**
 * The source of a pick, named by the picker that edits it so its own picks are left out:
 * 'class-skills', 'species-skill', 'background-feat', 'versatile-feat', 'background-tool',
 * 'creation-languages', 'feature-languages', 'pact-tome', 'species-spells', `class-spells:<classId>`,
 * `fighting-style-alt:<classId>` and
 * `class-choice:<ClassChoiceKey>`.
 */
export type PickSource = string;

const HUMAN_VERSATILE_NOTE = 'Species: Human (Versatile)';

/** Lowercase key for a tool or language name, so "Thieves' Tools" and "thieves' tools" match. */
export const proficiencyKey = (name: string): string => name.trim().toLowerCase();

/** The reason text for a picker row ("already granted by your Criminal background"), or undefined when free. */
export function grantedReason(granted: Readonly<Record<string, string>>, name: string): string | undefined {
  return granted[proficiencyKey(name)] ?? granted[name];
}

/** "already granted by X" for the option label. */
export const alreadyGrantedText = (source: string): string => `already granted by ${source}`;

// ─── The feat picks by source ────────────────────────────────────────────────

interface FeatPicks {
  featId: string;
  skills: string[];
  tools: string[];
  cantrips: string[];
  level1: string[];
}

/** The background feat's own picks, the Human Versatile feat's picks, and the other feats taken later. */
function featPicksBySource(character: Character): { background?: FeatPicks; versatile?: FeatPicks; others: FeatPicks[] } {
  const bg = getBackground(character.backgroundSelection?.id);
  const bgChoices = backgroundFeatOwnChoices(character);
  const result: { background?: FeatPicks; versatile?: FeatPicks; others: FeatPicks[] } = { others: [] };
  if (bg) {
    result.background = {
      featId: bg.originFeatId,
      skills: [...(bgChoices?.skills ?? [])],
      tools: [...(bgChoices?.tools ?? [])],
      cantrips: [...(bgChoices?.spells?.cantrips ?? [])],
      level1: [...(bgChoices?.spells?.level1 ?? [])],
    };
  }
  const species = character.species;
  if (species?.id === 'human' && typeof species.versatileFeat === 'string') {
    const choices = sanitizeFeatChoices(species.versatileFeatChoices);
    result.versatile = {
      featId: species.versatileFeat,
      skills: [...(choices?.skills ?? [])],
      tools: [...(choices?.tools ?? [])],
      cantrips: [...(choices?.spells?.cantrips ?? [])],
      level1: [...(choices?.spells?.level1 ?? [])],
    };
  }
  let skippedBackground = false;
  for (const selection of characterFeats(character)) {
    if (selection.choices?.notes === HUMAN_VERSATILE_NOTE) continue;
    if (!skippedBackground && selection.level === 0 && selection.grantedBy === undefined && selection.featId === bg?.originFeatId) {
      skippedBackground = true;
      continue;
    }
    const c = selection.choices;
    result.others.push({
      featId: selection.featId,
      skills: [...(c?.skills ?? [])],
      tools: [...(c?.tools ?? [])],
      cantrips: [...(c?.spells?.cantrips ?? [])],
      level1: [...(c?.spells?.level1 ?? [])],
    });
  }
  return result;
}

const featName = (id: string): string => getFeat(id)?.name ?? id;

// ─── Skills ──────────────────────────────────────────────────────────────────

function skillsGranted(character: Character, excluding: readonly PickSource[]): Partial<Record<SkillId, string>> {
  const skip = new Set(excluding);
  const feats = featPicksBySource(character);
  const speciesChoices: Record<string, string> = {};
  for (const [k, v] of Object.entries(character.species ?? {})) if (typeof v === 'string') speciesChoices[k] = v;
  const originSkills = [
    ...(skip.has('background-feat') ? [] : (feats.background?.skills ?? [])),
    ...(skip.has('versatile-feat') ? [] : (feats.versatile?.skills ?? [])),
  ] as SkillId[];
  const out = skillsAlreadyGranted(
    {
      backgroundId: character.backgroundSelection?.id ?? '',
      speciesId: character.species?.id ?? '',
      speciesChoices,
      classSkills: skip.has('class-skills') ? [] : (character.classes ?? []).flatMap((c) => c.skillChoices ?? []),
      originSkills,
    },
    skip.has('species-skill') ? 'species' : 'none',
  );
  const add = (skill: string, source: string) => {
    const id = skill as SkillId;
    out[id] = out[id] === undefined ? source : `${out[id]} and ${source}`;
  };
  // Skills later feats and class feature choices grant (Skill Expert, Primal Knowledge, Student of War, ...).
  for (const f of feats.others) for (const skill of f.skills) add(skill, `your ${featName(f.featId)} feat`);
  const withoutOwn: Character = { ...character, classChoices: { ...(character.classChoices ?? {}) } };
  for (const source of skip) {
    if (source.startsWith('class-choice:')) delete withoutOwn.classChoices?.[source.slice('class-choice:'.length) as ClassChoiceKey];
  }
  for (const [skill, label] of Object.entries(choiceGrantedSkills(withoutOwn))) add(skill, label as string);
  return out;
}

// ─── Tools ───────────────────────────────────────────────────────────────────

const TOOL_CHOICE_KEYS: readonly ClassChoiceKey[] = [
  'bard.instruments',
  'monk.tool',
  'fighter.studentOfWarTool',
  'bard.multiclassInstrument',
];

export const toolNameForOption = (id: string): string | undefined =>
  [...ARTISANS_TOOLS, ...MUSICAL_INSTRUMENTS].find((t) => t.id === id)?.name;

/** A class tool line that names a pick still to be made ("Three Musical Instruments of your choice"). */
const isToolPlaceholder = (line: string): boolean => /of your choice|^One type of/i.test(line);

function toolsGranted(character: Character, excluding: readonly PickSource[]): Record<string, string> {
  const skip = new Set(excluding);
  const out: Record<string, string> = {};
  const add = (name: string | undefined, source: string) => {
    if (!name) return;
    const key = proficiencyKey(name);
    out[key] = out[key] === undefined ? source : `${out[key]} and ${source}`;
  };
  const className = (id: string) => resolveClasses(character).find((c) => c.entry.id === id)?.data.name ?? id;
  const pickNames = new Set<string>();
  for (const key of TOOL_CHOICE_KEYS) {
    for (const id of character.classChoices?.[key] ?? []) {
      const name = toolNameForOption(id);
      if (!name) continue;
      pickNames.add(proficiencyKey(name));
      if (!skip.has(`class-choice:${key}`)) add(name, `your ${key.startsWith('bard') ? 'Bard' : key.startsWith('monk') ? 'Monk' : 'Fighter'} tool pick`);
    }
  }
  const first = (character.classes ?? [])[0];
  for (const line of classProficiencies(character).tools) {
    if (isToolPlaceholder(line) || pickNames.has(proficiencyKey(line))) continue;
    add(line, `your ${className(first?.id ?? '')} class`);
  }
  const bg = getBackground(character.backgroundSelection?.id);
  const stored = character.backgroundSelection?.toolProficiency;
  if (stored && !skip.has('background-tool')) add(backgroundToolDisplayName(stored), `your ${bg?.name ?? 'background'} background`);
  const feats = featPicksBySource(character);
  const bgTool = stored ? backgroundToolDisplayName(stored) : undefined;
  if (!skip.has('background-feat') && feats.background) {
    for (const t of feats.background.tools) if (t !== bgTool) add(t, `your ${featName(feats.background.featId)} feat picks (background)`);
  }
  if (!skip.has('versatile-feat') && feats.versatile) {
    for (const t of feats.versatile.tools) add(t, `your ${featName(feats.versatile.featId)} feat picks (Versatile)`);
  }
  for (const f of feats.others) for (const t of f.tools) add(t, `your ${featName(f.featId)} feat`);
  return out;
}

// ─── Languages ───────────────────────────────────────────────────────────────

function languagesGranted(character: Character, excluding: readonly PickSource[]): Record<string, string> {
  const skip = new Set(excluding);
  const out: Record<string, string> = { [COMMON_LANGUAGE]: 'Common, which every character knows' };
  const add = (lang: string, source: string) => {
    const key = proficiencyKey(lang);
    if (key && out[key] === undefined) out[key] = source;
  };
  const { fixed, chooseCount } = featureLanguageGrants(character);
  for (const lang of fixed) add(lang, 'your class features');
  if (!skip.has('creation-languages')) for (const lang of character.languages?.chosen ?? []) add(lang, 'your two chosen languages');
  if (!skip.has('feature-languages')) {
    for (const lang of (character.languages?.granted ?? []).slice(0, chooseCount)) add(lang, 'your class feature language picks');
  }
  return out;
}

// ─── Spells ──────────────────────────────────────────────────────────────────

function spellsGranted(character: Character, excluding: readonly PickSource[]): Record<string, string> {
  const skip = new Set(excluding);
  const out: Record<string, string> = {};
  const add = (id: string | undefined, source: string) => {
    if (!id || !getSpell(id)) return;
    out[id] = out[id] === undefined ? source : `${out[id]} and ${source}`;
  };
  for (const source of grantedSpellSources(character)) {
    // The Book of Shadows picks are listed below under their own exclusion id.
    if (source.origin !== 'species' || skip.has('species-spells')) continue;
    for (const id of [...source.cantrips, ...source.spells, ...source.upcoming.map((u) => u.spellId)]) add(id, source.label);
  }
  const feats = featPicksBySource(character);
  if (feats.background && magicInitiateList(feats.background.featId) && !skip.has('background-feat')) {
    for (const id of [...feats.background.cantrips, ...feats.background.level1]) add(id, `your ${featName(feats.background.featId)} feat picks (background)`);
  }
  if (feats.versatile && magicInitiateList(feats.versatile.featId) && !skip.has('versatile-feat')) {
    for (const id of [...feats.versatile.cantrips, ...feats.versatile.level1]) add(id, `your ${featName(feats.versatile.featId)} feat picks (Versatile)`);
  }
  for (const f of feats.others) {
    if (magicInitiateList(f.featId)) for (const id of [...f.cantrips, ...f.level1]) add(id, `your ${featName(f.featId)} feat`);
  }
  for (const { entry, data } of resolveClasses(character)) {
    if (!skip.has(`class-spells:${entry.id}`)) {
      const bucket = character.spellcasting?.byClass?.[entry.id];
      for (const id of [...(bucket?.cantrips ?? []), ...(bucket?.spellbook ?? []), ...(bucket?.prepared ?? [])]) add(id, `your ${data.name} spells`);
      for (const id of classAlwaysPreparedSpells(entry, character)) add(id, `your ${data.name} features`);
    }
    if (!skip.has(`fighting-style-alt:${entry.id}`)) {
      for (const id of alternativeCantripsForClass(character, entry.id)) add(id, `your ${data.name} fighting style cantrips`);
    }
  }
  if (!skip.has('pact-tome')) {
    const tome = character.spellcasting?.pactTome;
    for (const id of [...(tome?.cantrips ?? []), ...(tome?.rituals ?? [])]) add(id, 'your Pact of the Tome picks');
  }
  return out;
}

// ─── The shared entry point ──────────────────────────────────────────────────

/** Skills already granted, by SkillId, with the source in words. */
export function proficienciesAlreadyGranted(character: Character, kind: 'skill', excluding?: readonly PickSource[]): Partial<Record<SkillId, string>>;
/** Tools (key: lowercase name), languages (key: lowercase id) or spells (key: spell id) already granted, with the source in words. */
export function proficienciesAlreadyGranted(character: Character, kind: 'tool' | 'language' | 'spell', excluding?: readonly PickSource[]): Record<string, string>;
export function proficienciesAlreadyGranted(
  character: Character,
  kind: ProficiencyKind,
  excluding: readonly PickSource[] = [],
): Partial<Record<SkillId, string>> | Record<string, string> {
  switch (kind) {
    case 'skill':
      return skillsGranted(character, excluding);
    case 'tool':
      return toolsGranted(character, excluding);
    case 'language':
      return languagesGranted(character, excluding);
    case 'spell':
      return spellsGranted(character, excluding);
  }
}

// ─── Clean-up when an earlier change creates a duplicate ─────────────────────

/** A group of picks that come from one source, listed in order of authority (earlier wins). */
export interface PickGroup {
  id: string;
  /** The source in words, e.g. "your Criminal background". */
  label: string;
  items: readonly string[];
  /** A fixed grant: counted as held but never removed (background, species, class). */
  fixed?: boolean;
  /** Display name for the notice. */
  name?: (item: string) => string;
}

/** A pick removed because it became a duplicate, for the notice shown to the player. */
export interface RemovedPick {
  kind: ProficiencyKind;
  /** Display name of the removed pick. */
  item: string;
  /** The group id the pick was removed from. */
  from: string;
  /** That group in words, e.g. "your Musician feat picks (background)". */
  fromLabel: string;
  /** What now grants it, e.g. "your Criminal background". */
  grantedBy: string;
}

/**
 * Walk the groups in order; an item an earlier group already holds is removed from the later one.
 * `kept` has the cleaned items per group id (the same array when nothing changed).
 */
export function findDuplicatePicks(
  kind: ProficiencyKind,
  groups: readonly PickGroup[],
): { kept: Record<string, readonly string[]>; removed: RemovedPick[] } {
  const seen = new Map<string, string>();
  const kept: Record<string, readonly string[]> = {};
  const removed: RemovedPick[] = [];
  const keyOf = (item: string) => (kind === 'tool' || kind === 'language' ? proficiencyKey(item) : item);
  for (const group of groups) {
    const keep: string[] = [];
    for (const item of group.items) {
      const key = keyOf(item);
      const holder = seen.get(key);
      if (holder !== undefined && !group.fixed) {
        removed.push({ kind, item: group.name ? group.name(item) : item, from: group.id, fromLabel: group.label, grantedBy: holder });
        continue;
      }
      if (holder === undefined) seen.set(key, group.label);
      keep.push(item);
    }
    kept[group.id] = keep.length === group.items.length ? group.items : keep;
  }
  return { kept, removed };
}

/** "Thieves' Tools was removed from your Musician feat picks: your Criminal background already grants it." */
export function removedPickText(r: RemovedPick): string {
  return `${r.item} was removed from ${r.fromLabel} because ${r.grantedBy} already grants it. Choose a different one.`;
}
