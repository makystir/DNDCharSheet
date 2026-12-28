import { describe, expect, it } from 'vitest';
import { damageDiceFor, hasSpellDamage, rollSpellDamage } from '../spell-damage-roll';
import { getSpell } from '../../data/spells';
import { CONJURE_ELEMENTAL_NOTE, CONJURE_ELEMENTAL_UPCAST_APPLIES_TO } from '../../data/spell-damage-extra';
import type { RNG } from '../random';

/** Conjure Elemental (PHB 2024 "Spell Descriptions"): 8d8 first failed save, 4d8 each repeat; +2d8 per slot level above 5 (read as both amounts). */
const max: RNG = () => 0.999;

describe('Conjure Elemental damage', () => {
  it('has a roll button', () => {
    expect(hasSpellDamage('conjure-elemental')).toBe(true);
  });

  it('reads the upcast as applying to both amounts (one named constant)', () => {
    expect(CONJURE_ELEMENTAL_UPCAST_APPLIES_TO).toBe('both');
  });

  it.each([
    [5, '8d8', '4d8'],
    [6, '10d8', '6d8'],
    [7, '12d8', '8d8'],
    [9, '16d8', '12d8'],
  ])('slot %i: first failed save %s, repeat %s (Lightning by default choice)', (slot, first, repeat) => {
    const plan = damageDiceFor('conjure-elemental', slot, 9, undefined, { type: 'Lightning' })!;
    expect(plan.text).toBe(first + ' Lightning');
    expect(plan.later?.map((l) => l.text)).toEqual([repeat + ' Lightning']);
  });

  it('offers air Lightning, earth Thunder, fire Fire, water Cold, and the repeat damage follows the choice', () => {
    expect(damageDiceFor('conjure-elemental', 5, 9)?.choices?.types).toEqual(['Lightning', 'Thunder', 'Fire', 'Cold']);
    for (const type of ['Lightning', 'Thunder', 'Fire', 'Cold'] as const) {
      const plan = damageDiceFor('conjure-elemental', 6, 9, undefined, { type })!;
      expect(plan.text).toBe('10d8 ' + type);
      expect(plan.later?.[0].text).toBe('6d8 ' + type);
      expect(plan.later?.[0].type).toBe(type);
    }
  });

  it('breaks the dice down by slot level for the tooltip', () => {
    const plan = damageDiceFor('conjure-elemental', 7, 9)!;
    expect(plan.hits[0].parts).toEqual([
      { label: 'Base', dice: '8d8' },
      { label: 'Level 7 slot (+2d8 x2)', dice: '4d8' },
    ]);
  });

  it('states the Dexterity save against the spell save DC and shows the interpretation note', () => {
    const plan = damageDiceFor('conjure-elemental', 5, 9)!;
    expect(plan.how).toMatch(/Dexterity saving throw against your spell save DC/);
    expect(plan.note).toBe(CONJURE_ELEMENTAL_NOTE);
    expect(plan.note).toMatch(/does not say which amount; the app applies it to both/);
  });

  it('rolls the first failed-save damage', () => {
    const plan = damageDiceFor('conjure-elemental', 6, 9)!;
    expect(rollSpellDamage(plan, max).total).toBe(10 * 8);
  });

  it('has the printed spell text', () => {
    const effect = getSpell('conjure-elemental')!.effect;
    expect(effect).toContain('On a failed save, the target takes 8d8 damage of the spirit\'s type');
    expect(effect).toContain('Using a Higher-Level Spell Slot. The damage increases by 2d8 for each spell slot level above 5.');
    expect(effect).toContain('until the spell ends');
  });
});