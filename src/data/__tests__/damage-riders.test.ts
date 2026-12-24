import { describe, expect, it } from 'vitest';
import { DAMAGE_RIDERS } from '../damage-riders';
import type { RiderAmount } from '../damage-riders';
import { getClass } from '../classes';
import type { ClassFeature } from '../classes';
import { getSpell } from '../spells';

function valueAt(amount: RiderAmount, level: number): string | number | undefined {
  if (amount.kind === 'class-level') return level;
  if (amount.kind === 'proficiency-bonus' || amount.kind === 'note') return undefined;
  let found: string | number | undefined;
  for (const [from, value] of amount.byLevel as ReadonlyArray<readonly [number, string | number]>) {
    if (level >= from) found = value;
  }
  return found;
}

describe('DAMAGE_RIDERS golden (O34)', () => {
  it('has unique ids and a citation each', () => {
    expect(new Set(DAMAGE_RIDERS.map((r) => r.id)).size).toBe(DAMAGE_RIDERS.length);
    for (const r of DAMAGE_RIDERS) expect(r.cite).toMatch(/^PHB pp?\. \d+/);
  });

  it.each(DAMAGE_RIDERS.filter((r) => r.classId).map((r) => [r.id, r] as const))(
    '%s names a real class feature at the first table level',
    (_id, rider) => {
      const data = getClass(rider.classId!);
      expect(data).toBeDefined();
      const all: ClassFeature[] = [...data!.features, ...data!.subclasses.flatMap((s) => s.features)];
      const feature = all.find((f) => f.name === rider.featureName);
      expect(feature).toBeDefined();
      if (rider.amount.kind === 'dice' || rider.amount.kind === 'flat') {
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

  // PHB Rogue Features table (L5907-5930) and Barbarian Features table (L2451-2473).
  it('Sneak Attack dice follow the Rogue Features table', () => {
    const rider = DAMAGE_RIDERS.find((r) => r.id === 'rogue/sneak-attack')!;
    const expected = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10];
    expected.forEach((n, i) => expect(valueAt(rider.amount, i + 1)).toBe(`${n}d6`));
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

describe('species riders (G3)', () => {
  const byId = (id: string) => DAMAGE_RIDERS.find((r) => r.id === id)!;
  it('Goliath riders match PHB 2024 Giant Ancestry (L8190-8194) and share the one tracker', () => {
    expect(valueAt(byId('species/goliath/fire-s-burn').amount, 1)).toBe('1d10');
    expect(byId('species/goliath/fire-s-burn').damageType).toBe('Fire');
    expect(valueAt(byId('species/goliath/frost-s-chill').amount, 1)).toBe('1d6');
    expect(byId('species/goliath/frost-s-chill').damageType).toBe('Cold');
    expect(byId('species/goliath/hill-s-tumble').amount.kind).toBe('note');
    for (const id of ['fire-s-burn', 'frost-s-chill', 'hill-s-tumble']) {
      expect(byId(`species/goliath/${id}`).spends).toEqual({ resourceId: 'species-trait.giant-ancestry', amount: 1, name: 'Giant Ancestry' });
    }
  });
  it('Celestial Revelation riders are free (the use is spent on transforming) and once per turn', () => {
    const forms = DAMAGE_RIDERS.filter((r) => r.id.startsWith('species/aasimar/'));
    expect(forms.map((r) => r.damageType).sort()).toEqual(['Necrotic', 'Radiant', 'Radiant']);
    for (const r of forms) {
      expect(r.spends).toBeUndefined();
      expect(r.oncePerTurn).toBe(true);
      expect(r.amount.kind).toBe('proficiency-bonus');
    }
  });
});