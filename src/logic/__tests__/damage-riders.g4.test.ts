import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { ClassId, SubclassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { addEffect } from '../combat-effects';
import { characterResources, spendResource } from '../resources';
import { startFeatureEffect } from '../feature-active';
import { riderOptions, riderRollText, rollWeaponDamageWithRiders } from '../damage-riders';
import type { RiderContext } from '../damage-riders';
import type { WeaponDamage } from '../attacks';

// G4 class and feat riders. Rules: PHB 2024, Docs/PlayersHandbook.md (lines cited in data/damage-riders.ts).
const weapon: RiderContext = { attack: 'weapon' };
const unarmed: RiderContext = { attack: 'unarmed' };
const strWeapon: RiderContext = { attack: 'weapon', strength: true };
const strUnarmed: RiderContext = { attack: 'unarmed', strength: true };

function make(classId: ClassId, level: number, subclassId?: SubclassId, extra: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: classId, level, ...(subclassId ? { subclassId } : {}) }],
    ...extra,
  };
}
const withAbilities = (c: Character, abilities: Partial<Character['abilities']>): Character => ({ ...c, abilities: { ...c.abilities, ...abilities } });
const ids = (c: Character, ctx: RiderContext = weapon) => riderOptions(c, ctx).map((o) => o.rider.id);
const find = (c: Character, id: string, ctx: RiderContext = weapon) => riderOptions(c, ctx).find((o) => o.rider.id === id);
const sword: WeaponDamage = { dice: '1d8', flat: 3, breakdown: { total: 3, components: [{ label: 'Str mod', value: 3 }] }, damageType: 'slashing' };
const maxRng = () => 0.999;

describe('Fey Wanderer Dreadful Strikes (PHB L5712)', () => {
  it('1d4 Psychic at Ranger level 3, 1d6 at level 11, once per turn, weapon attacks only', () => {
    expect(find(make('ranger', 3, 'feyWanderer'), 'ranger/dreadful-strikes')).toMatchObject({ dice: '1d4', text: '+1d4 Dreadful Strikes' });
    expect(find(make('ranger', 10, 'feyWanderer'), 'ranger/dreadful-strikes')!.dice).toBe('1d4');
    const l11 = find(make('ranger', 11, 'feyWanderer'), 'ranger/dreadful-strikes')!;
    expect(l11.dice).toBe('1d6');
    expect(l11.rider.oncePerTurn).toBe(true);
    expect(l11.rider.damageType).toBe('Psychic');
    expect(l11.spend).toBeUndefined();
    expect(find(make('ranger', 11, 'feyWanderer'), 'ranger/dreadful-strikes', unarmed)).toBeUndefined();
  });
  it('is absent for another Ranger subclass and before the feature is reached', () => {
    expect(ids(make('ranger', 11, 'hunter'))).not.toContain('ranger/dreadful-strikes');
    expect(ids(make('ranger', 2))).toEqual([]);
  });
});

describe('Gloom Stalker Dreadful Strike (PHB L5775, L5807)', () => {
  const stalker = (level: number, wis = 14) => withAbilities(make('ranger', level, 'gloomStalker'), { wis });
  it('2d6 Psychic, 2d8 at level 11, once per turn', () => {
    expect(find(stalker(3), 'ranger/dreadful-strike')!.dice).toBe('2d6');
    expect(find(stalker(10), 'ranger/dreadful-strike')!.dice).toBe('2d6');
    expect(find(stalker(11), 'ranger/dreadful-strike')!.dice).toBe('2d8');
    expect(find(stalker(3), 'ranger/dreadful-strike')!.rider.oncePerTurn).toBe(true);
  });
  it('spends one of the Wisdom-modifier uses and explains an empty pool', () => {
    const c = stalker(3, 14); // Wis +2 = 2 uses
    const o = find(c, 'ranger/dreadful-strike')!;
    expect(o.spend).toMatchObject({ resourceId: 'ranger.dread-ambusher', amount: 1, remaining: 2, max: 2 });
    const spent = spendResource(spendResource(c, 'ranger.dread-ambusher'), 'ranger.dread-ambusher');
    expect(find(spent, 'ranger/dreadful-strike')!.spend!.emptyReason).toContain('No Dreadful Strike uses left');
    // Minimum of one use with a low Wisdom.
    expect(find(stalker(3, 8), 'ranger/dreadful-strike')!.spend!.max).toBe(1);
  });
});

describe('Barbarian riders that need Rage (PHB L2645, L2563)', () => {
  const raging = (c: Character) => startFeatureEffect(c, 'barbarian/rage', 'r1').character;
  it('Divine Fury is 1d6 plus half the Barbarian level (rounded down) with every part in the breakdown', () => {
    const c = raging(make('barbarian', 5, 'zealot'));
    const o = find(c, 'barbarian/divine-fury')!;
    expect(o).toMatchObject({ dice: '1d6', flat: 2, text: '+1d6+2 Divine Fury', disabledReason: undefined });
    expect(o.amountNote).toBe('1d6 + 2 (half of Barbarian level 5, rounded down)');
    expect(find(raging(make('barbarian', 3, 'zealot')), 'barbarian/divine-fury')!.flat).toBe(1);
    expect(find(raging(make('barbarian', 20, 'zealot')), 'barbarian/divine-fury')!.flat).toBe(10);
    const rolled = rollWeaponDamageWithRiders('Sword', sword, false, [o], maxRng);
    expect(rolled.breakdown.components.map((x) => x.label)).toContain('Divine Fury half of Barbarian level 5, rounded down');
    expect(rolled.total).toBe(8 + 3 + 6 + 2);
    // A Critical Hit doubles the die, not the flat part.
    expect(rollWeaponDamageWithRiders('Sword', sword, true, [o], maxRng).total).toBe(16 + 3 + 12 + 2);
    expect(find(raging(make('barbarian', 3, 'zealot')), 'barbarian/divine-fury', unarmed)).toBeDefined();
  });
  it('Divine Fury and Frenzy wait for Rage and are once per turn', () => {
    const z = find(make('barbarian', 5, 'zealot'), 'barbarian/divine-fury')!;
    expect(z.disabledReason).toBe('Start Rage first.');
    expect(z.rider.oncePerTurn).toBe(true);
    expect(find(make('barbarian', 5, 'berserker'), 'barbarian/frenzy', strWeapon)!.disabledReason).toBe('Start Rage first.');
  });
  it('Frenzy rolls Rage Damage bonus d6s: 2, 3 and 4 by Barbarian level', () => {
    const at = (level: number) => find(startFeatureEffect(make('barbarian', level, 'berserker'), 'barbarian/rage', 'r1').character, 'barbarian/frenzy', strWeapon)!;
    expect(at(3)).toMatchObject({ dice: '2d6', flat: 0, disabledReason: undefined });
    expect(at(8).dice).toBe('2d6');
    expect(at(9).dice).toBe('3d6');
    expect(at(15).dice).toBe('3d6');
    expect(at(16).dice).toBe('4d6');
    expect(at(9).amountNote).toBe('Rage Damage bonus +3 = 3d6 (Barbarian level 9)');
  });
  it('is absent for another subclass', () => {
    expect(ids(make('barbarian', 9, 'wildHeart'))).not.toContain('barbarian/frenzy');
    expect(ids(make('barbarian', 9, 'berserker'))).not.toContain('barbarian/divine-fury');
  });
});

describe('Berserker Frenzy (PHB 2024 Barbarian, Path of the Berserker, Level 3)', () => {
  const raging = (level: number, sub: SubclassId = 'berserker') => startFeatureEffect(make('barbarian', level, sub), 'barbarian/rage', 'r1').character;
  it('is d6s, one per point of Rage Damage bonus (+2 to level 8, +3 to 15, +4 from 16), never the Barbarian level', () => {
    for (const [level, n] of [[3, 2], [8, 2], [9, 3], [15, 3], [16, 4], [20, 4]] as const) {
      const o = find(raging(level), 'barbarian/frenzy', strWeapon)!;
      expect(o.dice).toBe(`${n}d6`);
      expect(o.amountNote).toBe(`Rage Damage bonus +${n} = ${n}d6 (Barbarian level ${level})`);
    }
  });
  it('is offered only to a Berserker of level 3+ with Rage active', () => {
    expect(ids(raging(2), strWeapon)).not.toContain('barbarian/frenzy');
    expect(find(make('barbarian', 5, 'berserker'), 'barbarian/frenzy', strWeapon)!.disabledReason).toBe('Start Rage first.');
    expect(find(raging(5), 'barbarian/frenzy', strWeapon)!.disabledReason).toBeUndefined();
    expect(ids(raging(5, 'wildHeart'), strWeapon)).not.toContain('barbarian/frenzy');
  });
  it('says Reckless Attack is required, since the app does not track it', () => {
    expect(find(raging(5), 'barbarian/frenzy', strWeapon)!.rider.condition).toContain('Reckless Attack');
  });
  it('needs a Strength-based attack: not Dexterity, not unknown, not a Beast form', () => {
    expect(ids(raging(5), weapon)).not.toContain('barbarian/frenzy');
    expect(ids(raging(5), { attack: 'weapon', strength: false })).not.toContain('barbarian/frenzy');
    expect(ids(raging(5), unarmed)).not.toContain('barbarian/frenzy');
    expect(ids(raging(5), { attack: 'beast', strength: true })).not.toContain('barbarian/frenzy');
    expect(riderOptions(raging(5)).map((o) => o.rider.id)).not.toContain('barbarian/frenzy');
  });
  it('works with a Strength Unarmed Strike and is once per turn', () => {
    const o = find(raging(5), 'barbarian/frenzy', strUnarmed)!;
    expect(o.dice).toBe('2d6');
    expect(o.rider.oncePerTurn).toBe(true);
    expect(o.rider.damageType).toBe("the weapon's or Unarmed Strike's type");
  });
  it('doubles the dice on a Critical Hit and names the Rage Damage source in the breakdown', () => {
    const o = find(raging(9), 'barbarian/frenzy', strWeapon)!;
    expect(rollWeaponDamageWithRiders('Sword', sword, false, [o], maxRng).total).toBe(8 + 3 + 18);
    expect(rollWeaponDamageWithRiders('Sword', sword, true, [o], maxRng).total).toBe(16 + 3 + 36);
    expect(riderRollText('1d8+3 slashing', [o], true)).toBe('1d8+3 slashing + 6d6 Frenzy');
  });
});describe('Great Weapon Master (PHB L8722)', () => {
  const gwm = (): Character => make('fighter', 5, undefined, { advancement: { feats: [{ featId: 'great-weapon-master', level: 4 }] } as Character['advancement'] });
  it('adds the Proficiency Bonus on a Heavy weapon and names it in the breakdown', () => {
    const heavy = find(gwm(), 'feat/great-weapon-master', { attack: 'weapon', heavy: true })!;
    expect(heavy).toMatchObject({ flat: 3, dice: '', flatLabel: 'Proficiency Bonus (level 5)', text: '+3 Great Weapon Master' });
    expect(heavy.rider.oncePerTurn).toBe(false);
    const rolled = rollWeaponDamageWithRiders('Greataxe', sword, true, [heavy], maxRng);
    expect(rolled.breakdown.components.map((x) => x.label)).toContain('Great Weapon Master Proficiency Bonus (level 5)');
    expect(rolled.total).toBe(16 + 3 + 3);
  });
  it('is absent without the feat, on a weapon without the Heavy property and on an Unarmed Strike', () => {
    expect(find(gwm(), 'feat/great-weapon-master', weapon)).toBeUndefined();
    expect(find(gwm(), 'feat/great-weapon-master', unarmed)).toBeUndefined();
    expect(find(make('fighter', 5), 'feat/great-weapon-master', { attack: 'weapon', heavy: true })).toBeUndefined();
  });
});

describe('Psi Warrior Psionic Strike (PHB L4441, table L4426)', () => {
  const psi = (level: number, int = 16) => withAbilities(make('fighter', level, 'psiWarrior'), { int });
  it('spends a Psionic Energy Die and adds the Intelligence modifier; die size follows the Fighter level', () => {
    const o = find(psi(3), 'fighter/psionic-strike')!;
    expect(o).toMatchObject({ dice: '1d6', flat: 3, text: '+1d6+3 Psionic Strike' });
    expect(o.rider.damageType).toBe('Force');
    expect(o.rider.oncePerTurn).toBe(true);
    expect(o.spend).toMatchObject({ resourceId: 'fighter.psionic-energy-dice', amount: 1, remaining: 4, max: 4 });
    expect(o.amountNote).toBe('Psionic Energy die 1d6 (Fighter level 3) +3 (Intelligence modifier)');
    expect(find(psi(5), 'fighter/psionic-strike')!.dice).toBe('1d8');
    expect(find(psi(9), 'fighter/psionic-strike')!.dice).toBe('1d8');
    expect(find(psi(11), 'fighter/psionic-strike')!.dice).toBe('1d10');
    expect(find(psi(17), 'fighter/psionic-strike')!.dice).toBe('1d12');
  });
  it('shows a zero Intelligence modifier in the breakdown', () => {
    const o = find(psi(3, 10), 'fighter/psionic-strike')!;
    const rolled = rollWeaponDamageWithRiders('Sword', sword, false, [o], maxRng);
    expect(rolled.breakdown.components.map((x) => `${x.label}=${x.value}`)).toContain('Psionic Strike Intelligence modifier=0');
  });
  it('is absent for other Fighters and for an Unarmed Strike (weapon hits only)', () => {
    expect(ids(make('fighter', 5, 'champion'))).toEqual([]);
    expect(find(psi(3), 'fighter/psionic-strike', unarmed)).toBeUndefined();
  });
});

describe('Monk Hand of Harm and Empowered Strikes (PHB L4683, L4775)', () => {
  const mercy = (level: number, wis = 16) => withAbilities(make('monk', level, 'mercy'), { wis });
  it('Hand of Harm is the Martial Arts die plus Wisdom, spends a Focus Point, once per turn, Unarmed only', () => {
    const o = find(mercy(3), 'monk/hand-of-harm', unarmed)!;
    expect(o).toMatchObject({ dice: '1d6', flat: 3, text: '+1d6+3 Hand of Harm' });
    expect(o.rider.damageType).toBe('Necrotic');
    expect(o.rider.oncePerTurn).toBe(true);
    expect(o.spend).toMatchObject({ resourceId: 'monk.focus-points', amount: 1, remaining: 3, max: 3 });
    expect(o.amountNote).toBe('Martial Arts die 1d6 (Monk level 3) +3 (Wisdom modifier)');
    expect(find(mercy(5), 'monk/hand-of-harm', unarmed)!.dice).toBe('1d8');
    expect(find(mercy(11), 'monk/hand-of-harm', unarmed)!.dice).toBe('1d10');
    expect(find(mercy(17), 'monk/hand-of-harm', unarmed)!.dice).toBe('1d12');
    expect(find(mercy(3), 'monk/hand-of-harm', weapon)).toBeUndefined();
  });
  it('Empowered Strikes (Warrior of the Elements, level 17) is one Martial Arts die, free, once per turn', () => {
    const o = find(make('monk', 17, 'elements'), 'monk/empowered-strikes', unarmed)!;
    expect(o).toMatchObject({ dice: '1d12', flat: 0, text: '+1d12 Empowered Strikes' });
    expect(o.spend).toBeUndefined();
    expect(o.rider.oncePerTurn).toBe(true);
  });
  it('the base Monk feature of the same name (level 6) is not mistaken for it, and other subclasses get nothing', () => {
    expect(ids(make('monk', 16, 'elements'), unarmed)).toEqual([]);
    expect(ids(make('monk', 17, 'openHand'), unarmed)).toEqual([]);
    expect(ids(make('monk', 7), unarmed)).toEqual([]);
  });
});

describe("Ranger Foe Slayer (PHB L5472) and Hunter's Mark", () => {
  const marked = (level: number) => addEffect(make('ranger', level), { name: "Hunter's Mark", spellId: 'hunter-s-mark', concentration: true }, 'x1');
  it("the Hunter's Mark die is a d10 at Ranger level 20, a d6 before", () => {
    expect(find(marked(19), 'spell/hunter-s-mark')).toMatchObject({ dice: '1d6' });
    const l20 = find(marked(20), 'spell/hunter-s-mark')!;
    expect(l20).toMatchObject({ dice: '1d10', text: "+1d10 Hunter's Mark" });
    expect(l20.levelNote).toBe('Ranger level 20: Foe Slayer');
  });
  it('a non-Ranger who tracks Hunter\'s Mark keeps the d6', () => {
    const c = addEffect(make('fighter', 20), { name: "Hunter's Mark", spellId: 'hunter-s-mark', concentration: true }, 'x1');
    expect(find(c, 'spell/hunter-s-mark')!.dice).toBe('1d6');
  });
});

describe('Battle Master maneuvers (PHB L4235-4309)', () => {
  const master = (level: number, chosen: string[], extra: Partial<Character> = {}): Character => ({
    ...make('fighter', level, 'battleMaster', extra),
    classChoices: { 'fighter.maneuvers': chosen },
  });
  const m = (c: Character, id: string) => find(c, `fighter/maneuver/${id}`);
  it('offers only the maneuvers the character chose, and only those that add damage', () => {
    const c = master(3, ['disarming-attack', 'trip-attack', 'parry', 'precision-attack']);
    expect(ids(c)).toEqual(['fighter/maneuver/disarming-attack', 'fighter/maneuver/trip-attack']);
    expect(ids(make('fighter', 3, 'battleMaster'))).toEqual([]);
    expect(ids({ ...make('fighter', 3, 'champion'), classChoices: { 'fighter.maneuvers': ['trip-attack'] } })).toEqual([]);
    expect(ids(master(3, ["commanders-strike"]))).toEqual([]);
  });
  it('the die is a d8, a d10 at Fighter level 10 and a d12 at level 18, named with the level', () => {
    const o = m(master(3, ['trip-attack']), 'trip-attack')!;
    expect(o).toMatchObject({ dice: '1d8', flat: 0, text: '+1d8 Trip Attack' });
    expect(o.amountNote).toBe('Superiority die 1d8 (Fighter level 3)');
    expect(m(master(9, ['trip-attack']), 'trip-attack')!.dice).toBe('1d8');
    expect(m(master(10, ['trip-attack']), 'trip-attack')!.dice).toBe('1d10');
    expect(m(master(18, ['trip-attack']), 'trip-attack')!.amountNote).toBe('Superiority die 1d12 (Fighter level 18)');
  });
  it('spends one Superiority Die from the pool (4 at level 3, 5 at level 7)', () => {
    expect(m(master(3, ['trip-attack']), 'trip-attack')!.spend).toMatchObject({ resourceId: 'fighter.superiority-dice', amount: 1, remaining: 4, max: 4 });
    expect(m(master(7, ['trip-attack']), 'trip-attack')!.spend!.max).toBe(5);
    let c = master(3, ['trip-attack']);
    for (let i = 0; i < 4; i++) c = spendResource(c, 'fighter.superiority-dice');
    expect(characterResources(c).find((r) => r.id === 'fighter.superiority-dice')!.remaining).toBe(0);
    expect(m(c, 'trip-attack')!.spend!.emptyReason).toContain('No Superiority Dice uses left');
  });
  it('shows the save DC (8 + the higher of Strength and Dexterity + Proficiency Bonus) for maneuvers that force a save', () => {
    const c = withAbilities(master(3, ['disarming-attack', 'goading-attack', 'distracting-strike']), { str: 10, dex: 16 });
    const o = m(c, 'disarming-attack')!;
    expect(o.extra!.value).toBe(8 + 3 + 2);
    expect(o.extra!.breakdown.components.map((x) => `${x.label}=${x.value}`)).toEqual([
      'Base=8',
      'Dexterity modifier (the higher of Strength and Dexterity)=3',
      'Proficiency Bonus=2',
    ]);
    expect(o.extra!.text).toContain('Strength saving throw');
    expect(m(c, 'goading-attack')!.extra!.text).toContain('Wisdom saving throw');
    expect(m(c, 'distracting-strike')!.extra).toBeUndefined();
    expect(o.effectNote).toContain('Strength saving throw');
  });
  it('the die is added to the damage and doubled on a Critical Hit like other dice', () => {
    const o = m(master(3, ['trip-attack']), 'trip-attack')!;
    expect(rollWeaponDamageWithRiders('Sword', sword, false, [o], maxRng).total).toBe(8 + 3 + 8);
    expect(rollWeaponDamageWithRiders('Sword', sword, true, [o], maxRng).total).toBe(16 + 3 + 16);
  });
  it('Sweeping Attack is rolled for a second creature and stays out of the total', () => {
    const o = m(master(3, ['sweeping-attack']), 'sweeping-attack')!;
    expect(o.separate).toBe(true);
    const rolled = rollWeaponDamageWithRiders('Sword', sword, true, [o], maxRng);
    expect(rolled.total).toBe(16 + 3);
    expect(rolled.separate).toHaveLength(1);
    expect(rolled.separate[0]!.total).toBe(8); // not doubled by the attack's Critical Hit
    expect(rolled.detail).toContain('second creature');
    expect(riderRollText('2d8+3 slashing', [o], true)).toBe('2d8+3 slashing, and 1d8 Sweeping Attack for a second creature');
  });
  it('all maneuvers share one group so only one can be used per attack', () => {
    const c = master(3, ['trip-attack', 'goading-attack']);
    expect(new Set(riderOptions(c, weapon).map((o) => o.rider.group))).toEqual(new Set(['maneuver']));
  });
});

describe('Warlock Lifedrinker (PHB L7008)', () => {
  const warlock = (invocations: string[]): Character => ({ ...make('warlock', 9), classChoices: { 'warlock.invocations': invocations } });
  it('is 1d6 on a pact weapon hit, once per turn, and free', () => {
    const o = find(warlock(['pact-of-the-blade', 'lifedrinker']), 'warlock/lifedrinker', { attack: 'weapon', pactWeapon: true })!;
    expect(o).toMatchObject({ dice: '1d6', text: '+1d6 Lifedrinker' });
    expect(o.rider.oncePerTurn).toBe(true);
    expect(o.spend).toBeUndefined();
    expect(o.effectNote).toContain('Hit Point Dice');
  });
  it('is absent on another weapon, on Unarmed Strikes, and without the invocation', () => {
    expect(find(warlock(['lifedrinker']), 'warlock/lifedrinker', weapon)).toBeUndefined();
    expect(find(warlock(['lifedrinker']), 'warlock/lifedrinker', unarmed)).toBeUndefined();
    expect(find(warlock(['pact-of-the-blade']), 'warlock/lifedrinker', { attack: 'weapon', pactWeapon: true })).toBeUndefined();
  });
});

describe('riders without an attack context', () => {
  it('keeps the older riders and hides the ones that need to know the attack', () => {
    const c = make('rogue', 5);
    expect(riderOptions(c).map((o) => o.rider.id)).toEqual(['rogue/sneak-attack']);
    expect(riderOptions(make('ranger', 3, 'feyWanderer'))).toEqual([]);
  });
});
