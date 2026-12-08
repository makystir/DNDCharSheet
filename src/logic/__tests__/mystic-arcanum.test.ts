import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { applyMysticArcanum, arcanumSpellOptions, setMysticArcanumExpended, warlockArcanumLevels } from '../mystic-arcanum';
import { mysticArcanumLevels, reconcileSpellcastingForLevel } from '../spellcasting';
import { characterCompleteness } from '../completeness';
import { characterDuplicateFlags, proficienciesAlreadyGranted } from '../proficiency-granted';
import { pendingSpellPicks } from '../spell-picks-pending';

// PHB 2024 "Warlock: Mystic Arcanum" (Docs/PlayersHandbook.md L6886-6894): a level 6 Warlock spell at Warlock 11, level
// 7 at 13, 8 at 15, 9 at 17; each cast once without a slot per Long Rest.
const warlock = (level: number, extra: Partial<Character> = {}): Character => ({
  ...createCharacter('Hex'),
  level,
  classes: [{ id: 'warlock', level }],
  ...extra,
});
const six = () => arcanumSpellOptions(6);
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('mystic-arcanum:'));

describe('applyMysticArcanum', () => {
  it('saves a Warlock spell of the matching level and clears the owed item', () => {
    const c = warlock(11);
    expect(owed(c).map((i) => i.id)).toEqual(['mystic-arcanum:6']);
    const next = applyMysticArcanum(c, 6, six()[0].id);
    expect(next.spellcasting?.mysticArcana).toEqual({ 6: six()[0].id });
    expect(owed(next)).toHaveLength(0);
    expect(pendingSpellPicks(next).filter((p) => p.kind === 'mystic-arcanum')).toHaveLength(0);
  });

  it('refuses an arcanum level the Warlock level does not grant, and a wrong-level or non-Warlock spell', () => {
    const c = warlock(11);
    expect(applyMysticArcanum(c, 7, arcanumSpellOptions(7)[0].id)).toBe(c);
    expect(applyMysticArcanum(c, 6, arcanumSpellOptions(7)[0].id)).toBe(c);
    expect(applyMysticArcanum(c, 6, 'fireball')).toBe(c);
    const low = warlock(10);
    expect(applyMysticArcanum(low, 6, six()[0].id)).toBe(low);
  });

  it('refuses a spell another source already grants, naming the source, but keeps the pick itself editable', () => {
    const held = six()[0].id;
    const c = warlock(11, { spellcasting: { byClass: { warlock: { prepared: [held] } } } as never });
    expect(proficienciesAlreadyGranted(c, 'spell')[held]).toMatch(/Warlock spells/);
    expect(applyMysticArcanum(c, 6, held)).toBe(c);
    const ok = applyMysticArcanum(c, 6, six()[1].id);
    expect(ok.spellcasting?.mysticArcana).toEqual({ 6: six()[1].id });
    // The arcanum spell is itself a held spell for every other picker, and not a duplicate of itself.
    expect(proficienciesAlreadyGranted(ok, 'spell')[six()[1].id]).toBe('your level 6 Mystic Arcanum');
    expect(proficienciesAlreadyGranted(ok, 'spell', ['mystic-arcanum:6'])[six()[1].id]).toBeUndefined();
  });

  it('replaces an earlier pick and resets its expended flag; clearing owes the pick again', () => {
    let c = applyMysticArcanum(warlock(11), 6, six()[0].id);
    c = setMysticArcanumExpended(c, 6, true);
    expect(c.spellcasting?.mysticArcanaExpended).toEqual({ 6: true });
    c = applyMysticArcanum(c, 6, six()[1].id);
    expect(c.spellcasting?.mysticArcanaExpended).toBeUndefined();
    c = applyMysticArcanum(c, 6, undefined);
    expect(c.spellcasting?.mysticArcana).toBeUndefined();
    expect(owed(c)).toHaveLength(1);
  });

  it('cannot expend an arcanum that was not chosen', () => {
    const c = warlock(11);
    expect(setMysticArcanumExpended(c, 6, true)).toBe(c);
  });
});

describe('Mystic Arcanum levels and completeness', () => {
  it('owes one pick per arcanum level at Warlock 11/13/15/17', () => {
    for (const [lvl, spellLevels] of [[11, [6]], [13, [6, 7]], [15, [6, 7, 8]], [17, [6, 7, 8, 9]]] as const) {
      expect(warlockArcanumLevels(warlock(lvl))).toEqual(spellLevels);
      expect(owed(warlock(lvl)).map((i) => i.id)).toEqual(spellLevels.map((s) => `mystic-arcanum:${s}`));
    }
    expect(owed(warlock(10))).toHaveLength(0);
  });

  it('uses the Warlock class level for a multiclass Warlock (Fighter 5 / Warlock 11)', () => {
    const c: Character = { ...createCharacter('Mix'), level: 16, classes: [{ id: 'fighter', level: 5 }, { id: 'warlock', level: 11 }] };
    expect(mysticArcanumLevels(c)).toEqual([6]);
    expect(warlockArcanumLevels(c)).toEqual([6]);
    expect(owed(c)).toHaveLength(1);
    const done = applyMysticArcanum(c, 6, six()[0].id);
    expect(owed(done)).toHaveLength(0);
    // A level-gain batch ('Bring me to level N') that raises Warlock leaves the new arcanum owed, not chosen.
    const up: Character = { ...done, level: 18, classes: [{ id: 'fighter', level: 5 }, { id: 'warlock', level: 13 }] };
    expect(owed(up).map((i) => i.id)).toEqual(['mystic-arcanum:7']);
    expect(reconcileSpellcastingForLevel(up)?.mysticArcana).toEqual({ 6: six()[0].id });
  });

  it('the owed item points at the card anchor', () => {
    expect(owed(warlock(11))[0].fix).toMatchObject({ subTab: 'summary', anchor: 'mystic-arcanum' });
  });
});

describe('backward compatibility', () => {
  it('a saved Warlock 11 with no arcanum fields loads unchanged and owes the pick', () => {
    const c = warlock(11);
    expect(c.spellcasting).toBeUndefined();
    expect(characterDuplicateFlags(c)).toEqual([]);
    expect(owed(c)).toHaveLength(1);
  });

  it('a saved arcanum that duplicates another source is flagged, not removed', () => {
    const held = six()[0].id;
    const c = warlock(11, { spellcasting: { mysticArcana: { 6: held }, byClass: { warlock: { prepared: [held] } } } as never });
    const flags = characterDuplicateFlags(c);
    expect(flags).toHaveLength(1);
    expect(flags[0].text).toMatch(/Mystic Arcanum/);
    expect(c.spellcasting?.mysticArcana).toEqual({ 6: held });
  });
});
