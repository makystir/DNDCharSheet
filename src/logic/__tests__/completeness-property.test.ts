import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character, ClassChoiceKey, ClassEntry, SkillId } from '../../types/character';
import { getClass } from '../../data/classes';
import type { ClassId } from '../../data/classes';
import { SPELL_CATALOG } from '../../data/spells';
import type { SpellId } from '../../data/spells';
import { WEAPON_LIST } from '../../data/weapons';
import { INVOCATION_CATALOG } from '../../data/invocations';
import { characterCompleteness } from '../completeness';
import type { CompletenessItem } from '../completeness';
import { pendingChoiceCount } from '../pending-choices';
import { choiceOptionIds, setClassChoice, invocationEligibility, parseInvocationEntry } from '../class-choices';
import { fightingStyleOptions } from '../feats';
import { expertiseStatus, setSkillExpertise } from '../expertise';
import { featureLanguageOptions } from '../language-picks';
import { masteryEligibleForCharacter } from '../weapon-mastery';
import { PACT_TOME_CANTRIPS, PACT_TOME_RITUALS, pactTomeCantripPool, pactTomePicks, pactTomeRitualPool, warlockHeldSpells } from '../pact-tome';
import { allClasses } from '../classes';
import { savantSpellIds } from '../savant-core';
import { discoveriesSpellIds } from '../lore-core';
import { applyDiscoveriesSpell, discoveriesOptions } from '../magical-discoveries';
import { applySavantSpell, savantOptions } from '../savant-spells';
import { classAlwaysPreparedSpells, classCantripListClassIds, classMaxPreparedLevel, classSpellListClassIds } from '../spellcasting';
import { generateRandomCharacter } from '../personal-details-generation';
import { createSeededRng } from '../random';
import { CLASS_KEYS, expectedOwed, isCoveredId } from './completeness-expected';
import type { ClassKey } from './completeness-expected';

/**
 * Property tests for the completeness model, over all 12 classes at levels 1-20:
 * (a) a character with every owed pick filled owes nothing required;
 * (b) a character with nothing chosen owes exactly the independently written table
 *     (completeness-expected.ts);
 * (c) the Level Up badge equals the number of countsInBadge items.
 */

const LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);

// ── (b) nothing chosen ───────────────────────────────────────────────────────

const bare = (classId: ClassKey, level: number): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
});

const covered = (items: CompletenessItem[]): Record<string, number> =>
  Object.fromEntries(items.filter((i) => isCoveredId(i.id)).map((i) => [i.id, i.need ?? -1]));

describe('(b) with nothing chosen, the owed counts equal the independent table', () => {
  for (const classId of CLASS_KEYS) {
    it(`${classId}, levels 1-20`, () => {
      for (const level of LEVELS) {
        const items = characterCompleteness(bare(classId, level));
        expect(covered(items), `${classId} ${level}`).toEqual(expectedOwed(classId, level));
        // Every covered item is required (the book says it must be chosen).
        for (const item of items.filter((i) => isCoveredId(i.id))) expect(item.severity, item.id).toBe('required');
      }
    });
  }
});

// ── (c) badge equals the model ───────────────────────────────────────────────

describe('(c) pendingChoiceCount equals the countsInBadge items', () => {
  for (const classId of CLASS_KEYS) {
    it(`${classId}, levels 1-20`, () => {
      for (const level of LEVELS) {
        const c = bare(classId, level);
        const items = characterCompleteness(c);
        expect(pendingChoiceCount(c), `${classId} ${level}`).toBe(items.filter((i) => i.countsInBadge).length);
        expect(items.every((i) => i.countsInBadge === (i.severity !== 'info')), `${classId} ${level}`).toBe(true);
      }
    });
  }
});

// ── (a) everything filled ────────────────────────────────────────────────────

const spellId = (s: { id: string }): SpellId => s.id as SpellId;

/** Spells of a level range on the given class lists, wizard-list Action spells and level 3 spells first. */
function pool(lists: Set<string>, min: number, max: number): SpellId[] {
  const onList = SPELL_CATALOG.filter((s) => s.level >= min && s.level <= max && s.classes.some((c) => lists.has(c)));
  // Put one Action spell of level 1 and of level 2 and two level 3 spells first, so a Wizard book can satisfy
  // Spell Mastery (level 1 and 2, casting time Action) and Signature Spells (two level 3) (PHB 2024 Wizard, L7479-7491).
  type Row = (typeof onList)[number];
  const action = (level: number) => onList.find((s) => s.level === level && s.castingTime === 'Action');
  const head = [action(1), action(2), ...onList.filter((s) => s.level === 3).slice(0, 2)].filter((s): s is Row => s !== undefined);
  return [...head, ...onList.filter((s) => !head.includes(s))].map(spellId);
}

function withBucket(c: Character, classId: string, patch: Record<string, unknown>): Character {
  const byClass = c.spellcasting?.byClass ?? {};
  return {
    ...c,
    spellcasting: { ...c.spellcasting, byClass: { ...byClass, [classId]: { ...(byClass[classId as ClassId] ?? {}), ...patch } } },
  };
}

/** Fill one owed item the way a player would, using the same primitives the pages use. */
function fill(c: Character, item: CompletenessItem): Character {
  const entry = allClasses(c)[0] as ClassEntry;
  const missing = (item.need ?? 1) - (item.have ?? 0);
  const [kind, second] = item.id.split(':');

  if (kind === 'class-skills') {
    const data = getClass(entry.id)!;
    const list: readonly SkillId[] = Array.isArray(data.skillChoices.from) ? data.skillChoices.from : ([] as SkillId[]);
    const have = new Set(entry.skillChoices ?? []);
    const add = list.filter((s) => !have.has(s)).slice(0, missing);
    return { ...c, classes: [{ ...entry, skillChoices: [...have, ...add] }] };
  }
  if (kind === 'fighting-style') {
    const style = fightingStyleOptions(c)[0];
    return {
      ...c,
      advancement: { ...c.advancement, feats: [...(c.advancement?.feats ?? []), { featId: style.id, level: 0, grantedBy: second === 'subclass' ? `${entry.id}:subclass` : item.id.slice('fighting-style:'.length) }] },
    };
  }
  if (kind === 'mastery') {
    const chosen = new Set(c.weaponMasteries ?? []);
    const add = WEAPON_LIST.filter((w) => !chosen.has(w.id) && masteryEligibleForCharacter(c, w)).slice(0, missing).map((w) => w.id);
    return { ...c, weaponMasteries: [...chosen, ...add] };
  }
  if (kind === 'choice') {
    const key = item.id.slice('choice:'.length) as ClassChoiceKey;
    const held = [...(c.classChoices?.[key] ?? [])];
    if (key === 'wizard.spellMastery' || key === 'wizard.signatureSpells') {
      const book = (c.spellcasting?.byClass?.wizard?.spellbook ?? []) as string[];
      const info = (id: string) => SPELL_CATALOG.find((s) => s.id === id);
      const take: string[] = [];
      for (const lv of key === 'wizard.signatureSpells' ? [3, 3] : [1, 2]) {
        const id = book.find(
          (b) => !held.includes(b) && !take.includes(b) && info(b)?.level === lv && (key === 'wizard.signatureSpells' || info(b)?.castingTime === 'Action'),
        );
        if (id) take.push(id);
      }
      return setClassChoice(c, key, [...held, ...take]);
    }
    const options = [...(choiceOptionIds(key) ?? [])];
    if (key === 'warlock.invocations') {
      // Pact of the Tome first, so the Book of Shadows picks are exercised too.
      options.sort((a, b) => (a === 'pact-of-the-tome' ? -1 : b === 'pact-of-the-tome' ? 1 : 0));
    }
    let working = c;
    let picks = held;
    for (const id of options) {
      if (picks.length - held.length >= missing) break;
      if (picks.includes(id)) continue;
      if (key === 'warlock.invocations') {
        if (INVOCATION_CATALOG[id]?.repeatable) continue;
        if (!invocationEligibility(working, id, picks.map((e) => parseInvocationEntry(e).id)).ok) continue;
      }
      picks = [...picks, id];
      working = setClassChoice(working, key, picks);
    }
    return working;
  }
  if (kind === 'expertise') {
    let working = c;
    for (let i = 0; i < missing; i += 1) {
      const status = expertiseStatus(working);
      const pickable = status.eligible.filter((s) => !status.restrictedTo || status.restrictedTo.includes(s));
      if (pickable.length === 0) break;
      working = setSkillExpertise(working, pickable[0], true);
    }
    return working;
  }
  if (kind === 'feature-languages') {
    const granted = [...(c.languages?.granted ?? [])];
    for (const lang of featureLanguageOptions(c)) {
      if (granted.length - (c.languages?.granted ?? []).length >= missing) break;
      if (!granted.includes(lang)) granted.push(lang);
    }
    return { ...c, languages: { chosen: c.languages?.chosen ?? [], granted } };
  }
  if (kind === 'pact-of-the-tome') {
    const picks = pactTomePicks(c);
    const held = warlockHeldSpells(c.spellcasting);
    const cantrips = [...picks.cantrips];
    for (const s of pactTomeCantripPool()) if (cantrips.length < PACT_TOME_CANTRIPS && !held.has(spellId(s)) && !cantrips.includes(spellId(s))) cantrips.push(spellId(s));
    const rituals = [...picks.rituals];
    for (const s of pactTomeRitualPool()) if (rituals.length < PACT_TOME_RITUALS && !held.has(spellId(s)) && !rituals.includes(spellId(s))) rituals.push(spellId(s));
    return { ...c, spellcasting: { ...c.spellcasting, pactTome: { cantrips, rituals } } };
  }
  if (kind === 'mystic-arcanum') {
    const level = Number(second);
    const id = pool(new Set(['warlock']), level, level)[0];
    return { ...c, spellcasting: { ...c.spellcasting, mysticArcana: { ...c.spellcasting?.mysticArcana, [level]: id } } };
  }
  if (kind === 'savant-spells') {
    let working = c;
    for (let i = 0; i < missing; i += 1) {
      const option = savantOptions(working, savantSpellIds(working).length).find((o) => o.blockedBy === undefined);
      if (!option) break;
      working = applySavantSpell(working, savantSpellIds(working).length, option.spell.id);
    }
    return working;
  }
  if (kind === 'magical-discoveries') {
    let working = c;
    for (let slot = discoveriesSpellIds(c).length; slot < 2; slot += 1) {
      const option = discoveriesOptions(working, slot).find((o) => o.blockedBy === undefined && o.spell.level > 0);
      if (!option) break;
      working = applyDiscoveriesSpell(working, slot, option.spell.id);
    }
    return working;
  }
  if (kind === 'slot') {
    return { ...c, advancement: { ...c.advancement, feats: [...(c.advancement?.feats ?? []), { featId: 'ability-score-improvement', level: Number(item.id.split(':')[2]) }] } };
  }
  if (kind === 'spells') {
    const classId = item.id.split(':')[2];
    const e = allClasses(c).find((x) => x.id === classId) as ClassEntry;
    const stored = c.spellcasting?.byClass?.[classId as ClassId] ?? {};
    const lists = new Set(classSpellListClassIds(e));
    const top = classMaxPreparedLevel(e);
    if (second === 'cantrips') {
      const have = new Set(stored.cantrips ?? []);
      const add = pool(new Set(classCantripListClassIds(e)), 0, 0).filter((s) => !have.has(s)).slice(0, missing);
      return withBucket(c, classId, { cantrips: [...have, ...add] });
    }
    if (second === 'spellbook') {
      const have = new Set(stored.spellbook ?? []);
      const add = pool(lists, 1, top).filter((s) => !have.has(s)).slice(0, missing);
      return withBucket(c, classId, { spellbook: [...have, ...add] });
    }
    const always = new Set(classAlwaysPreparedSpells(e, c));
    const have = new Set(stored.prepared ?? []);
    const source = classId === 'wizard' ? (stored.spellbook ?? []) : pool(lists, 1, top);
    const add = source.filter((s) => !have.has(s) && !always.has(s)).slice(0, missing);
    return withBucket(c, classId, { prepared: [...have, ...add] });
  }
  return c;
}

/** A level L character of the class with the first subclass recorded and every required item filled. */
function completed(classId: ClassKey, level: number): Character {
  const base = generateRandomCharacter(createSeededRng(11), { classId: classId as ClassId, speciesId: 'dwarf' as never });
  const data = getClass(classId)!;
  const entry: ClassEntry = {
    ...(base.classes?.[0] as ClassEntry),
    level,
    ...(level >= data.subclassLevel ? { subclassId: data.subclasses[0].id as ClassEntry['subclassId'] } : {}),
  };
  let c: Character = { ...base, level, classes: [entry] };
  for (let pass = 0; pass < 12; pass += 1) {
    const open = characterCompleteness(c).filter((i) => i.severity === 'required');
    if (open.length === 0) return c;
    const before = JSON.stringify(open.map((i) => [i.id, i.have]));
    for (const item of open) c = fill(c, item);
    const after = JSON.stringify(characterCompleteness(c).filter((i) => i.severity === 'required').map((i) => [i.id, i.have]));
    if (after === before) break;
  }
  return c;
}

describe('(a) a character with every owed pick filled owes nothing required', () => {
  for (const classId of CLASS_KEYS) {
    it(`${classId}, levels 1-20`, () => {
      for (const level of LEVELS) {
        // The bare character really owes something, so the filler has work to do.
        expect(characterCompleteness(bare(classId, level)).some((i) => i.severity === 'required'), `${classId} ${level} bare`).toBe(true);
        const c = completed(classId, level);
        const owed = characterCompleteness(c).filter((i) => i.severity === 'required');
        expect(owed.map((i) => `${i.id} ${i.have}/${i.need}`), `${classId} ${level}`).toEqual([]);
        // Nothing the filler stored may be illegal either.
        expect(characterCompleteness(c).some((i) => i.id === 'illegal-spells'), `${classId} ${level} illegal`).toBe(false);
      }
    });
  }
});
