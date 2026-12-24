import { describe, expect, it } from 'vitest';
import { DAMAGE_RIDERS } from '../damage-riders';
import type { RiderAmount } from '../damage-riders';
import { getClass } from '../classes';
import type { ClassFeature } from '../classes';
import { getSpell } from '../spells';
import { getManeuver } from '../maneuvers';

function valueAt(amount: RiderAmount, level: number): string | number | undefined {
  if (amount.kind === 'class-level') return level;
  if (amount.kind !== 'dice' && amount.kind !== 'flat') return undefined;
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

describe('class and feat riders (G4)', () => {
  const byId = (id: string) => DAMAGE_RIDERS.find((r) => r.id === id)!;
  it('a subclass rider names a feature of that subclass at the printed level', () => {
    const subRiders = DAMAGE_RIDERS.filter((r) => r.subclassId);
    expect(subRiders.length).toBeGreaterThanOrEqual(8);
    for (const r of subRiders) {
      const sub = getClass(r.classId!)!.subclasses.find((s) => s.id === r.subclassId);
      expect(sub, r.id).toBeDefined();
      const feature = sub!.features.find((f) => f.name === r.featureName);
      expect(feature, r.id).toBeDefined();
      if (r.amount.kind === 'dice') expect(r.amount.byLevel[0]![0], r.id).toBe(feature!.level);
    }
  });
  it('dice by level match the printed text', () => {
    const at = (id: string, level: number) => valueAt(byId(id).amount, level);
    expect(at('ranger/dreadful-strikes', 3)).toBe('1d4'); // PHB L5712
    expect(at('ranger/dreadful-strikes', 11)).toBe('1d6');
    expect(at('ranger/dreadful-strike', 3)).toBe('2d6'); // PHB L5775
    expect(at('ranger/dreadful-strike', 11)).toBe('2d8'); // PHB L5807
    expect(at('warlock/lifedrinker', 9)).toBe('1d6'); // PHB L7008
  });
  it('once per turn is set where the book says so, and not for Great Weapon Master or maneuvers', () => {
    for (const id of ['ranger/dreadful-strikes', 'ranger/dreadful-strike', 'barbarian/divine-fury', 'barbarian/frenzy', 'fighter/psionic-strike', 'monk/hand-of-harm', 'monk/empowered-strikes', 'warlock/lifedrinker']) {
      expect(byId(id).oncePerTurn, id).toBe(true);
    }
    expect(byId('feat/great-weapon-master').oncePerTurn).toBe(false);
  });
  it('costs name a real tracker', () => {
    expect(byId('ranger/dreadful-strike').spends).toMatchObject({ resourceId: 'ranger.dread-ambusher', amount: 1 });
    expect(byId('fighter/psionic-strike').spends).toMatchObject({ resourceId: 'fighter.psionic-energy-dice', amount: 1 });
    expect(byId('monk/hand-of-harm').spends).toMatchObject({ resourceId: 'monk.focus-points', amount: 1 });
    expect(byId('monk/empowered-strikes').spends).toBeUndefined();
    expect(byId('barbarian/divine-fury').spends).toBeUndefined();
  });
  it('Frenzy and Divine Fury need Rage', () => {
    expect(byId('barbarian/frenzy').requires?.featureId).toBe('barbarian/rage');
    expect(byId('barbarian/divine-fury').requires?.featureId).toBe('barbarian/rage');
  });
  it('maneuver riders cover the maneuvers that add the die to damage, each spends one Superiority Die', () => {
    const m = DAMAGE_RIDERS.filter((r) => r.maneuverId);
    expect(m.map((r) => r.maneuverId).sort()).toEqual([
      'disarming-attack', 'distracting-strike', 'feinting-attack', 'goading-attack', 'lunging-attack', 'maneuvering-attack',
      'menacing-attack', 'pushing-attack', 'riposte', 'sweeping-attack', 'trip-attack',
    ]);
    for (const r of m) {
      expect(getManeuver(r.maneuverId!), r.id).toBeDefined();
      expect(r.spends).toEqual({ resourceId: 'fighter.superiority-dice', amount: 1, name: 'Superiority Dice' });
      expect(r.group).toBe('maneuver');
      // A save DC shows exactly for the maneuvers the catalog gives a saving throw.
      expect(r.formEffect === 'maneuver-save-dc', r.id).toBe(Boolean(getManeuver(r.maneuverId!)!.save));
    }
    expect(DAMAGE_RIDERS.filter((r) => r.separate).map((r) => r.maneuverId)).toEqual(['sweeping-attack']);
  });
  it('Foe Slayer changes the Hunter\'s Mark die to a d10 at Ranger level 20', () => {
    expect(byId('spell/hunter-s-mark').upgrade).toEqual({ classId: 'ranger', featureName: 'Foe Slayer', dice: '1d10' });
  });
});
