/**
 * Lessons of the First Ones: the Origin feat each copy of the invocation grants.
 *
 * PHB 2024 "Lessons of the First Ones" (Docs/PlayersHandbook.md L6998-7002, Prerequisite: Level 2+ Warlock): "You have
 * received knowledge from an elder entity of the multiverse, allowing you to gain one Origin feat of your choice
 * (see chapter 5). Repeatable. You can gain this invocation more than once. Each time you do so, choose a different
 * Origin feat."
 *
 * Each copy is the class-choice entry "lessons-of-the-first-ones#<featId>". The feat itself is recorded as a real
 * FeatSelection (level 0, no slot) in the optional `Character.advancement.invocationFeats`, so its skills, tools,
 * spells and other picks are read like any other feat through `characterFeats`. A selection counts only while an
 * invocation entry names its feat, so removing the invocation removes the feat. "Different Origin feat" holds across
 * the copies; against every other source the normal rule applies (a feat is taken once unless it is Repeatable).
 *
 * Pure: no React, no storage.
 */
import type { Character, FeatSelection } from '../types/character';
import { allFeats, getFeat, type FeatData } from '../data/feats';
import { INVOCATION_CATALOG } from '../data/invocations';
import { formatInvocationEntry, invocationEligibility, parseInvocationEntry, setClassChoice } from './class-choices';
import { featSelectionConflicts } from './proficiency-granted';
import { invalidFeatSpellPicks } from './feat-spell-rules';
import { versatileSelection } from './origin-feats';
export const LESSONS_INVOCATION_ID = 'lessons-of-the-first-ones';
const KEY = 'warlock.invocations' as const;
/** The Origin feats a copy may grant. */
export const originFeatOptions = (): FeatData[] => allFeats().filter((f) => f.category === 'origin');
const entriesOf = (character: Character): string[] => [...(character.classChoices?.[KEY] ?? [])];
/** Held copies of the invocation. */
export const lessonsEntries = (character: Character): string[] =>
  entriesOf(character).filter((e) => parseInvocationEntry(e).id === LESSONS_INVOCATION_ID);
/** The Origin feat id a copy names, when it is a real Origin feat. */
export function lessonsFeatOf(entry: string): string | undefined {
  const { id, param } = parseInvocationEntry(entry);
  const feat = id === LESSONS_INVOCATION_ID && param !== undefined ? getFeat(param) : undefined;
  return feat?.category === 'origin' ? feat.id : undefined;
}
/** The recorded feats a held copy names (others are ignored, never deleted). */
export function activeInvocationFeats(character: Character): FeatSelection[] {
  const named = new Set(lessonsEntries(character).map(lessonsFeatOf).filter((f): f is string => f !== undefined));
  return (character.advancement?.invocationFeats ?? []).filter((f) => named.has(f.featId));
}
/** Held copies that owe an Origin feat: no feat named, a feat that is not an Origin feat, or none recorded. */
export function pendingLessons(character: Character): string[] {
  const recorded = new Set((character.advancement?.invocationFeats ?? []).map((f) => f.featId));
  return lessonsEntries(character).filter((e) => {
    const feat = lessonsFeatOf(e);
    return feat === undefined || !recorded.has(feat);
  });
}
export interface LessonsFeatOption {
  feat: FeatData;
  /** Why the feat cannot be picked (the source named), when it cannot. */
  blockedBy?: string;
}
/** Feats held through the stored list and Human Versatile (not through this invocation). */
const heldElsewhere = (character: Character): FeatSelection[] => {
  const versatile = versatileSelection(character.species);
  return [...(character.advancement?.feats ?? []), ...(versatile ? [versatile] : [])];
};
/** Origin feats for a copy, those already held or named by another copy marked with the source. `exceptEntry` is the copy being edited. */
export function lessonsFeatOptions(character: Character, exceptEntry?: string): LessonsFeatOption[] {
  const other = new Set(lessonsEntries(character).filter((e) => e !== exceptEntry).map(lessonsFeatOf).filter((f): f is string => f !== undefined));
  const held = heldElsewhere(character);
  return originFeatOptions().map((feat) => {
    let blockedBy: string | undefined;
    if (other.has(feat.id)) blockedBy = 'your other Lessons of the First Ones';
    else if (feat.repeatable !== true && held.some((f) => f.featId === feat.id)) blockedBy = `your ${feat.name} feat`;
    return { feat, ...(blockedBy !== undefined ? { blockedBy } : {}) };
  });
}
/** The reason a selection is illegal for a copy, or undefined. */
export function invalidLessonsPick(character: Character, selection: FeatSelection, exceptEntry?: string): string | undefined {
  const feat = getFeat(selection.featId);
  if (!feat || feat.category !== 'origin') return 'Choose an Origin feat.';
  const blocked = lessonsFeatOptions(character, exceptEntry).find((o) => o.feat.id === feat.id)?.blockedBy;
  if (blocked !== undefined) return `${feat.name} is already granted by ${blocked}.`;
  if (featSelectionConflicts(character, selection).length > 0) return 'A skill, tool or spell of that feat is already granted by another source.';
  return invalidFeatSpellPicks(character, selection);
}
/**
 * Name the Origin feat for a copy. With `replaceEntry` (a held copy of the invocation, bare or naming another feat)
 * that copy is completed; without it a new copy is added (its Warlock level 2+ prerequisite must be met). Returns the
 * character unchanged (same reference) when the feat is not an Origin feat, another copy or source already holds it
 * (unless Repeatable and held elsewhere), one of its picks duplicates a skill, tool or spell the character has, or
 * `replaceEntry` is not a held copy.
 */
export function applyLessonsFeat(character: Character, selection: FeatSelection, replaceEntry?: string): Character {
  const entries = entriesOf(character);
  if (replaceEntry !== undefined) {
    if (!entries.includes(replaceEntry) || parseInvocationEntry(replaceEntry).id !== LESSONS_INVOCATION_ID) return character;
  } else if (!invocationEligibility(character, LESSONS_INVOCATION_ID, entries.map((e) => parseInvocationEntry(e).id)).ok) {
    return character;
  }
  if (!(LESSONS_INVOCATION_ID in INVOCATION_CATALOG)) return character;
  const stored: FeatSelection = { ...selection, level: 0 };
  delete stored.grantedBy;
  if (invalidLessonsPick(character, stored, replaceEntry) !== undefined) return character;
  const next = formatInvocationEntry(LESSONS_INVOCATION_ID, stored.featId);
  const list = replaceEntry !== undefined ? entries.map((e) => (e === replaceEntry ? next : e)) : [...entries, next];
  const withEntry = setClassChoice(character, KEY, list);
  if (withEntry === character) return character;
  const kept = (character.advancement?.invocationFeats ?? []).filter((f) => f.featId !== stored.featId);
  return { ...withEntry, advancement: { ...withEntry.advancement, invocationFeats: [...kept, stored] } };
}