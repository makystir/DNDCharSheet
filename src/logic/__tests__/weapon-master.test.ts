import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { getWeapon } from '../../data/weapons';
import { applyFeat, storedFeats } from '../feats';
import { characterCompleteness } from '../completeness';
import { characterDuplicateFlags, featSelectionConflicts } from '../proficiency-granted';
import { chooseWeaponMastery, weaponMasteryStatus } from '../weapon-mastery';
import { sanitizeFeatChoices } from '../origin-feats';
import {
  applyWeaponMasterKind,
  invalidWeaponMasterPick,
  weaponMasterCanChange,
  weaponMasterKind,
  weaponMasterOptions,
} from '../weapon-master';

// PHB 2024 "Weapon Master" (Docs/PlayersHandbook.md L9056-9062): Level 4+, one Simple or Martial weapon kind with
// proficiency, changeable after a Long Rest.
const ts = 1;
function wizard(level: number, over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Pip'),
    level,
    classes: [{ id: 'wizard', level }],
    abilities: { str: 14, dex: 12, con: 14, int: 16, wis: 10, cha: 10 },
    species: { id: 'dwarf' } as never,
    ...over,
  };
}
function fighter(level: number, over: Partial<Character> = {}): Character {
  return { ...wizard(level, over), classes: [{ id: 'fighter', level }] };
}
const WM: FeatSelection = { featId: 'weapon-master', level: 4, abilityIncreases: { str: 1 } };
const withKind = (kind: string): FeatSelection => ({ ...WM, choices: { weaponMastery: kind } });
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('weapon-master:'));

describe('applyWeaponMasterKind', () => {
  it('records a valid kind on the feat, with the Long Rest it was chosen at', () => {
    const c = applyFeat(fighter(4, { lastLongRestAt: 500 }), WM, ts);
    const next = applyWeaponMasterKind(c, { level: 4 }, 'longsword');
    expect(next).not.toBe(c);
    expect(weaponMasterKind(next)).toBe('longsword');
    expect(storedFeats(next)[0].choices).toEqual({ weaponMastery: 'longsword', weaponMasteryRestAt: 500 });
  });

  it('refuses a kind the class Weapon Mastery list already unlocks, and names the source', () => {
    const c = applyFeat(fighter(4, { weaponMasteries: ['longsword'] }), WM, ts);
    expect(applyWeaponMasterKind(c, { level: 4 }, 'longsword')).toBe(c);
    const options = weaponMasterOptions(c);
    expect(options.find((o) => o.weapon.id === 'longsword')?.blockedBy).toBe('your class Weapon Mastery list');
    expect(options.find((o) => o.weapon.id === 'greatsword')?.blockedBy).toBeUndefined();
    expect(featSelectionConflicts(c, withKind('longsword'))).toEqual([
      { kind: 'mastery', item: 'longsword', source: 'your class Weapon Mastery list' },
    ]);
  });

  it('refuses the wrong slot level, a missing feat, an unknown weapon and a weapon without proficiency', () => {
    const c = applyFeat(fighter(8), WM, ts);
    expect(applyWeaponMasterKind(c, { level: 8 }, 'longsword')).toBe(c);
    expect(applyWeaponMasterKind(c, { level: 0 }, 'longsword')).toBe(c);
    const noFeat = fighter(8);
    expect(applyWeaponMasterKind(noFeat, { level: 4 }, 'longsword')).toBe(noFeat);
    expect(applyWeaponMasterKind(c, { level: 4 }, 'no-such-weapon')).toBe(c);
    // A Wizard is proficient with Simple weapons only, so a Martial weapon is refused.
    const w = applyFeat(wizard(4), WM, ts);
    expect(getWeapon('longsword')?.category).toBe('martial');
    expect(applyWeaponMasterKind(w, { level: 4 }, 'longsword')).toBe(w);
    expect(applyWeaponMasterKind(w, { level: 4 }, 'quarterstaff')).not.toBe(w);
  });

  it('changes the kind only after a Long Rest has finished since it was chosen', () => {
    let c = applyFeat(fighter(4, { lastLongRestAt: 100 }), WM, ts);
    c = applyWeaponMasterKind(c, { level: 4 }, 'longsword');
    expect(weaponMasterCanChange(c)).toBe(false);
    expect(applyWeaponMasterKind(c, { level: 4 }, 'greatsword')).toBe(c);
    c = { ...c, lastLongRestAt: 200 };
    expect(weaponMasterCanChange(c)).toBe(true);
    const changed = applyWeaponMasterKind(c, { level: 4 }, 'greatsword');
    expect(weaponMasterKind(changed)).toBe('greatsword');
    expect(weaponMasterCanChange(changed)).toBe(false);
  });

  it('applyFeat refuses a feat whose kind is a duplicate or ineligible and stamps the rest on a valid one', () => {
    const dup = fighter(4, { weaponMasteries: ['longsword'] });
    expect(applyFeat(dup, withKind('longsword'), ts)).toBe(dup);
    expect(invalidWeaponMasterPick(wizard(4), withKind('longsword'))).toMatch(/proficient/);
    const ok = applyFeat(fighter(4, { lastLongRestAt: 42 }), withKind('longsword'), ts);
    expect(storedFeats(ok)[0].choices).toEqual({ weaponMastery: 'longsword', weaponMasteryRestAt: 42 });
  });
});

describe('Weapon Master with the class Weapon Mastery', () => {
  it('unlocks the mastery of the chosen kind for a class with no Weapon Mastery, and not for the others', () => {
    const c = applyFeat(wizard(4), withKind('quarterstaff'), ts);
    expect(weaponMasteryStatus(c, 'quarterstaff')).toMatchObject({ usable: true, explanation: 'Unlocked by your Weapon Master feat.' });
    expect(weaponMasteryStatus(c, 'dagger').usable).toBe(false);
  });

  it('the class chooser refuses the kind the feat unlocks, and the class cap is unchanged', () => {
    const c = applyFeat(fighter(4), withKind('longsword'), ts);
    expect(chooseWeaponMastery(c, 'longsword')).toMatchObject({ ok: false, reason: 'already-chosen' });
    expect(chooseWeaponMastery(c, 'greatsword').ok).toBe(true);
  });
});

describe('completeness', () => {
  it('owes the weapon until chosen, with a one-tap anchor, and nothing once chosen', () => {
    const c = { ...fighter(4, { weaponMasteries: ['a', 'b', 'c', 'd'] }), advancement: { feats: [WM] } } as Character;
    const item = owed(c)[0];
    expect(item).toMatchObject({ id: 'weapon-master:4', area: 'class', severity: 'required', have: 0, need: 1, countsInBadge: true });
    expect(item.fix).toEqual({ page: 'character', subTab: 'build', anchor: 'weapon-master-kind' });
    expect(owed(applyWeaponMasterKind(c, { level: 4 }, 'longsword'))).toEqual([]);
  });

  it('a Wizard (no class Weapon Mastery) owes it too', () => {
    expect(owed(applyFeat(wizard(4), WM, ts))).toHaveLength(1);
  });
});

describe('saved data', () => {
  it('flags a saved duplicate without removing it', () => {
    const c = { ...fighter(4, { weaponMasteries: ['longsword'] }), advancement: { feats: [withKind('longsword')] } } as Character;
    const flags = characterDuplicateFlags(c).filter((f) => f.kind === 'mastery');
    expect(flags).toHaveLength(1);
    expect(flags[0].text).toContain('Longsword');
    expect(storedFeats(c)[0].choices?.weaponMastery).toBe('longsword');
  });

  it('an old save with the feat and no kind loads unchanged and owes the pick; a new save round-trips', () => {
    const old = { ...fighter(4), advancement: { feats: [WM] } } as Character;
    const imported = importFromJSON(JSON.stringify(old));
    expect(imported.success).toBe(true);
    expect((imported.character as Character).advancement?.feats).toEqual([WM]);
    expect(owed(imported.character as Character)).toHaveLength(1);

    const saved = applyWeaponMasterKind(applyFeat(fighter(4, { lastLongRestAt: 7 }), WM, ts), { level: 4 }, 'longsword');
    const back = importFromJSON(JSON.stringify(saved));
    expect(back.success).toBe(true);
    expect(weaponMasterKind(back.character as Character)).toBe('longsword');
  });

  it('the sanitizer keeps a real weapon and rest stamp and drops garbage', () => {
    expect(sanitizeFeatChoices({ weaponMastery: 'longsword', weaponMasteryRestAt: 3 })).toEqual({ weaponMastery: 'longsword', weaponMasteryRestAt: 3 });
    expect(sanitizeFeatChoices({ weaponMastery: 'nope', weaponMasteryRestAt: 'x' })).toBeUndefined();
    expect(sanitizeFeatChoices({ weaponMastery: 'longsword', weaponMasteryRestAt: -1 })).toEqual({ weaponMastery: 'longsword' });
    // An unknown kind saved by hand reads as "not chosen" rather than crashing.
    const garbled = { ...fighter(4), advancement: { feats: [{ ...WM, choices: { weaponMastery: 'zzz' } }] } } as Character;
    expect(weaponMasterKind(garbled)).toBeUndefined();
    expect(owed(garbled)).toHaveLength(1);
  });
});
