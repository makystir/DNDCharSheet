import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { ClassId, SubclassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { addEffect } from '../combat-effects';
import { riderOptions, riderRollText, rollWeaponDamageWithRiders } from '../damage-riders';
import { startFeatureEffect } from '../feature-active';
import type { WeaponDamage } from '../attacks';

function make(classId: ClassId, level: number, subclassId?: SubclassId): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: classId, level, ...(subclassId ? { subclassId } : {}) }],
  };
}

const dagger: WeaponDamage = {
  dice: '1d4',
  flat: 3,
  breakdown: { total: 3, components: [{ label: 'Dex mod', value: 3 }] },
  damageType: 'piercing',
};

/** A "random" source that always returns the same fraction, so every die lands on one face. */
const maxRng = () => 0.999;

describe('damage riders (O34)', () => {
  it('a level 5 Rogue gets 3d6 Sneak Attack, once per turn', () => {
    const [sneak] = riderOptions(make('rogue', 5));
    expect(sneak).toMatchObject({ dice: '3d6', flat: 0, text: '+3d6 Sneak Attack' });
    expect(sneak!.rider.oncePerTurn).toBe(true);
    expect(sneak!.disabledReason).toBeUndefined();
  });

  it('a level 2 Fighter has no riders', () => {
    expect(riderOptions(make('fighter', 2))).toEqual([]);
  });

  it('Surprising Strikes adds the Rogue level for an Assassin', () => {
    const options = riderOptions(make('rogue', 5, 'assassin'));
    const surprising = options.find((o) => o.rider.id === 'rogue/surprising-strikes');
    expect(surprising).toMatchObject({ dice: '', flat: 5, text: '+5 Surprising Strikes' });
  });

  it('Rage Damage is listed but disabled until Rage is active', () => {
    const c = make('barbarian', 9);
    const rage = riderOptions(c).find((o) => o.rider.id === 'barbarian/rage-damage')!;
    expect(rage.flat).toBe(3);
    expect(rage.disabledReason).toMatch(/Start Rage/);
    const started = startFeatureEffect(c, 'barbarian/rage', 'e1').character;
    expect(riderOptions(started).find((o) => o.rider.id === 'barbarian/rage-damage')!.disabledReason).toBeUndefined();
  });

  it('Hex and Hunter\'s Mark appear only while a tracked effect has their spell id', () => {
    const c = make('warlock', 3);
    expect(riderOptions(c).some((o) => o.rider.id === 'spell/hex')).toBe(false);
    const tracked = addEffect(c, { name: 'Hex', spellId: 'hex', concentration: true }, 'x1');
    expect(riderOptions(tracked).find((o) => o.rider.id === 'spell/hex')).toMatchObject({ dice: '1d6', text: '+1d6 Hex' });
  });

  it('rolls the weapon and the ticked riders as one total with a labelled breakdown', () => {
    const [sneak] = riderOptions(make('rogue', 5));
    const r = rollWeaponDamageWithRiders('Dagger', dagger, false, [sneak!], maxRng);
    // 1d4 max 4 + 3 + 3d6 max 18
    expect(r.total).toBe(25);
    expect(r.breakdown.total).toBe(25);
    expect(r.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(25);
    expect(r.breakdown.components.map((c) => c.label).join('|')).toContain('Sneak Attack 3d6');
    expect(r.breakdown.components.map((c) => c.label).join('|')).toContain('Dagger 1d4');
    expect(r.detail).toContain('(Sneak Attack)');
  });

  it('a Critical Hit doubles rider dice but not a flat rider', () => {
    const rage = riderOptions(startFeatureEffect(make('barbarian', 1), 'barbarian/rage', 'e1').character).find(
      (o) => o.rider.id === 'barbarian/rage-damage',
    )!;
    const sneak = riderOptions(make('rogue', 5))[0]!;
    const crit = rollWeaponDamageWithRiders('Dagger', dagger, true, [sneak, rage], maxRng);
    // 2d4 max 8 + 3 + 6d6 max 36 + 2 flat
    expect(crit.total).toBe(8 + 3 + 36 + 2);
    expect(crit.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(crit.total);
  });

  it('with no riders the result equals the plain weapon roll', () => {
    const r = rollWeaponDamageWithRiders('Dagger', dagger, false, [], maxRng);
    expect(r.total).toBe(4 + 3);
  });

  it('physical-dice text lists the weapon and each rider (doubled dice on a Critical Hit)', () => {
    const sneak = riderOptions(make('rogue', 5))[0]!;
    expect(riderRollText('1d4+3 Piercing', [sneak], false)).toBe('1d4+3 Piercing + 3d6 Sneak Attack');
    expect(riderRollText('2d4+3 Piercing', [sneak], true)).toBe('2d4+3 Piercing + 6d6 Sneak Attack');
  });
});
