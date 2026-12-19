import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { ClassId } from '../../data/classes';
import { characterCompleteness } from '../completeness';
import { CLASS_KEYS } from './completeness-expected';

import { anchorProblem } from './completeness-anchor-targets';
import { danglingStateNotes } from '../dangling-state';
/**
 * Every fix anchor the completeness model emits must exist as an element id
 * `fix-<anchor>` on its page (the mapping lives in completeness-anchor-targets.ts).
 * Anchors with no row there (level-up, hp) are not emitted: they navigate to the page only.
 */
const bare = (classId: string, level: number): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
});

describe('completeness fix anchors', () => {
  it('every emitted anchor has a target component carrying its id', () => {
    const anchors = new Set<string>();
    for (const classId of CLASS_KEYS) {
      for (const level of [1, 3, 5, 11, 20]) {
        for (const item of characterCompleteness(bare(classId, level))) {
          if (item.fix.anchor) anchors.add(item.fix.anchor);
        }
      }
    }
    const withRanger = {
      ...bare('ranger', 3),
      species: { id: 'human' },
      backgroundSelection: { id: 'artisan', abilities: [], equipmentChoice: 'B' },
    } as unknown as Character;
    for (const item of characterCompleteness(withRanger)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const arcanum = { ...bare('warlock', 11), spellcasting: { mysticArcana: {} } } as unknown as Character;
    for (const item of characterCompleteness(arcanum)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const tome = { ...bare('warlock', 5), classChoices: { 'warlock.invocations': ['pact-of-the-tome'] } } as unknown as Character;
    for (const item of characterCompleteness(tome)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const featSpells = {
      ...bare('fighter', 4),
      advancement: { feats: [{ featId: 'fey-touched', level: 4, abilityIncreases: { cha: 1 } }] },
    } as unknown as Character;
    for (const item of characterCompleteness(featSpells)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const weaponMaster = { ...bare('wizard', 4), advancement: { feats: [{ featId: 'weapon-master', level: 4 }] } } as unknown as Character;
    for (const item of characterCompleteness(weaponMaster)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('pact-of-the-tome');
    expect(anchors).toContain('feat-spell-picks');
    expect(anchors).toContain('weapon-master-kind');
    const adept = { ...bare('wizard', 4), advancement: { feats: [{ featId: 'elemental-adept', level: 4, abilityIncreases: { int: 1 } }] } } as unknown as Character;
    for (const item of characterCompleteness(adept)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('elemental-adept-type');
    const boon = { ...bare('wizard', 19), advancement: { feats: [{ featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } }] } } as unknown as Character;
    for (const item of characterCompleteness(boon)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('chosen-resistances');
    const savant = { ...bare('wizard', 3), classes: [{ id: 'wizard', level: 3, subclassId: 'evoker' }] } as unknown as Character;
    for (const item of characterCompleteness(savant)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const lore = { ...bare('bard', 6), classes: [{ id: 'bard', level: 6, subclassId: 'lore' }] } as unknown as Character;
    for (const item of characterCompleteness(lore)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const feyWanderer = { ...bare('ranger', 3), classes: [{ id: 'ranger', level: 3, subclassId: 'feyWanderer' }] } as unknown as Character;
    for (const item of characterCompleteness(feyWanderer)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    // Dangling state notes (G-12): the Attunement card and the worn armor card.
    const dangling = {
      ...bare('fighter', 1),
      inventory: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, kind: 'equipment' as const, name: `Ring ${n}`, quantity: 1, attuned: true })),
    } as unknown as Character;
    for (const item of characterCompleteness(dangling)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('attunement');
    // The Blessed Warrior cantrip picker is its own target, not the whole Fighting Style section (G-12).
    const blessed = {
      ...bare('paladin', 2),
      fightingStyleAlternatives: { paladin: { kind: 'blessed-warrior', cantrips: [] } },
    } as unknown as Character;
    const cantripItem = characterCompleteness(blessed).find((i) => i.id === 'fighting-style-cantrips:paladin');
    expect(cantripItem?.fix.anchor).toBe('fighting-style-cantrips-paladin');
    anchors.add(cantripItem!.fix.anchor!);
    expect(anchors).toContain('class-flavor');
    expect(anchors).toContain('savant-spells');
    expect(anchors).toContain('magical-discoveries');
    expect(anchors.size).toBeGreaterThan(5);
    for (const anchor of anchors) {
      expect(anchorProblem(anchor), anchor).toBeUndefined();
    }
  });

  it('every anchor a dangling-state note can carry has a target (attunement, armor)', () => {
    const kinds: Array<'attunement' | 'armor'> = ['attunement', 'armor'];
    for (const kind of kinds) expect(anchorProblem(kind), kind).toBeUndefined();
    // The notes themselves only ever use those two anchors.
    const worn = {
      ...bare('fighter', 1),
      inventory: [{ id: 'a1', kind: 'armor' as const, name: 'Plate', catalogId: 'plate', quantity: 1 }],
      equipped: { armorItemId: 'a1' },
    } as unknown as Character;
    for (const note of danglingStateNotes(worn)) expect(kinds).toContain(note.anchor);
  });
});