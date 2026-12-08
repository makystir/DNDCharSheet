import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character, ClassEntry } from '../../types/character';
import { applyClassFlavor, classFlavorForFeature, classFlavorRow, classFlavorText, heldClassFlavors, CLASS_FLAVOR_TRAITS } from '../class-flavor';

const make = (classes: ClassEntry[], over: Partial<Character> = {}): Character => ({
  ...createCharacter('T'),
  level: classes.reduce((s, c) => s + c.level, 0),
  classes,
  ...over,
});
const fey = (level = 3, subclassId = 'feyWanderer') => make([{ id: 'ranger', level, subclassId } as ClassEntry]);

describe('class flavour picks (Feywild Gift)', () => {
  it('the table has the six PHB 2024 rows', () => {
    expect(CLASS_FLAVOR_TRAITS.find((t) => t.id === 'feywild-gift')?.rows).toHaveLength(6);
  });

  it('stores a valid row and reads the text back', () => {
    const next = applyClassFlavor(fey(), 'feywild-gift', 5);
    expect(next.feywildGift).toBe(5);
    expect(classFlavorText(next, CLASS_FLAVOR_TRAITS[0])).toBe('Horns or antlers sprout from your head.');
    expect(classFlavorForFeature(next, 'Fey Wanderer Spells')).toMatchObject({ tableName: 'Feywild Gifts' });
  });

  it('allows a change to another row and returns the same object for no change', () => {
    const once = applyClassFlavor(fey(), 'feywild-gift', 2);
    expect(applyClassFlavor(once, 'feywild-gift', 2)).toBe(once);
    expect(applyClassFlavor(once, 'feywild-gift', 6).feywildGift).toBe(6);
  });

  it('refuses a row outside 1-6 or not a whole number', () => {
    const c = fey();
    for (const row of [0, 7, -1, 2.5, Number.NaN]) expect(applyClassFlavor(c, 'feywild-gift', row)).toBe(c);
  });

  it('refuses a wrong level, wrong subclass or other class', () => {
    for (const c of [fey(2), fey(3, 'hunter'), make([{ id: 'fighter', level: 5 }])]) {
      expect(applyClassFlavor(c, 'feywild-gift', 1)).toBe(c);
      expect(heldClassFlavors(c)).toEqual([]);
    }
  });

  it('refuses an unknown trait id', () => {
    const c = fey();
    expect(applyClassFlavor(c, 'nope' as never, 1)).toBe(c);
  });

  it('ignores an invalid saved value and a value saved without the feature', () => {
    const trait = CLASS_FLAVOR_TRAITS[0];
    expect(classFlavorRow({ ...fey(), feywildGift: 9 }, trait)).toBeUndefined();
    expect(classFlavorRow({ ...fey(), feywildGift: 'x' as never }, trait)).toBeUndefined();
    expect(classFlavorRow({ ...fey(2), feywildGift: 3 }, trait)).toBeUndefined();
  });

  it('an old save with no field loads unchanged and has no pick', () => {
    const c = fey();
    expect('feywildGift' in c).toBe(false);
    expect(classFlavorRow(c, CLASS_FLAVOR_TRAITS[0])).toBeUndefined();
  });

  it('works in a multiclass build', () => {
    const c = make([
      { id: 'fighter', level: 2 },
      { id: 'ranger', level: 3, subclassId: 'feyWanderer' } as ClassEntry,
    ]);
    expect(applyClassFlavor(c, 'feywild-gift', 1).feywildGift).toBe(1);
  });
});

describe('class flavour picks (Manifestation of Order)', () => {
  const order = CLASS_FLAVOR_TRAITS.find((x) => x.id === 'manifestation-of-order')!;
  const clockwork = (level = 3, subclassId = 'clockwork') => make([{ id: 'sorcerer', level, subclassId } as ClassEntry]);

  it('has the six PHB 2024 rows and stores a valid one', () => {
    expect(order.rows).toHaveLength(6);
    const next = applyClassFlavor(clockwork(), 'manifestation-of-order', 3);
    expect(next.manifestationOfOrder).toBe(3);
    expect(classFlavorText(next, order)).toBe('Your skin glows with a brassy sheen.');
    expect(classFlavorForFeature(next, 'Clockwork Spells')).toMatchObject({ tableName: 'Manifestations of Order' });
  });

  it('refuses a bad row, a wrong level, a wrong subclass and another class', () => {
    const bad = clockwork();
    for (const row of [0, 7, 1.5]) expect(applyClassFlavor(bad, 'manifestation-of-order', row)).toBe(bad);
    for (const c of [clockwork(2), clockwork(3, 'wild'), make([{ id: 'wizard', level: 5 }])]) {
      expect(applyClassFlavor(c, 'manifestation-of-order', 1)).toBe(c);
    }
  });

  it('is independent of the Feywild Gift and ignores a stale value without the feature', () => {
    const both = make([
      { id: 'ranger', level: 3, subclassId: 'feyWanderer' } as ClassEntry,
      { id: 'sorcerer', level: 3, subclassId: 'clockwork' } as ClassEntry,
    ]);
    expect(heldClassFlavors(both).map((x) => x.id)).toEqual(['feywild-gift', 'manifestation-of-order']);
    const set = applyClassFlavor(applyClassFlavor(both, 'feywild-gift', 1), 'manifestation-of-order', 6);
    expect(set).toMatchObject({ feywildGift: 1, manifestationOfOrder: 6 });
    expect(classFlavorRow({ ...clockwork(2), manifestationOfOrder: 2 }, order)).toBeUndefined();
    expect(classFlavorRow({ ...clockwork(), manifestationOfOrder: 12 }, order)).toBeUndefined();
  });
});