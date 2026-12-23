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

import type { Character, ClassChoiceKey, FeatSelection, SkillId } from '../types/character';
import { SKILLS } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { ARTISANS_TOOLS, MUSICAL_INSTRUMENTS } from '../data/class-options';
import { getFeat } from '../data/feats';
import { getSpell } from '../data/spells';
import { getWeapon } from '../data/weapons';
import { resistanceDuplicateTexts, resistanceHeldElsewhere } from './resistance-picks';
import { backgroundToolDisplayName } from './backgrounds';
import { classProficiencies, resolveClasses } from './classes';
import { choiceGrantedSkills } from './class-choice-effects';
import { CLASS_CHOICE_GRANTS } from './class-choices';
import { characterFeats } from './feats';
import { alternativeCantripsForClass } from './fighting-style-alternative';
import { featSpellRule } from './feat-spell-rules';
import { grantedSpellSources } from './granted-spells';
import { SAVANT_PICK_SOURCE, savantSpellIds } from './savant-core';
import { DISCOVERIES_PICK_SOURCE, discoveriesSpellIds } from './lore-core';
import { COMMON_LANGUAGE, LANGUAGES, featureLanguageGrants } from './languages';
import { backgroundFeatOwnChoices, magicInitiateList, sanitizeFeatChoices } from './origin-feats';
import { skillsAlreadyGranted } from './skill-picks';
import { effectiveSkillTraining } from './skills';
import { classAlwaysPreparedSpells } from './spellcasting';

export type ProficiencyKind = 'skill' | 'tool' | 'language' | 'spell';

/**
 * The source of a pick, named by the picker that edits it so its own picks are left out:
 * 'class-skills', 'species-skill', 'background-feat', 'versatile-feat', 'background-tool',
 * 'creation-languages', 'feature-languages', 'pact-tome', 'species-spells', `class-spells:<classId>`,
 * `fighting-style-alt:<classId>` and
 * `class-choice:<ClassChoiceKey>`, `class-skills:<classId>` (one class entry's skill picks) and
 * `feat:<level>:<featId>` (the picks of one later feat, see `featPickSource`).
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
  /** Exclusion id of a feat taken later: `feat:<level>:<featId>`. */
  key?: string;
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
      key: featPickSource(selection),
      skills: [...(c?.skills ?? [])],
      tools: [...(c?.tools ?? [])],
      cantrips: [...(c?.spells?.cantrips ?? [])],
      level1: [...(c?.spells?.level1 ?? [])],
    });
  }
  return result;
}

/** The pick source id of a feat taken in a slot (or as a class feature), for the excluding list. */
export const featPickSource = (selection: { featId: string; level: number }): string => `feat:${selection.level}:${selection.featId}`;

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
      classSkills: skip.has('class-skills')
        ? []
        : (character.classes ?? []).filter((c) => !skip.has(`class-skills:${c.id}`)).flatMap((c) => c.skillChoices ?? []),
      originSkills,
    },
    skip.has('species-skill') ? 'species' : 'none',
  );
  const add = (skill: string, source: string) => {
    const id = skill as SkillId;
    out[id] = out[id] === undefined ? source : `${out[id]} and ${source}`;
  };
  // Skills later feats and class feature choices grant (Skill Expert, Primal Knowledge, Student of War, ...).
  for (const f of feats.others) for (const skill of skip.has(f.key ?? '') ? [] : f.skills) add(skill, `your ${featName(f.featId)} feat`);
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
  for (const f of feats.others) for (const t of skip.has(f.key ?? '') ? [] : f.tools) add(t, `your ${featName(f.featId)} feat`);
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
    const rule = featSpellRule(f.featId);
    if (!rule) continue;
    if (!skip.has(f.key ?? '')) for (const id of [...f.cantrips, ...f.level1]) add(id, `your ${featName(f.featId)} feat`);
    // The spells the feat always grants (Misty Step, Invisibility, Mage Hand, Detect Thoughts) are held even while its own picks are edited.
    for (const id of rule.fixedSpells) add(id, `your ${featName(f.featId)} feat`);
  }
  for (const { entry, data } of resolveClasses(character)) {
    if (!skip.has(`class-spells:${entry.id}`)) {
      const bucket = character.spellcasting?.byClass?.[entry.id];
      for (const id of [...(bucket?.cantrips ?? []), ...(bucket?.spellbook ?? []), ...(bucket?.prepared ?? [])]) add(id, `your ${data.name} spells`);
      // Magical Discoveries picks are reported under their own source, so they can be excluded when that list is edited.
      const discoveries = entry.id === 'bard' ? discoveriesSpellIds(character) : [];
      for (const id of classAlwaysPreparedSpells(entry, character)) if (!discoveries.includes(id)) add(id, `your ${data.name} features`);
    }
    if (!skip.has(`fighting-style-alt:${entry.id}`)) {
      for (const id of alternativeCantripsForClass(character, entry.id)) add(id, `your ${data.name} fighting style cantrips`);
    }
  }
  if (!skip.has(DISCOVERIES_PICK_SOURCE)) for (const id of discoveriesSpellIds(character)) add(id, 'your Magical Discoveries spells');
  if (!skip.has(SAVANT_PICK_SOURCE)) for (const id of savantSpellIds(character)) add(id, 'your Savant spells');
  if (!skip.has('pact-tome')) {
    const tome = character.spellcasting?.pactTome;
    for (const id of [...(tome?.cantrips ?? []), ...(tome?.rituals ?? [])]) add(id, 'your Pact of the Tome picks');
  }
  // PHB 2024 "Warlock: Mystic Arcanum": one Warlock spell per arcanum level, cast without a slot.
  for (const [level, id] of Object.entries(character.spellcasting?.mysticArcana ?? {})) {
    if (!skip.has(`mystic-arcanum:${level}`)) add(id, `your level ${level} Mystic Arcanum`);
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

// ─── Feats and Expertise ─────────────────────────────────────────────────────

/**
 * Where a feat the character already has comes from, in words, or undefined when it is not taken.
 * Used by the feat picker to name the source on a non-repeatable feat (PHB 2024 "Parts of a Feat").
 */
export function featTakenFrom(character: Character, featId: string): string | undefined {
  const bg = getBackground(character.backgroundSelection?.id);
  const held = characterFeats(character).find((f) => f.featId === featId);
  if (!held) return undefined;
  if (held.choices?.notes === HUMAN_VERSATILE_NOTE) return 'your Human Versatile feat';
  if (held.level === 0 && held.grantedBy === undefined && bg?.originFeatId === featId) return `your ${bg.name} background`;
  if (held.grantedBy !== undefined) return 'your Fighting Style';
  return `your level ${held.level} feat`;
}

/**
 * Skills the character already has Expertise in, with the source in words: an Expertise feat or the class
 * feature (the stored flag). Expertise cannot be taken twice in the same skill (PHB 2024 glossary "Expertise").
 */
export function expertiseAlreadyGranted(character: Character): Partial<Record<SkillId, string>> {
  const out: Partial<Record<SkillId, string>> = {};
  const fromFeats: Partial<Record<SkillId, string>> = {};
  for (const selection of characterFeats(character)) {
    if (selection.level === 0) continue;
    for (const id of selection.choices?.expertise ?? []) fromFeats[id as SkillId] ??= `your ${featName(selection.featId)} feat`;
  }
  for (const skill of SKILLS) {
    if (!effectiveSkillTraining(character, skill.id).expertise) continue;
    out[skill.id] = fromFeats[skill.id] ?? 'your class Expertise';
  }
  return out;
}

/** A pick in a feat selection that another source already grants. */
export interface FeatPickConflict {
  kind: 'skill' | 'tool' | 'expertise' | 'spell' | 'mastery' | 'damage-type' | 'resistance';
  item: string;
  /** What already grants it, in words. */
  source: string;
}

/**
 * Picks in a feat selection that the character already has, so a pure apply function or an import can refuse
 * them. The selection is not yet part of `character`. A pick repeated inside the selection counts too.
 */
export function featSelectionConflicts(character: Character, selection: FeatSelection): FeatPickConflict[] {
  const out: FeatPickConflict[] = [];
  const choices = selection.choices;
  if (!choices) return out;
  const skills = proficienciesAlreadyGranted(character, 'skill');
  const tools = proficienciesAlreadyGranted(character, 'tool');
  const spells = proficienciesAlreadyGranted(character, 'spell');
  const expertise = expertiseAlreadyGranted(character);
  const seen = new Set<string>();
  const check = (kind: FeatPickConflict['kind'], item: string, held: string | undefined) => {
    const key = `${kind}:${kind === 'tool' ? proficiencyKey(item) : item}`;
    if (held !== undefined) out.push({ kind, item, source: held });
    else if (seen.has(key)) out.push({ kind, item, source: `your ${featName(selection.featId)} feat` });
    seen.add(key);
  };
  for (const id of choices.skills ?? []) check('skill', id, skills[id as SkillId]);
  for (const name of choices.tools ?? []) check('tool', name, grantedReason(tools, name));
  for (const id of choices.expertise ?? []) check('expertise', id, expertise[id as SkillId]);
  if (featSpellRule(selection.featId)) {
    for (const id of [...(choices.spells?.cantrips ?? []), ...(choices.spells?.level1 ?? [])]) check('spell', id, spells[id]);
  }
  // Boon of Energy Resistance (PHB 2024 L9156): a type another source already resists is not offered twice.
  if (selection.featId === 'boon-of-energy-resistance') {
    const held = resistanceHeldElsewhere(character, 'boon');
    for (const t of choices.resistanceTypes ?? []) check('resistance', t, held[t]);
  }
  // Elemental Adept (PHB 2024 L8688): a different damage type for each copy of the feat.
  if (selection.featId === 'elemental-adept' && choices.damageType !== undefined) {
    const other = characterFeats(character).find((f) => f.featId === 'elemental-adept' && f.level !== selection.level && f.choices?.damageType === choices.damageType);
    check('damage-type', choices.damageType, other ? `your Elemental Adept feat (level ${other.level})` : undefined);
  }
  // Weapon Master (PHB 2024 L9056-9062): the weapon kind may not already be unlocked by the class Weapon Mastery list.
  if (selection.featId === 'weapon-master' && choices.weaponMastery !== undefined) {
    const id = choices.weaponMastery;
    check('mastery', id, (character.weaponMasteries ?? []).includes(id) ? 'your class Weapon Mastery list' : undefined);
  }
  return out;
}

// ─── Flags for duplicates a saved character already has ──────────────────────

/** An existing duplicate on a character, shown as a notice. Nothing is removed: the player picks a replacement. */
export interface DuplicateFlag {
  kind: ProficiencyKind | 'feat' | 'mastery' | 'damage-type' | 'resistance';
  /** Display name of the doubled pick. */
  item: string;
  /** The notice, naming both sources. */
  text: string;
}

interface FlagGroup {
  /** The pick source id, as passed in `excluding`. */
  source: PickSource;
  label: string;
  items: readonly string[];
}

const title = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function flagsForGroups(
  character: Character,
  kind: ProficiencyKind,
  groups: readonly FlagGroup[],
  nameOf: (item: string) => string,
): DuplicateFlag[] {
  const out: DuplicateFlag[] = [];
  const flaggedLabels = new Map<string, Set<string>>();
  for (const group of groups) {
    const unique = [...new Set(group.items)];
    if (unique.length === 0) continue;
    const granted = proficienciesAlreadyGranted(character, kind as 'tool', [group.source]) as Record<string, string | undefined>;
    for (const item of unique) {
      const other = kind === 'tool' || kind === 'language' ? grantedReason(granted as Record<string, string>, item) : granted[item];
      if (other === undefined) continue;
      const itemKey = kind === 'tool' || kind === 'language' ? proficiencyKey(item) : item;
      // The other side of a pair that was already flagged from its own group is not reported again.
      const mirrored = [...(flaggedLabels.get(itemKey) ?? [])].some((label) => other.includes(label));
      if (mirrored) continue;
      (flaggedLabels.get(itemKey) ?? flaggedLabels.set(itemKey, new Set()).get(itemKey)!).add(group.label);
      const name = nameOf(item);
      out.push({ kind, item: name, text: `${name} is picked in ${group.label} but ${other} already grants it. Choose a different one.` });
    }
  }
  return out;
}

/**
 * Every pick that duplicates another source on a character that is already saved (an old save, an import, or a
 * change that came later, such as a species spell unlocking at level 3). Nothing is removed or rewritten: the
 * flags are shown so the player chooses a replacement ("Existing picks are never taken away from a saved
 * character"). Also flags a feat taken twice that is not Repeatable.
 */
export function characterDuplicateFlags(character: Character): DuplicateFlag[] {
  const out: DuplicateFlag[] = [];
  const feats = featPicksBySource(character);
  const classes = resolveClasses(character);
  const skillName = (id: string) => SKILLS.find((s) => s.id === id)?.name ?? id;
  const spellName = (id: string) => getSpell(id)?.name ?? id;
  const choiceGroups = (keys: readonly ClassChoiceKey[], toItems: (id: string) => string | undefined): FlagGroup[] =>
    keys.map((key) => ({
      source: `class-choice:${key}`,
      label: `your ${CLASS_CHOICE_GRANTS.find((g) => g.key === key)?.label ?? key} picks`,
      items: (character.classChoices?.[key] ?? []).map(toItems).filter((x): x is string => x !== undefined),
    }));
  const featGroups = (what: 'skills' | 'tools'): FlagGroup[] => [
    ...(feats.background ? [{ source: 'background-feat', label: `your ${featName(feats.background.featId)} feat picks (background)`, items: feats.background[what] }] : []),
    ...(feats.versatile ? [{ source: 'versatile-feat', label: `your ${featName(feats.versatile.featId)} feat picks (Versatile)`, items: feats.versatile[what] }] : []),
    ...feats.others.map((f) => ({ source: f.key ?? '', label: `your ${featName(f.featId)} feat`, items: f[what] })),
  ];

  const species: Record<string, string> = {};
  for (const [k, v] of Object.entries(character.species ?? {})) if (typeof v === 'string') species[k] = v;
  const speciesSkills = ['keenSensesSkill', 'skillfulSkill'].map((k) => species[k]).filter((x): x is string => typeof x === 'string');
  out.push(
    ...flagsForGroups(
      character,
      'skill',
      [
        ...classes.map(({ entry, data }) => ({ source: `class-skills:${entry.id}`, label: `your ${data.name} skill picks`, items: entry.skillChoices ?? [] })),
        { source: 'species-skill', label: 'your species skill pick', items: speciesSkills },
        ...featGroups('skills'),
        ...choiceGroups(['barbarian.primalKnowledge', 'fighter.studentOfWarSkill', 'bard.loreSkills', 'ranger.glamourSkill'], (id) => id),
      ],
      skillName,
    ),
  );

  const bgTool = character.backgroundSelection?.toolProficiency;
  out.push(
    ...flagsForGroups(
      character,
      'tool',
      [
        { source: 'background-tool', label: `your ${getBackground(character.backgroundSelection?.id)?.name ?? 'background'} tool`, items: bgTool ? [backgroundToolDisplayName(bgTool)] : [] },
        ...featGroups('tools').map((g) => (g.source === 'background-feat' && bgTool ? { ...g, items: g.items.filter((t) => t !== backgroundToolDisplayName(bgTool)) } : g)),
        ...choiceGroups(TOOL_CHOICE_KEYS, toolNameForOption),
      ],
      (name) => name,
    ),
  );

  const { chooseCount } = featureLanguageGrants(character);
  out.push(
    ...flagsForGroups(
      character,
      'language',
      [
        { source: 'creation-languages', label: 'your two chosen languages', items: character.languages?.chosen ?? [] },
        { source: 'feature-languages', label: 'your class feature language picks', items: (character.languages?.granted ?? []).slice(0, chooseCount) },
      ],
      title,
    ),
  );

  const spellGroups: FlagGroup[] = [];
  for (const { entry, data } of classes) {
    const bucket = character.spellcasting?.byClass?.[entry.id];
    spellGroups.push({ source: `class-spells:${entry.id}`, label: `your ${data.name} spells`, items: [...(bucket?.cantrips ?? []), ...(bucket?.spellbook ?? []), ...(bucket?.prepared ?? [])] });
    spellGroups.push({ source: `fighting-style-alt:${entry.id}`, label: `your ${data.name} fighting style cantrips`, items: alternativeCantripsForClass(character, entry.id) });
  }
  if (feats.background && magicInitiateList(feats.background.featId)) {
    spellGroups.push({ source: 'background-feat', label: `your ${featName(feats.background.featId)} feat picks (background)`, items: [...feats.background.cantrips, ...feats.background.level1] });
  }
  if (feats.versatile && magicInitiateList(feats.versatile.featId)) {
    spellGroups.push({ source: 'versatile-feat', label: `your ${featName(feats.versatile.featId)} feat picks (Versatile)`, items: [...feats.versatile.cantrips, ...feats.versatile.level1] });
  }
  for (const f of feats.others) {
    if (featSpellRule(f.featId)) spellGroups.push({ source: f.key ?? '', label: `your ${featName(f.featId)} feat`, items: [...f.cantrips, ...f.level1] });
  }
  spellGroups.push({ source: DISCOVERIES_PICK_SOURCE, label: 'your Magical Discoveries spells', items: discoveriesSpellIds(character) });
  spellGroups.push({ source: SAVANT_PICK_SOURCE, label: 'your Savant spells', items: savantSpellIds(character) });
  const tome = character.spellcasting?.pactTome;
  spellGroups.push({ source: 'pact-tome', label: 'your Pact of the Tome picks', items: [...(tome?.cantrips ?? []), ...(tome?.rituals ?? [])] });
  for (const [level, id] of Object.entries(character.spellcasting?.mysticArcana ?? {})) {
    spellGroups.push({ source: `mystic-arcanum:${level}`, label: `your level ${level} Mystic Arcanum`, items: id ? [id] : [] });
  }
  out.push(...flagsForGroups(character, 'spell', spellGroups, spellName));

  const counts = new Map<string, number>();
  for (const f of characterFeats(character)) counts.set(f.featId, (counts.get(f.featId) ?? 0) + 1);
  for (const [featId, n] of counts) {
    const feat = getFeat(featId);
    if (n < 2 || !feat || feat.repeatable === true) continue;
    out.push({ kind: 'feat', item: feat.name, text: `${feat.name} is taken ${n} times but it is not Repeatable. Replace the extra copy with a different feat.` });
  }
  // Weapon Master's weapon kind already unlocked by the class Weapon Mastery list (PHB 2024 L9056-9062).
  for (const f of characterFeats(character)) {
    const id = f.featId === 'weapon-master' ? f.choices?.weaponMastery : undefined;
    if (id === undefined || !(character.weaponMasteries ?? []).includes(id)) continue;
    const name = getWeapon(id)?.name ?? id;
    out.push({ kind: 'mastery', item: name, text: `${name} is picked in your Weapon Master feat but your class Weapon Mastery list already unlocks it. Choose a different weapon.` });
  }
  // Chosen Resistances (Boon of Energy Resistance, Fiendish Resilience) another source already gives.
  for (const d of resistanceDuplicateTexts(character)) out.push({ kind: 'resistance', item: d.item, text: d.text });
  // Elemental Adept copies that hold the same damage type (PHB 2024 L8688).
  const adepts = characterFeats(character).filter((f) => f.featId === 'elemental-adept' && typeof f.choices?.damageType === 'string');
  const seenTypes = new Set<string>();
  for (const f of adepts) {
    const type = f.choices!.damageType!;
    if (seenTypes.has(type)) out.push({ kind: 'damage-type', item: type, text: `Two Elemental Adept feats both choose ${type}. Each copy needs a different damage type, so change one.` });
    seenTypes.add(type);
  }
  return out;
}

// ─── Exhausted pick lists: replacement proficiencies (house rule) ────────────

/**
 * House rule "Replacement proficiency when a list is exhausted" (houseRules.replacementProficiency, ON unless
 * `false`). The PHB 2024 is silent on gaining a proficiency twice (it says only that the Proficiency Bonus is
 * never added twice, chapter 1 "Proficiency"); the 2014 PHB let you choose a different proficiency of the same
 * kind instead. Used by every picker through `pickOptions`.
 */
export const replacementRuleOn = (character: Pick<Character, 'houseRules'>): boolean => character.houseRules?.replacementProficiency !== false;

export interface PickOptionsResult {
  /** The picker's own list entries the character does not already have (own picks of this source count as free). */
  options: string[];
  /** Entries of the full list of this kind, outside the own list, that are free. Empty unless the own list is exhausted. */
  replacementOptions: string[];
  /** How many picks this source can actually fill: never above `needed`, never above what can be picked. */
  effectiveNeed: number;
  /** How many of the picks may be replacements (needed minus the free own entries, capped by the replacements free). */
  replacementsAllowed: number;
  /** Explains a replacement or a lowered requirement, shown beside the picker. Undefined when the own list suffices. */
  note?: string;
  /** What the character already has, from `proficienciesAlreadyGranted` (own source excluded). */
  granted: Record<string, string | undefined>;
}

/**
 * The shared answer for a picker with a required count and a limited list. `ownList` is the list the book gives
 * the pick, `needed` the required count, `excluding` the sources the picker edits itself. `fullList` is the full
 * list of the kind for replacements (default: every skill, or every language; tools and spells have none unless
 * the caller passes one, so a spell pick never opens to another class list).
 *
 * - The own list suffices: no replacements, `effectiveNeed = needed`.
 * - The own list is short and the rule is on: `replacementOptions` lists the free entries of `fullList`, and
 *   `effectiveNeed = min(needed, free own + free replacements)`.
 * - The rule is off, or `fullList` is empty or exhausted: `effectiveNeed` is lowered to what can be picked and a
 *   `note` says so. The owed count never exceeds what can be picked.
 */
export function pickOptions(
  character: Character,
  kind: ProficiencyKind,
  ownList: readonly string[],
  needed: number,
  excluding: readonly PickSource[] = [],
  fullList?: readonly string[],
): PickOptionsResult {
  const granted = proficienciesAlreadyGranted(character, kind as 'tool', excluding) as Record<string, string | undefined>;
  const byName = kind === 'tool' || kind === 'language';
  const keyOf = (item: string): string => (byName ? proficiencyKey(item) : item);
  const isHeld = (item: string): boolean => (byName ? grantedReason(granted as Record<string, string>, item) : granted[item]) !== undefined;
  const options = [...new Set(ownList)].filter((x) => !isHeld(x));
  const ownKeys = new Set(ownList.map(keyOf));
  const base: PickOptionsResult = { options, replacementOptions: [], effectiveNeed: needed, replacementsAllowed: 0, granted };
  if (needed <= options.length) return base;
  const universe = fullList ?? (kind === 'skill' ? SKILLS.map((s) => s.id as string) : kind === 'language' ? LANGUAGES : []);
  const ruleOn = replacementRuleOn(character);
  const replacementOptions = ruleOn ? [...new Set(universe)].filter((x) => !ownKeys.has(keyOf(x)) && !isHeld(x)) : [];
  const effectiveNeed = Math.min(needed, options.length + replacementOptions.length);
  const replacementsAllowed = Math.max(0, effectiveNeed - options.length);
  const noun = kind;
  const note =
    effectiveNeed < needed
      ? `Only ${effectiveNeed} of ${needed} ${noun} picks can be made because no unused ${noun} is left${ruleOn ? '' : ' (the optional rule "Pick any skill when your list runs out" is off)'}, so the requirement is lowered.`
      : `Your list has ${options.length} unused ${noun}${options.length === 1 ? '' : 's'} left, so ${replacementsAllowed} pick${replacementsAllowed === 1 ? ' can' : 's can'} be any ${noun} you do not have yet (an optional rule you can turn off in Settings; the 2014 PHB allowed this, the 2024 PHB is silent).`;
  return { options, replacementOptions, effectiveNeed, replacementsAllowed, note, granted };
}

/** "Any skill instead: Arcana". The visible and accessible name of a pick made outside the exhausted own list. */
export const replacementLabel = (name: string, kind: ProficiencyKind | 'cantrip'): string =>
  `Any ${kind} instead: ${name}`;

/** The tooltip for such a pick: why it is offered. "Your Ranger list has no unused skill left." */
export const replacementReason = (listName: string, kind: ProficiencyKind | 'cantrip'): string =>
  `Your ${listName} list has no unused ${kind} left.`;

/**
 * How many of `picked` count toward a pick of `needed`: every own-list pick, plus replacement picks up to what the
 * own list is short by. Pure apply functions use it so a replacement is accepted only when the own list is exhausted
 * (a free own-list entry means the pick should be that entry), and duplicates are never counted twice.
 */
export function validPickCount(
  character: Character,
  kind: ProficiencyKind,
  picked: readonly string[],
  ownList: readonly string[],
  needed: number,
  excluding: readonly PickSource[] = [],
  fullList?: readonly string[],
): number {
  const r = pickOptions(character, kind, ownList, needed, excluding, fullList);
  const byName = kind === 'tool' || kind === 'language';
  const keyOf = (item: string): string => (byName ? proficiencyKey(item) : item);
  const own = new Set(r.options.map(keyOf));
  const repl = new Set(r.replacementOptions.map(keyOf));
  const seen = new Set<string>();
  let ownCount = 0;
  let replCount = 0;
  for (const item of picked) {
    const k = keyOf(item);
    if (seen.has(k)) continue;
    seen.add(k);
    if (own.has(k)) ownCount += 1;
    else if (repl.has(k)) replCount += 1;
  }
  return Math.min(needed, ownCount + Math.min(replCount, r.replacementsAllowed));
}

/**
 * Whether `item` may be added to `current` picks (of one source) and as what: 'own' for an entry of the own list,
 * 'replacement' for an entry outside it, undefined when refused. A replacement is accepted only when every free
 * own-list entry is already picked and the replacements allowed are not all used; a duplicate is always refused.
 */
export function acceptPick(
  character: Character,
  kind: ProficiencyKind,
  current: readonly string[],
  item: string,
  ownList: readonly string[],
  needed: number,
  excluding: readonly PickSource[] = [],
  fullList?: readonly string[],
): 'own' | 'replacement' | undefined {
  const r = pickOptions(character, kind, ownList, needed, excluding, fullList);
  const byName = kind === 'tool' || kind === 'language';
  const keyOf = (x: string): string => (byName ? proficiencyKey(x) : x);
  const have = new Set(current.map(keyOf));
  const k = keyOf(item);
  if (have.has(k)) return undefined;
  const own = new Set(r.options.map(keyOf));
  if (own.has(k)) return 'own';
  const repl = new Set(r.replacementOptions.map(keyOf));
  if (!repl.has(k)) return undefined;
  const ownPicked = [...have].filter((x) => own.has(x)).length;
  const replPicked = [...have].filter((x) => repl.has(x)).length;
  return ownPicked >= own.size && replPicked < r.replacementsAllowed ? 'replacement' : undefined;
}
