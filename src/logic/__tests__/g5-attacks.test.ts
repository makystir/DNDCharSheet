/**
 * Attack entries audit, group G5: Soulknife Psychic Blades (PHB 2024 Rogue, Soulknife, L6139-6151), Extra Attack
 * line (Fighter L4187-4217, Barbarian L2501, Bard College of Valor L3095, Monk L4607, Paladin L4934, Ranger L5430,
 * "Multiclassing: Extra Attack" L2112-2116), College of Dance Bardic Damage (L2995-2997) and the Unarmed Strike
 * decisions A6 (0 floor is an app convention) and A7 (largest die).
 */
import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
import { characterUnarmedStrike, unarmedStrike } from '../attacks';
import { bardicInspirationDieSize } from '../attack-effects';
import { extraAttackSummary } from '../extra-attack';
import { psychicBladeProfiles } from '../psychic-blades';

type Abilities = Character['abilities'];
const STR_HIGH: Abilities = { str: 16, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const DEX_HIGH: Abilities = { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 };

function make(classes: NonNullable<Character['classes']>, abilities: Abilities, extra: Partial<Character> = {}): Character {
  const level = classes.reduce((n, c) => n + c.level, 0);
  return { ...BLANK_CHARACTER, level, abilities, classes, inventory: [], equipped: {}, ...extra } as Character;
}
const withFeat = (c: Character, featId: string): Character => ({
  ...c,
  advancement: { ...c.advancement, feats: [...(c.advancement?.feats ?? []), { featId, level: 0 } as FeatSelection] },
});
const soulknife = (abilities: Abilities, level = 3) =>
  make([{ id: 'rogue', level, subclassId: 'soulknife' }], abilities);

describe('Soulknife Psychic Blades', () => {
  it('is absent for a non-Soulknife and for a Soulknife below level 3', () => {
    expect(psychicBladeProfiles(make([{ id: 'rogue', level: 3, subclassId: 'thief' }], DEX_HIGH))).toEqual([]);
    expect(psychicBladeProfiles(make([{ id: 'fighter', level: 3 }], DEX_HIGH))).toEqual([]);
    expect(psychicBladeProfiles(make([{ id: 'rogue', level: 2 }], DEX_HIGH))).toEqual([]);
  });

  it('gives a 1d6 blade and a 1d4 Bonus Action blade, Psychic, with Dexterity when it is higher', () => {
    const [blade, bonus] = psychicBladeProfiles(soulknife(DEX_HIGH));
    // Dex +3, Proficiency +2 at level 3.
    expect(blade.attack.breakdown.total).toBe(5);
    expect(blade.attack.breakdown.components.map((c) => [c.label, c.value])).toEqual([
      ['Dexterity mod', 3],
      ['Proficiency', 2],
      ['Magic / other', 0],
    ]);
    expect(blade.damage.dice).toBe('1d6');
    expect(blade.damage.flat).toBe(3);
    expect(blade.damage.damageType).toBe('psychic');
    expect(blade.damage.breakdown.components.map((c) => [c.label, c.value])).toEqual([
      ['Dexterity mod', 3],
      ['Magic / other', 0],
    ]);
    expect(bonus.name).toBe('Psychic Blade (Bonus Action)');
    expect(bonus.damage.dice).toBe('1d4');
    expect(bonus.damage.flat).toBe(3);
    expect(bonus.damage.damageType).toBe('psychic');
  });

  it('uses Strength when it is higher (Finesse)', () => {
    const [blade] = psychicBladeProfiles(soulknife(STR_HIGH));
    expect(blade.attack.breakdown.components[0]).toEqual({ label: 'Strength mod', value: 3 });
    expect(blade.damage.breakdown.components[0]).toEqual({ label: 'Strength mod', value: 3 });
  });

  it('takes the ability choice for the attack and the same modifier for the damage', () => {
    const [blade] = psychicBladeProfiles(soulknife({ ...DEX_HIGH, str: 12 }), 'str');
    expect(blade.attack.breakdown.components[0]).toEqual({ label: 'Strength mod', value: 1 });
    expect(blade.damage.flat).toBe(1);
  });

  it('is Finesse and Thrown 60/120 with the Vex mastery', () => {
    const [blade] = psychicBladeProfiles(soulknife(DEX_HIGH));
    expect(blade.weapon.properties).toEqual(['finesse', 'thrown']);
    expect([blade.weapon.normalRange, blade.weapon.longRange]).toEqual([60, 120]);
    expect(blade.weapon.mastery).toBe('vex');
  });

  it('scales the Proficiency Bonus with level', () => {
    const [blade] = psychicBladeProfiles(soulknife(DEX_HIGH, 9));
    expect(blade.attack.breakdown.components[1]).toEqual({ label: 'Proficiency', value: 4 });
  });
});

describe('Extra Attack line', () => {
  const attacksOf = (c: Character) => extraAttackSummary(c)?.attacks;

  it('is absent without a feature', () => {
    expect(extraAttackSummary(make([{ id: 'wizard', level: 9 }], STR_HIGH))).toBeUndefined();
    expect(extraAttackSummary(make([{ id: 'fighter', level: 4 }], STR_HIGH))).toBeUndefined();
  });

  it.each([
    ['barbarian'],
    ['paladin'],
    ['ranger'],
    ['monk'],
  ])('%s gets 2 attacks at level 5', (id) => {
    expect(extraAttackSummary(make([{ id: id as 'barbarian', level: 4 }], STR_HIGH))).toBeUndefined();
    const summary = extraAttackSummary(make([{ id: id as 'barbarian', level: 5 }], STR_HIGH))!;
    expect(summary.attacks).toBe(2);
    expect(summary.breakdown.components.map((c) => c.value)).toEqual([1, 1]);
    expect(summary.breakdown.total).toBe(2);
  });

  it('Fighter gets 2, 3 and 4 attacks at levels 5, 11 and 20', () => {
    expect(attacksOf(make([{ id: 'fighter', level: 5 }], STR_HIGH))).toBe(2);
    expect(attacksOf(make([{ id: 'fighter', level: 10 }], STR_HIGH))).toBe(2);
    expect(attacksOf(make([{ id: 'fighter', level: 11 }], STR_HIGH))).toBe(3);
    expect(attacksOf(make([{ id: 'fighter', level: 19 }], STR_HIGH))).toBe(3);
    const top = extraAttackSummary(make([{ id: 'fighter', level: 20 }], STR_HIGH))!;
    expect(top.attacks).toBe(4);
    expect(top.breakdown.components).toEqual([
      { label: 'Attack action', value: 1 },
      { label: 'Fighter: Three Extra Attacks', value: 3 },
    ]);
  });

  it('Bard College of Valor gets 2 attacks at level 6, other Bards none', () => {
    expect(attacksOf(make([{ id: 'bard', level: 5, subclassId: 'valor' }], STR_HIGH))).toBeUndefined();
    const valor = extraAttackSummary(make([{ id: 'bard', level: 6, subclassId: 'valor' }], STR_HIGH))!;
    expect(valor.attacks).toBe(2);
    expect(valor.sources[0].label).toBe('College of Valor: Extra Attack');
    expect(extraAttackSummary(make([{ id: 'bard', level: 6, subclassId: 'lore' }], STR_HIGH))).toBeUndefined();
  });

  it('does not stack across classes (PHB Multiclassing: Extra Attack)', () => {
    const summary = extraAttackSummary(make([{ id: 'fighter', level: 5 }, { id: 'paladin', level: 5 }], STR_HIGH))!;
    expect(summary.attacks).toBe(2);
    expect(summary.breakdown.total).toBe(2);
    expect(summary.breakdown.components.map((c) => c.value)).toEqual([1, 1, 0]);
    expect(summary.breakdown.components[2].label).toMatch(/does not stack/);
  });

  it('lets the Fighter Two Extra Attacks feature beat a second class', () => {
    const summary = extraAttackSummary(make([{ id: 'fighter', level: 11 }, { id: 'monk', level: 5 }], STR_HIGH))!;
    expect(summary.attacks).toBe(3);
  });

  it('shows Thirsting Blade for the pact weapon only, and nothing extra on top of class Extra Attack', () => {
    const base = { classChoices: { 'warlock.invocations': ['pact-of-the-blade', 'thirsting-blade'] } };
    const warlock = extraAttackSummary(make([{ id: 'warlock', level: 5 }], STR_HIGH, base))!;
    expect(warlock.attacks).toBe(1);
    expect(warlock.pactWeaponAttacks).toBe(2);
    const multi = extraAttackSummary(make([{ id: 'warlock', level: 5 }, { id: 'fighter', level: 5 }], STR_HIGH, base))!;
    expect(multi.attacks).toBe(2);
    expect(multi.pactWeaponAttacks).toBeUndefined();
  });
});

describe('College of Dance Bardic Damage', () => {
  const dance = (level: number, abilities: Abilities = DEX_HIGH) =>
    make([{ id: 'bard', level, subclassId: 'dance' }], abilities);

  it('uses the Bardic Inspiration die for the Bard level (d6, d8 at 5, d10 at 10, d12 at 15)', () => {
    expect(bardicInspirationDieSize(4)).toBe(6);
    expect(bardicInspirationDieSize(5)).toBe(8);
    expect(bardicInspirationDieSize(9)).toBe(8);
    expect(bardicInspirationDieSize(10)).toBe(10);
    expect(bardicInspirationDieSize(14)).toBe(10);
    expect(bardicInspirationDieSize(15)).toBe(12);
    expect(characterUnarmedStrike(dance(3)).dice).toBe('1d6');
    expect(characterUnarmedStrike(dance(5)).dice).toBe('1d8');
    expect(characterUnarmedStrike(dance(10)).dice).toBe('1d10');
    expect(characterUnarmedStrike(dance(15)).dice).toBe('1d12');
  });

  it('adds the Dexterity modifier and attacks with Dexterity', () => {
    const strike = characterUnarmedStrike(dance(3));
    expect(strike.damage.total).toBe(3);
    expect(strike.damage.components[0]).toEqual({ label: 'Dexterity mod', value: 3 });
    expect(strike.attack.components[0]).toEqual({ label: 'Dexterity mod', value: 3 });
    expect(strike.damage.note).toMatch(/Bardic Damage/);
  });

  it('adds Dexterity to damage even when Strength is higher for the attack', () => {
    const strike = characterUnarmedStrike(dance(3, STR_HIGH));
    expect(strike.attack.components[0]).toEqual({ label: 'Strength mod', value: 3 });
    expect(strike.damage.components[0]).toEqual({ label: 'Dexterity mod', value: 0 });
  });

  it('is off below level 3, without the Dance college, and with armor or a Shield', () => {
    expect(characterUnarmedStrike(make([{ id: 'bard', level: 2 }], DEX_HIGH)).dice).toBeUndefined();
    expect(characterUnarmedStrike(make([{ id: 'bard', level: 5, subclassId: 'lore' }], DEX_HIGH)).dice).toBeUndefined();
    const armored = { ...dance(5), equipped: { armorItemId: 'a' } } as Character;
    expect(characterUnarmedStrike(armored).dice).toBeUndefined();
  });
});

describe('Unarmed Strike: 0 floor (A6) and largest die (A7)', () => {
  it('keeps the damage at 0 for a very weak Strength and says it is an app convention', () => {
    const strike = unarmedStrike({ str: 3 }, 2);
    expect(strike.damage.total).toBe(0);
    expect(strike.damage.components.map((c) => [c.label, c.value])).toEqual([
      ['Base damage', 1],
      ['Strength mod', -4],
      ['Cannot go below 0', 3],
    ]);
    expect(strike.damage.note).toMatch(/app convention/);
  });

  it('does not change the number for normal scores', () => {
    expect(unarmedStrike({ str: 16 }, 2).damage.total).toBe(4);
  });

  it('takes the largest die among Martial Arts, Tavern Brawler, Unarmed Fighting and Bardic Damage', () => {
    expect(unarmedStrike({ str: 10 }, 2, { tavernBrawler: true, unarmedFightingDie: 6 }).dice).toBe('1d6');
    expect(unarmedStrike({ str: 10 }, 2, { tavernBrawler: true, unarmedFightingDie: 8, martialArtsDie: 6 }).dice).toBe('1d8');
    expect(unarmedStrike({ str: 10 }, 2, { martialArtsDie: 6, tavernBrawler: true }).dice).toBe('1d6');
    expect(unarmedStrike({ str: 10, dex: 10 }, 2, { martialArtsDie: 6, bardicDamageDie: 8 }).dice).toBe('1d8');
  });

  it('reports the ability the strike uses: Strength, or Dexterity only when Martial Arts allows it and it is higher', () => {
    expect(unarmedStrike({ str: 14, dex: 18 }, 2).ability).toBe('str');
    expect(unarmedStrike({ str: 14, dex: 18 }, 2, { martialArtsDie: 6 }).ability).toBe('dex');
    expect(unarmedStrike({ str: 18, dex: 14 }, 2, { martialArtsDie: 6 }).ability).toBe('str');
  });
  it('keeps Martial Arts on a tie with Bardic Damage', () => {
    const strike = unarmedStrike({ str: 10, dex: 14 }, 2, { martialArtsDie: 8, bardicDamageDie: 8 });
    expect(strike.damage.note).toMatch(/Martial Arts die/);
  });

  it('adds the Monk, Elements and Grappler notes', () => {
    const monk6 = characterUnarmedStrike(make([{ id: 'monk', level: 6 }], DEX_HIGH));
    expect(monk6.notes?.join(' ')).toMatch(/Force damage/);
    expect(characterUnarmedStrike(make([{ id: 'monk', level: 5 }], DEX_HIGH)).notes).toBeUndefined();
    const elements = characterUnarmedStrike(make([{ id: 'monk', level: 3, subclassId: 'elements' }], DEX_HIGH));
    expect(elements.notes?.join(' ')).toMatch(/Acid, Cold, Fire, Lightning or Thunder/);
    const grappler = characterUnarmedStrike(withFeat(make([{ id: 'fighter', level: 4 }], STR_HIGH), 'grappler'));
    expect(grappler.notes?.join(' ')).toMatch(/Punch and Grab/);
  });
});
