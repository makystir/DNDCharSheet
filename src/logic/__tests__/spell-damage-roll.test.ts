import { describe, expect, it } from 'vitest';
import { damageDiceFor, hasSpellDamage, rollSpellDamage } from '../spell-damage-roll';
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
    // Projectile spells and conditional damage are not modelled as one roll.
    for (const id of ['magic-missile', 'scorching-ray', 'eldritch-blast', 'meld-into-stone']) {
      expect(damageDiceFor(id, 3, 5)).toBeNull();
      expect(hasSpellDamage(id)).toBe(false);
    }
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
