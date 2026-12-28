import { describe, expect, it } from 'vitest';
import { damageDiceFor, hasSpellDamage, rollSpellDamage } from '../spell-damage-roll';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { RNG } from '../random';

/** G3: spell damage that used to be text only (PHB 2024 "Spell Descriptions", Using a Higher-Level Spell Slot). */
const max: RNG = () => 0.999;
const text = (id: string, slot: number, level = 1) => damageDiceFor(id, slot, level)?.text;

function make(classId: string, level: number, wis = 16, int = 10, cha = 10): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: classId, level }],
    abilities: { str: 10, dex: 10, con: 10, int, wis, cha },
  } as Character;
}

describe('single-roll spells with upcast dice', () => {
  it.each([
    ['dragon-s-breath', 2, '3d6 Acid'],
    ['dragon-s-breath', 4, '5d6 Acid'],
    ['spirit-guardians', 3, '3d8 Radiant'],
    ['spirit-guardians', 5, '5d8 Radiant'],
    ['glyph-of-warding', 3, '5d8 Acid'],
    ['glyph-of-warding', 5, '7d8 Acid'],
    ['delayed-blast-fireball', 7, '12d6 Fire'],
    ['delayed-blast-fireball', 9, '14d6 Fire'],
    ['conjure-celestial', 7, '6d12 Radiant'],
    ['conjure-celestial', 9, '8d12 Radiant'],
    ['conjure-minor-elementals', 4, '2d8 Acid'],
    ['conjure-minor-elementals', 6, '6d8 Acid'],
  ])('%s with a level %i slot deals %s', (id, slot, expected) => {
    expect(text(id, slot)).toBe(expected);
    expect(hasSpellDamage(id)).toBe(true);
  });
  it('Spirit Guardians offers Radiant or Necrotic, Glyph and Dragon\'s Breath their listed types', () => {
    expect(damageDiceFor('spirit-guardians', 3, 5)?.choices?.types).toEqual(['Radiant', 'Necrotic']);
    expect(damageDiceFor('spirit-guardians', 3, 5, undefined, { type: 'Necrotic' })?.text).toBe('3d8 Necrotic');
    expect(damageDiceFor('dragon-s-breath', 2, 5)?.choices?.types).toEqual(['Acid', 'Cold', 'Fire', 'Lightning', 'Poison']);
    expect(damageDiceFor('glyph-of-warding', 3, 5)?.choices?.types).toEqual(['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder']);
    expect(damageDiceFor('conjure-minor-elementals', 4, 7)?.choices?.types).toEqual(['Acid', 'Cold', 'Fire', 'Lightning']);
  });
  it('says how the damage is delivered', () => {
    expect(damageDiceFor('spirit-guardians', 3, 5)?.how).toMatch(/Wisdom saving throw/);
    expect(damageDiceFor('spiritual-weapon', 2, 5)?.how).toMatch(/Melee spell attack/);
  });
});

describe('spells that add the spellcasting ability modifier', () => {
  it.each([
    ['spiritual-weapon', 'cleric', 2, '1d8+3 Force', '2d8+3 Force'],
    ['flame-blade', 'druid', 2, '3d6+3 Fire', '4d6+3 Fire'],
    ['conjure-fey', 'druid', 6, '3d12+3 Psychic', '5d12+3 Psychic'],
  ])('%s', (id, cls, base, atBase, atUp) => {
    const c = make(cls, 9);
    expect(damageDiceFor(id, base, 9, c)?.text).toBe(atBase);
    expect(damageDiceFor(id, base + 1, 9, c)?.text).toBe(id === 'conjure-fey' ? '5d12+3 Psychic' : atUp);
    expect(damageDiceFor(id, base, 9, c)?.abilityMod?.total).toBe(3);
  });
  it('adds the modifier when rolling (maximum dice)', () => {
    const plan = damageDiceFor('spiritual-weapon', 4, 9, make('cleric', 9))!;
    expect(rollSpellDamage(plan, max).total).toBe(3 * 8 + 3);
  });
  it('uses the spellcasting ability of the class that has the spell on its list (Druid Wisdom for Flame Blade)', () => {
    expect(damageDiceFor('flame-blade', 2, 5, make('druid', 5, 18))?.abilityMod?.total).toBe(4);
  });
});

describe('spells with two damage rolls', () => {
  it('Flame Strike: Fire and Radiant, both gain 1d6 per level above 5', () => {
    const plan = damageDiceFor('flame-strike', 7, 13)!;
    expect(plan.hits.map((h) => `${h.dice.join('+')} ${h.type}`)).toEqual(['7d6 Fire', '7d6 Radiant']);
    expect(text('flame-strike', 5)).toBe('5d6 Fire + 5d6 Radiant');
  });
  it("Jallarzi's Storm of Radiance: Radiant and Thunder, both gain 1d10 per level above 5", () => {
    expect(text('jallarzi-s-storm-of-radiance', 5)).toBe('2d10 Radiant + 2d10 Thunder');
    expect(text('jallarzi-s-storm-of-radiance', 6)).toBe('3d10 Radiant + 3d10 Thunder');
  });
  it('Lightning Arrow: target and burst both gain 1d8 per level above 3', () => {
    expect(text('lightning-arrow', 3)).toBe('4d8 Lightning + 2d8 Lightning');
    expect(text('lightning-arrow', 5)).toBe('6d8 Lightning + 4d8 Lightning');
  });
});

describe('damage that comes later is listed, not rolled with the cast', () => {
  it('Witch Bolt: first 2d12, later 1d12 each turn; only the first gains dice', () => {
    expect(text('witch-bolt', 1)).toBe('2d12 Lightning');
    expect(text('witch-bolt', 3)).toBe('4d12 Lightning');
    expect(damageDiceFor('witch-bolt', 3, 5)?.later?.map((l) => l.text)).toEqual(['1d12 Lightning']);
  });
  it("Melf's Acid Arrow: 4d4 then 2d4, both gain 1d4 per level above 2", () => {
    expect(text('melf-s-acid-arrow', 2)).toBe('4d4 Acid');
    expect(damageDiceFor('melf-s-acid-arrow', 2, 5)?.later?.[0].text).toBe('2d4 Acid');
    expect(text('melf-s-acid-arrow', 4)).toBe('6d4 Acid');
    expect(damageDiceFor('melf-s-acid-arrow', 4, 5)?.later?.[0].text).toBe('4d4 Acid');
  });
  it('Vitriolic Sphere: 10d4 gains 2d4 per level above 4; the later 5d4 does not', () => {
    expect(text('vitriolic-sphere', 4)).toBe('10d4 Acid');
    expect(text('vitriolic-sphere', 6)).toBe('14d4 Acid');
    expect(damageDiceFor('vitriolic-sphere', 6, 11)?.later?.[0].text).toBe('5d4 Acid');
  });
  it('Wall of Ice: 10d6 gains 2d6, the frigid air 5d6 gains 1d6, per level above 6', () => {
    expect(text('wall-of-ice', 6)).toBe('10d6 Cold');
    expect(text('wall-of-ice', 8)).toBe('14d6 Cold');
    expect(damageDiceFor('wall-of-ice', 6, 11)?.later?.[0].text).toBe('5d6 Cold');
    expect(damageDiceFor('wall-of-ice', 8, 15)?.later?.[0].text).toBe('7d6 Cold');
  });
  it('Wall of Thorns: Piercing and Slashing both 7d8, both gain 1d8 per level above 6', () => {
    const plan = damageDiceFor('wall-of-thorns', 8, 15)!;
    expect(plan.text).toBe('9d8 Piercing');
    expect(plan.later?.[0]).toMatchObject({ type: 'Slashing', text: '9d8 Slashing' });
  });
  it('a later amount is not part of the rolled total', () => {
    const plan = damageDiceFor('witch-bolt', 1, 5)!;
    expect(rollSpellDamage(plan, max).total).toBe(24);
  });
});

describe('replacement dice by level', () => {
  it('Elemental Weapon: 1d4, 2d4 with a level 5-6 slot, 3d4 with a level 7+ slot', () => {
    expect(text('elemental-weapon', 3)).toBe('1d4 Acid');
    expect(text('elemental-weapon', 4)).toBe('1d4 Acid');
    expect(text('elemental-weapon', 5)).toBe('2d4 Acid');
    expect(text('elemental-weapon', 6)).toBe('2d4 Acid');
    expect(text('elemental-weapon', 7)).toBe('3d4 Acid');
    expect(text('elemental-weapon', 9)).toBe('3d4 Acid');
  });
  it('Shillelagh: d8, d10 at 5, d12 at 11, 2d6 at 17, plus the spellcasting modifier', () => {
    const c = make('druid', 17, 16);
    const at = (level: number) => damageDiceFor('shillelagh', 0, level, c)?.text;
    expect(at(1)).toBe('1d8+3 Force');
    expect(at(4)).toBe('1d8+3 Force');
    expect(at(5)).toBe('1d10+3 Force');
    expect(at(11)).toBe('1d12+3 Force');
    expect(at(17)).toBe('2d6+3 Force');
    expect(damageDiceFor('shillelagh', 0, 5, c, { type: 'Bludgeoning' })?.text).toBe('1d10+3 Bludgeoning');
  });
});

describe('spells kept as text only, with the reason', () => {
  it.each(['prismatic-spray', 'bigby-s-hand', 'conjure-elemental', 'hunger-of-hadar', 'armor-of-agathys', 'true-strike', 'alter-self', 'enlarge-reduce', 'meld-into-stone'])(
    '%s has no roll',
    (id) => {
      expect(hasSpellDamage(id)).toBe(false);
      expect(damageDiceFor(id, 5, 9)).toBeNull();
    },
  );
});
