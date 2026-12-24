/**
 * Attack entries audit, group G6: feature rolls and class save DCs in "On your turn".
 * Rules: PHB 2024 Cleric Channel Divinity (L3242-3258), Radiance of the Dawn (L3469), Land's Aid (L3898-3900),
 * Wrath of the Sea (L4001), Starry Form (L4058, L4074), Monk's Focus (L4573), Elemental Burst (L4763-4765),
 * Warping Implosion (L6583), Intimidating Presence (L2571), Combat Superiority (L4243), Cunning Strike (L5949),
 * Telekinetic Thrust (L4453).
 */
import { describe, it, expect } from 'vitest';
import type { Character } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
import { classSaveDcs, featureRollsFor, resolveFeatureRoll, rollFeatureOption } from '../feature-rolls';

type Abilities = Character['abilities'];
const A = (over: Partial<Abilities> = {}): Abilities => ({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...over });

function make(classes: NonNullable<Character['classes']>, abilities: Abilities): Character {
  const level = classes.reduce((n, c) => n + c.level, 0);
  return { ...BLANK_CHARACTER, level, abilities, classes, inventory: [], equipped: {} } as Character;
}
const entry = (c: Character, id: string) => featureRollsFor(c).find((e) => e.id === id);
const damage = (c: Character, id: string) => entry(c, id)?.rolls.find((r) => r.key === 'damage');
const comp = (b: { components: Array<{ label: string; value: number }> }) => Object.fromEntries(b.components.map((x) => [x.label, x.value]));

describe('Cleric Divine Spark and Sear Undead', () => {
  it.each([[2, 1], [6, 1], [7, 2], [12, 2], [13, 3], [17, 3], [18, 4], [20, 4]])('level %i rolls %i d8', (level, dice) => {
    const c = make([{ id: 'cleric', level }], A({ wis: 16 }));
    const d = damage(c, 'divine-spark');
    expect(d?.count.total).toBe(dice);
    expect(d?.sides).toBe(8);
    expect(d?.flat.total).toBe(3);
    expect(comp(d!.count)).toEqual({ 'Base die': 1, 'Cleric level 7': level >= 7 ? 1 : 0, 'Cleric level 13': level >= 13 ? 1 : 0, 'Cleric level 18': level >= 18 ? 1 : 0 });
    expect(entry(c, 'divine-spark')?.rolls.find((r) => r.key === 'healing')?.count.total).toBe(dice);
  });
  it('save DC is the spell save DC and the cost is one Channel Divinity use', () => {
    const c = make([{ id: 'cleric', level: 5 }], A({ wis: 16 }));
    const e = entry(c, 'divine-spark')!;
    // 8 + Wis 3 + Proficiency 3.
    expect(e.save?.dc.total).toBe(14);
    expect(e.save?.ability).toBe('Constitution');
    expect(e.cost).toMatchObject({ resourceId: 'cleric.channel-divinity', amount: 1 });
    expect(e.cost?.resource?.max).toBe(2);
    expect(damage(c, 'divine-spark')?.types).toEqual(['Necrotic', 'Radiant']);
    expect(damage(c, 'divine-spark')?.halfOnSave).toBe(true);
  });
  it('Sear Undead rolls Wisdom-modifier d8s with a minimum of one, and only from level 5', () => {
    expect(damage(make([{ id: 'cleric', level: 4 }], A({ wis: 16 })), 'turn-undead')).toBeUndefined();
    const dice = (wis: number) => damage(make([{ id: 'cleric', level: 5 }], A({ wis })), 'turn-undead')?.count;
    expect(dice(18)?.total).toBe(4);
    expect(dice(8)?.total).toBe(1);
    expect(comp(dice(8)!)).toEqual({ 'Wisdom mod': -1, 'Minimum 1 die': 2 });
    expect(entry(make([{ id: 'cleric', level: 5 }], A({ wis: 16 })), 'turn-undead')?.save?.ability).toBe('Wisdom');
  });
  it('Turn Undead has a DC and no damage roll before Sear Undead', () => {
    const e = entry(make([{ id: 'cleric', level: 2 }], A({ wis: 14 })), 'turn-undead');
    expect(e?.rolls).toEqual([]);
    expect(e?.save?.dc.total).toBe(8 + 2 + 2);
  });
});

describe('Light Domain Radiance of the Dawn', () => {
  it('rolls 2d10 plus Cleric level Radiant, Con save, half on success', () => {
    const c = make([{ id: 'cleric', level: 9, subclassId: 'light' }], A({ wis: 16 }));
    const d = damage(c, 'radiance-of-the-dawn');
    expect(d).toMatchObject({ sides: 10, halfOnSave: true, types: ['Radiant'] });
    expect(d?.count.total).toBe(2);
    expect(comp(d!.flat)).toEqual({ 'Cleric level': 9 });
    expect(entry(c, 'radiance-of-the-dawn')?.save?.dc.total).toBe(8 + 3 + 4);
  });
  it('is hidden for other domains and below level 3', () => {
    expect(entry(make([{ id: 'cleric', level: 9, subclassId: 'life' }], A()), 'radiance-of-the-dawn')).toBeUndefined();
    expect(entry(make([{ id: 'cleric', level: 2 }], A()), 'radiance-of-the-dawn')).toBeUndefined();
  });
});

describe('Druid Land, Sea and Stars', () => {
  it.each([[3, 2], [9, 2], [10, 3], [13, 3], [14, 4], [20, 4]])("Land's Aid at level %i rolls %id6 and heals the same", (level, dice) => {
    const c = make([{ id: 'druid', level, subclassId: 'land' }], A({ wis: 14 }));
    expect(damage(c, 'lands-aid')?.count.total).toBe(dice);
    expect(damage(c, 'lands-aid')?.types).toEqual(['Necrotic']);
    expect(entry(c, 'lands-aid')?.rolls.find((r) => r.key === 'healing')?.count.total).toBe(dice);
    expect(comp(damage(c, 'lands-aid')!.count)).toEqual({ 'Base die': 2, 'Druid level 10': level >= 10 ? 1 : 0, 'Druid level 14': level >= 14 ? 1 : 0 });
    expect(entry(c, 'lands-aid')?.cost).toMatchObject({ resourceId: 'druid.wild-shape' });
  });
  it('Wrath of the Sea rolls Wisdom-modifier d6 Cold, minimum one die', () => {
    expect(damage(make([{ id: 'druid', level: 3, subclassId: 'sea' }], A({ wis: 18 })), 'wrath-of-the-sea')).toMatchObject({ sides: 6, types: ['Cold'], halfOnSave: false });
    expect(damage(make([{ id: 'druid', level: 3, subclassId: 'sea' }], A({ wis: 18 })), 'wrath-of-the-sea')?.count.total).toBe(4);
    expect(damage(make([{ id: 'druid', level: 3, subclassId: 'sea' }], A({ wis: 10 })), 'wrath-of-the-sea')?.count.total).toBe(1);
  });
  it('Starry Form Archer: spell attack, 1d8 + Wis, 2d8 at level 10', () => {
    const at = (level: number) => make([{ id: 'druid', level, subclassId: 'stars' }], A({ wis: 16 }));
    expect(damage(at(3), 'starry-archer')?.count.total).toBe(1);
    expect(damage(at(10), 'starry-archer')?.count.total).toBe(2);
    expect(comp(damage(at(9), 'starry-archer')!.count)).toEqual({ 'Base die': 1, 'Druid level 10': 0 });
    expect(damage(at(3), 'starry-archer')?.flat.total).toBe(3);
    // Proficiency +2 at level 3, Wis +3.
    expect(entry(at(3), 'starry-archer')?.attack?.total).toBe(5);
    expect(damage(at(3), 'starry-archer')?.types).toEqual(['Radiant']);
  });
});

describe('Monk Elemental Burst and Monk Focus DC', () => {
  it.each([[6, 8], [11, 10], [17, 12]])('level %i rolls three d%i', (level, die) => {
    const c = make([{ id: 'monk', level, subclassId: 'elements' }], A({ wis: 16 }));
    const d = damage(c, 'elemental-burst');
    expect(d?.count.total).toBe(3);
    expect(d?.sides).toBe(die);
    expect(d?.types).toEqual(['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder']);
  });
  it('Dex save, DC 8 + Wis + Proficiency, costs 2 Focus Points', () => {
    const c = make([{ id: 'monk', level: 6, subclassId: 'elements' }], A({ wis: 16 }));
    const e = entry(c, 'elemental-burst')!;
    expect(e.save?.ability).toBe('Dexterity');
    expect(e.save?.dc.total).toBe(8 + 3 + 3);
    expect(comp(e.save!.dc)).toEqual({ Base: 8, 'Wisdom mod': 3, Proficiency: 3 });
    expect(e.cost).toMatchObject({ resourceId: 'monk.focus-points', amount: 2 });
    expect(e.cost?.resource?.max).toBe(6);
  });
});

describe('Aberrant Warping Implosion', () => {
  it('rolls 3d10 Force, Strength save against the spell save DC', () => {
    const c = make([{ id: 'sorcerer', level: 18, subclassId: 'aberrant' }], A({ cha: 20 }));
    expect(damage(c, 'warping-implosion')).toMatchObject({ sides: 10, types: ['Force'], halfOnSave: true });
    expect(damage(c, 'warping-implosion')?.count.total).toBe(3);
    expect(entry(c, 'warping-implosion')?.save?.ability).toBe('Strength');
    expect(entry(c, 'warping-implosion')?.save?.dc.total).toBe(8 + 6 + 5);
  });
  it('is hidden before level 18', () => {
    expect(entry(make([{ id: 'sorcerer', level: 17, subclassId: 'aberrant' }], A({ cha: 20 })), 'warping-implosion')).toBeUndefined();
  });
});

describe('Save-only features', () => {
  it('Intimidating Presence is a Wisdom save DC 8 + Str + Proficiency', () => {
    const c = make([{ id: 'barbarian', level: 14, subclassId: 'berserker' }], A({ str: 18 }));
    const e = entry(c, 'intimidating-presence')!;
    expect(e.rolls).toEqual([]);
    expect(e.save?.ability).toBe('Wisdom');
    expect(e.save?.dc.total).toBe(8 + 4 + 5);
  });
  it('Abjure Foes uses the Paladin spell save DC and a Channel Divinity use', () => {
    const c = make([{ id: 'paladin', level: 9 }], A({ cha: 16 }));
    const e = entry(c, 'abjure-foes')!;
    expect(e.save?.dc.total).toBe(8 + 3 + 4);
    expect(e.cost?.resourceId).toBe('paladin.channel-divinity');
  });
});

describe('Class save DCs', () => {
  it('lists only the DCs the character has', () => {
    expect(classSaveDcs(make([{ id: 'wizard', level: 5 }], A()))).toEqual([]);
    expect(classSaveDcs(make([{ id: 'fighter', level: 5 }], A())).map((d) => d.id)).toEqual([]);
  });
  it('Monk Focus DC: 8 + Wis + Proficiency, from level 2', () => {
    expect(classSaveDcs(make([{ id: 'monk', level: 1 }], A({ wis: 16 })))).toEqual([]);
    const [d] = classSaveDcs(make([{ id: 'monk', level: 5 }], A({ wis: 16 })));
    expect(d.dc.total).toBe(8 + 3 + 3);
    expect(comp(d.dc)).toEqual({ Base: 8, 'Wisdom mod': 3, Proficiency: 3 });
  });
  it('Battle Master DC uses the higher of Strength and Dexterity', () => {
    const dex = classSaveDcs(make([{ id: 'fighter', level: 3, subclassId: 'battleMaster' }], A({ str: 10, dex: 16 })))[0];
    expect(dex.dc.total).toBe(8 + 3 + 2);
    expect(dex.dc.components[1].label).toMatch(/Dexterity/);
    const str = classSaveDcs(make([{ id: 'fighter', level: 3, subclassId: 'battleMaster' }], A({ str: 18, dex: 14 })))[0];
    expect(str.dc.total).toBe(8 + 4 + 2);
  });
  it('Rogue Cunning Strike DC: 8 + Dex + Proficiency, from level 5', () => {
    expect(classSaveDcs(make([{ id: 'rogue', level: 4 }], A({ dex: 16 })))).toEqual([]);
    expect(classSaveDcs(make([{ id: 'rogue', level: 5 }], A({ dex: 16 })))[0].dc.total).toBe(8 + 3 + 3);
  });
  it('Intimidating Presence and Psi Warrior DCs', () => {
    expect(classSaveDcs(make([{ id: 'barbarian', level: 14, subclassId: 'berserker' }], A({ str: 16 })))[0]).toMatchObject({ id: 'intimidating-presence' });
    const psi = classSaveDcs(make([{ id: 'fighter', level: 7, subclassId: 'psiWarrior' }], A({ int: 16 })))[0];
    expect(psi.id).toBe('psi-warrior');
    expect(psi.dc.total).toBe(8 + 3 + 3);
    expect(comp(psi.dc)).toEqual({ Base: 8, 'Intelligence mod': 3, Proficiency: 3 });
  });
});

describe('Rolling', () => {
  const c = make([{ id: 'cleric', level: 7 }], A({ wis: 16 }));
  const opt = damage(c, 'divine-spark')!;
  it('rolls the dice and adds the fixed amount, with a breakdown that sums', () => {
    const r = rollFeatureOption(opt, 'Radiant', () => 0.999);
    // 2d8 at 8 each + 3.
    expect(r.diceTotal).toBe(16);
    expect(r.total).toBe(19);
    expect(r.breakdown.components.reduce((s, x) => s + x.value, 0)).toBe(19);
    expect(r.half?.total).toBe(9);
    expect(r.detail).toContain('Radiant');
  });
  it('uses a typed dice total', () => {
    const r = resolveFeatureRoll(opt, 'Necrotic', 9);
    expect(r.total).toBe(12);
    expect(r.half?.total).toBe(6);
  });
  it('gives no half for an option that does not halve', () => {
    expect(resolveFeatureRoll(entry(c, 'divine-spark')!.rolls[1], undefined, 9).half).toBeUndefined();
  });
});
