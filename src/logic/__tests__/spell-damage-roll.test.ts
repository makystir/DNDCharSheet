import { describe, expect, it } from 'vitest';
import { damageDiceFor, hasSpellDamage, rollSpellDamage } from '../spell-damage-roll';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { RNG } from '../random';
const max: RNG = () => 0.999;
const min: RNG = () => 0;
describe('damageDiceFor', () => {
  it('rolls Fireball as 8d6 at slot 3 and 10d6 at slot 5 (PHB 2024 Fireball: +1d6 per slot level above 3)', () => {
    expect(damageDiceFor('fireball', 3, 5)?.text).toBe('8d6 Fire');
    expect(damageDiceFor('fireball', 4, 7)?.text).toBe('9d6 Fire');
    const five = damageDiceFor('fireball', 5, 9);
    expect(five?.text).toBe('10d6 Fire');
    expect(five?.hits[0].parts.map((p) => p.dice)).toEqual(['8d6', '2d6']);
  });
  it('keeps the fixed amount of Finger of Death (7d8+30 Necrotic)', () => {
    const plan = damageDiceFor('finger-of-death', 7, 1);
    expect(plan?.text).toBe('7d8+30 Necrotic');
    expect(plan?.hits[0].flat).toBe(30);
  });
  it('steps Fire Bolt at character levels 5, 11 and 17', () => {
    const at = (level: number) => damageDiceFor('fire-bolt', 0, level)?.text;
    expect(at(1)).toBe('1d10 Fire');
    expect(at(4)).toBe('1d10 Fire');
    expect(at(5)).toBe('2d10 Fire');
    expect(at(11)).toBe('3d10 Fire');
    expect(at(17)).toBe('4d10 Fire');
  });
  it('adds upcast dice only to the hit the spell text names (Ice Storm: Bludgeoning)', () => {
    expect(damageDiceFor('ice-storm', 4, 9)?.text).toBe('2d10 Bludgeoning + 4d6 Cold');
    expect(damageDiceFor('ice-storm', 5, 9)?.text).toBe('3d10 Bludgeoning + 4d6 Cold');
  });
  it('returns null for unparsed spells and spells with no damage data', () => {
    expect(damageDiceFor('spirit-guardians', 3, 5)).toBeNull();
    expect(damageDiceFor('meld-into-stone', 3, 5)).toBeNull();
    expect(hasSpellDamage('meld-into-stone')).toBe(false);
    expect(hasSpellDamage('spirit-guardians')).toBe(false);
    expect(damageDiceFor('bless', 1, 5)).toBeNull();
    expect(hasSpellDamage('bless')).toBe(false);
    expect(hasSpellDamage('fireball')).toBe(true);
  });
});
describe('rollSpellDamage', () => {
  it('rolls 10d6 for Fireball at slot 5 with a breakdown that sums to the total', () => {
    const plan = damageDiceFor('fireball', 5, 9)!;
    const high = rollSpellDamage(plan, max);
    expect(high.hits[0].rolls).toHaveLength(10);
    expect(high.total).toBe(60);
    expect(high.breakdown.total).toBe(60);
    expect(high.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(60);
    expect(rollSpellDamage(plan, min).total).toBe(10);
  });
  it('adds the fixed amount once', () => {
    const plan = damageDiceFor('finger-of-death', 7, 1)!;
    expect(rollSpellDamage(plan, max).total).toBe(86);
    expect(rollSpellDamage(plan, min).total).toBe(37);
  });
});
describe('spells with several beams, darts or rays, or a choice (attack-entries audit item 2)', () => {
  it('has damage for the six spells that were unparsed', () => {
    for (const id of ['eldritch-blast', 'magic-missile', 'scorching-ray', 'toll-the-dead', 'chromatic-orb', 'sorcerous-burst']) {
      expect(hasSpellDamage(id)).toBe(true);
      expect(damageDiceFor(id, 3, 5)).not.toBeNull();
    }
  });

  it('Magic Missile: three darts of 1d4+1 Force, one more per slot level above 1 (PHB 2024 Magic Missile)', () => {
    const at = (slot: number) => damageDiceFor('magic-missile', slot, 5)!;
    expect(at(1).projectiles).toMatchObject({ noun: 'dart', count: 3, separateAttackRolls: false });
    expect(at(1).text).toBe('3 darts: 1d4+1 Force each');
    expect(at(3).projectiles?.count).toBe(5);
    expect(at(9).projectiles?.count).toBe(11);
    const rolled = rollSpellDamage(at(2), max);
    expect(rolled.hits).toHaveLength(4);
    expect(rolled.total).toBe(4 * 5);
    expect(rolled.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(rolled.total);
  });

  it('Scorching Ray: three rays of 2d6 Fire with their own attack rolls, one more per slot level above 2', () => {
    const at = (slot: number) => damageDiceFor('scorching-ray', slot, 5)!;
    expect(at(2).projectiles).toMatchObject({ noun: 'ray', count: 3, separateAttackRolls: true });
    expect(at(2).text).toBe('3 rays: 2d6 Fire each');
    expect(at(4).projectiles?.count).toBe(5);
    expect(at(4).projectiles?.breakdown.components.map((c) => c.value)).toEqual([3, 2]);
  });

  it('Toll the Dead: d8, or d12 when the target is missing Hit Points, one more die at levels 5, 11, 17', () => {
    const at = (level: number, variantId?: string) => damageDiceFor('toll-the-dead', 0, level, undefined, { variantId })!;
    expect(at(1).text).toBe('1d8 Necrotic');
    expect(at(1, 'hurt').text).toBe('1d12 Necrotic');
    expect(at(5).text).toBe('2d8 Necrotic');
    expect(at(11, 'hurt').text).toBe('3d12 Necrotic');
    expect(at(17, 'hurt').text).toBe('4d12 Necrotic');
    expect(at(1).choices?.variants?.map((v) => v.id)).toEqual(['unhurt', 'hurt']);
  });

  it('Chromatic Orb: 3d8 of the chosen type, +1d8 per slot level above 1', () => {
    const at = (slot: number, type?: 'Acid' | 'Thunder') => damageDiceFor('chromatic-orb', slot, 5, undefined, { type })!;
    expect(at(1).text).toBe('3d8 Acid');
    expect(at(1, 'Thunder').text).toBe('3d8 Thunder');
    expect(at(3, 'Thunder').text).toBe('5d8 Thunder');
    expect(at(1).choices?.types).toEqual(['Acid', 'Cold', 'Fire', 'Lightning', 'Poison', 'Thunder']);
  });

  it('Sorcerous Burst: 1d8 of the chosen type by character level, an 8 adds a d8 up to the spellcasting modifier', () => {
    const sorcerer = {
      ...createCharacter('Sorc'),
      level: 5,
      classes: [{ id: 'sorcerer', level: 5 }],
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 16 },
    } as Character;
    const plan = damageDiceFor('sorcerous-burst', 0, 5, sorcerer, { type: 'Psychic' })!;
    expect(plan.text).toBe('2d8 Psychic');
    expect(plan.explode).toMatchObject({ face: 8, maxExtra: 3 });
    expect(plan.explode?.breakdown.components.map((c) => c.value)).toEqual([3]);
    const rolled = rollSpellDamage(plan, max);
    expect(rolled.hits[0].rolls).toEqual([8, 8, 8, 8, 8]);
    expect(rolled.total).toBe(40);
    const low = rollSpellDamage(plan, min);
    expect(low.hits[0].rolls).toEqual([1, 1]);
    expect(damageDiceFor('sorcerous-burst', 0, 1)!.explode?.maxExtra).toBe(0);
  });
});