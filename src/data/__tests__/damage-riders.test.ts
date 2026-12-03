import { describe, expect, it } from 'vitest';
import { DAMAGE_RIDERS } from '../damage-riders';
import type { RiderAmount } from '../damage-riders';
import { getClass } from '../classes';
import type { ClassFeature } from '../classes';
import { getSpell } from '../spells';
import { FEATURE_ACTIVE } from '../feature-active';

function valueAt(amount: RiderAmount, level: number): string | number | undefined {
  if (amount.kind === 'class-level') return level;
  let found: string | number | undefined;
  for (const [from, value] of amount.byLevel as ReadonlyArray<readonly [number, string | number]>) {
    if (level >= from) found = value;
  }
  return found;
}

describe('DAMAGE_RIDERS golden (O34)', () => {
  it('has unique ids and a citation each', () => {
    expect(new Set(DAMAGE_RIDERS.map((r) => r.id)).size).toBe(DAMAGE_RIDERS.length);
    for (const r of DAMAGE_RIDERS) expect(r.cite).toMatch(/^PHB L\d+/);
  });

  it.each(DAMAGE_RIDERS.filter((r) => r.classId).map((r) => [r.id, r] as const))(
    '%s names a real class feature at the first table level',
    (_id, rider) => {
      const data = getClass(rider.classId!);
      expect(data).toBeDefined();
      const all: ClassFeature[] = [...data!.features, ...data!.subclasses.flatMap((s) => s.features)];
      const feature = all.find((f) => f.name === rider.featureName);
      expect(feature).toBeDefined();
      if (rider.amount.kind !== 'class-level') {
        expect(rider.amount.byLevel[0]![0]).toBe(feature!.level);
      }
    },
  );

  it.each(DAMAGE_RIDERS.filter((r) => r.requires?.spellId).map((r) => [r.id, r] as const))(
    '%s names a real spell',
    (_id, rider) => {
      expect(getSpell(rider.requires!.spellId!)).toBeDefined();
    },
  );

  it('the Rage rider requires a Rage feature effect that exists', () => {
    const rage = DAMAGE_RIDERS.find((r) => r.id === 'barbarian/rage-damage')!;
    expect(FEATURE_ACTIVE.some((e) => e.featureId === rage.requires?.featureId)).toBe(true);
  });

  // PHB Rogue Features table (L5907-5930) and Barbarian Features table (L2451-2473).
  it('Sneak Attack dice follow the Rogue Features table', () => {
    const rider = DAMAGE_RIDERS.find((r) => r.id === 'rogue/sneak-attack')!;
    const expected = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10];
    expected.forEach((n, i) => expect(valueAt(rider.amount, i + 1)).toBe(`${n}d6`));
  });

  it('Rage Damage follows the Barbarian Features table', () => {
    const rider = DAMAGE_RIDERS.find((r) => r.id === 'barbarian/rage-damage')!;
    const expected = [2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4];
    expected.forEach((n, i) => expect(valueAt(rider.amount, i + 1)).toBe(n));
  });

  it('the other scaling riders match the printed feature text', () => {
    const at = (id: string, level: number) => valueAt(DAMAGE_RIDERS.find((r) => r.id === id)!.amount, level);
    expect(at('barbarian/brutal-strike', 8)).toBeUndefined();
    expect(at('barbarian/brutal-strike', 9)).toBe('1d10');
    expect(at('barbarian/brutal-strike', 17)).toBe('2d10');
    expect(at('cleric/divine-strike', 7)).toBe('1d8');
    expect(at('cleric/divine-strike', 14)).toBe('2d8');
    expect(at('druid/primal-strike', 7)).toBe('1d8');
    expect(at('druid/primal-strike', 15)).toBe('2d8');
    expect(at('ranger/colossus-slayer', 3)).toBe('1d8');
    expect(at('paladin/radiant-strikes', 11)).toBe('1d8');
  });
});
