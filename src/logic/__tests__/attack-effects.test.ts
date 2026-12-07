/**
 * FEAT-004 attack and damage effects: Fighting Style feats, Martial Arts, Rage Damage,
 * Tavern Brawler, Unarmed Fighting, Savage Attacker, Stealth note.
 * PHB 2024 pp.51-52 (Rage), 101-102 (Martial Arts), 202 (origin feats), 209-210
 * (Fighting Style feats), 219 (Armor table).
 */
import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection, InventoryItem } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
import { characterUnarmedStrike, weaponAttackProfile } from '../attacks';
import {
  martialArtsDieSize,
  rageDamageForLevel,
  savageAttackerState,
  stealthDisadvantageArmor,
  toggleSavageAttackerUsed,
} from '../attack-effects';
import { characterArmorClassBreakdown } from '../armor-class';

function withFeat(c: Character, featId: string): Character {
  const sel = { featId, level: 0 } as FeatSelection;
  return { ...c, advancement: { ...c.advancement, feats: [...(c.advancement?.feats ?? []), sel] } };
}
function make(classId: string, level: number, abilities: Character['abilities'], items: InventoryItem[] = [], equipped: Character['equipped'] = {}): Character {
  return {
    ...BLANK_CHARACTER,
    level,
    abilities,
    classes: [{ id: classId, level }],
    inventory: items,
    equipped,
  } as Character;
}
const weapon = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'weapon', catalogId, quantity: 1 }) as InventoryItem;
const FIGHTER = { str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 10 };
const raging = (c: Character): Character => ({ ...c, effects: [{ id: 'e1', name: 'Rage', rounds: 100, featureId: 'barbarian/rage' }] });

describe('tables', () => {
  it('Martial Arts die by Monk level (p.102)', () => {
    expect([1, 4, 5, 10, 11, 16, 17, 20].map(martialArtsDieSize)).toEqual([6, 6, 8, 8, 10, 10, 12, 12]);
  });
  it('Rage Damage by Barbarian level (p.52)', () => {
    expect([1, 8, 9, 15, 16, 20].map(rageDamageForLevel)).toEqual([2, 2, 3, 3, 4, 4]);
  });
});

describe('Fighting Style feats', () => {
  it('Archery: longbow +6 for a Fighter with Dex 14, with a labelled row', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [weapon('w', 'longbow')], { weaponItemIds: ['w'] }), 'archery');
    const p = weaponAttackProfile(c, c.inventory![0])!;
    expect(p.attack.breakdown.total).toBe(6);
    expect(p.attack.breakdown.components).toContainEqual({ label: 'Archery (Fighting Style)', value: 2 });
    expect(p.damage.flat).toBe(2);
  });
  it('Archery adds 0 to a melee weapon but keeps the row', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [weapon('w', 'longsword')]), 'archery');
    const p = weaponAttackProfile(c, c.inventory![0])!;
    expect(p.attack.breakdown.components).toContainEqual({ label: 'Archery (Fighting Style)', value: 0 });
    expect(p.attack.breakdown.total).toBe(4);
  });
  it('Dueling: +2 damage with one one-handed melee weapon, 0 with a second weapon or two hands', () => {
    const base = withFeat(make('fighter', 1, FIGHTER, [weapon('w', 'longsword'), weapon('d', 'dagger')], { weaponItemIds: ['w'] }), 'dueling');
    expect(weaponAttackProfile(base, base.inventory![0])!.damage.flat).toBe(4);
    const two = { ...base, equipped: { weaponItemIds: ['w', 'd'] } } as Character;
    expect(weaponAttackProfile(two, two.inventory![0])!.damage.flat).toBe(2);
    expect(weaponAttackProfile(base, base.inventory![0], { twoHanded: true })!.damage.flat).toBe(2);
  });
  it('Thrown Weapon Fighting: +2 when a Thrown weapon is thrown', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [weapon('h', 'handaxe')]), 'thrown-weapon-fighting');
    expect(weaponAttackProfile(c, c.inventory![0], { thrown: true })!.damage.flat).toBe(4);
    expect(weaponAttackProfile(c, c.inventory![0])!.damage.flat).toBe(2);
  });
  it('Great Weapon Fighting adds a note for a two-handed grip', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [weapon('g', 'greatsword')]), 'great-weapon-fighting');
    expect(weaponAttackProfile(c, c.inventory![0])!.damage.breakdown.note).toMatch(/1 or 2/);
  });
  it('Two-Weapon Fighting keeps the modifier on the Light extra attack', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [weapon('s', 'shortsword')]), 'two-weapon-fighting');
    expect(weaponAttackProfile(c, c.inventory![0], { kind: 'light-extra' })!.damage.flat).toBe(2);
    const plain = make('fighter', 1, FIGHTER, [weapon('s', 'shortsword')]);
    expect(weaponAttackProfile(plain, plain.inventory![0], { kind: 'light-extra' })!.damage.flat).toBe(0);
  });
  it('Defense still adds +1 AC in armor (FEAT-003)', () => {
    const c = withFeat(make('fighter', 1, FIGHTER, [{ id: 'a', kind: 'armor', catalogId: 'chain-mail', quantity: 1 } as InventoryItem], { armorItemId: 'a' }), 'defense');
    expect(characterArmorClassBreakdown(c).total).toBe(17);
  });
});

describe('Martial Arts', () => {
  const MONK = { str: 12, dex: 15, con: 13, int: 10, wis: 14, cha: 8 };
  it('Monk Dex 15 Str 12: Unarmed Strike +4, 1d6+2, DC 12', () => {
    const s = characterUnarmedStrike(make('monk', 1, MONK));
    expect(s.attack.total).toBe(4);
    expect(s.dice).toBe('1d6');
    expect(s.damage.total).toBe(2);
    expect(s.grappleDc.total).toBe(12);
    expect(s.shoveDc.total).toBe(12);
    expect(s.attack.components[0].label).toBe('Dexterity mod');
  });
  it('die grows with level', () => {
    expect(characterUnarmedStrike(make('monk', 5, MONK)).dice).toBe('1d8');
  });
  it('armor turns it off: Strength, fixed 1 + Str', () => {
    const c = make('monk', 1, MONK, [{ id: 'a', kind: 'armor', catalogId: 'leather-armor', quantity: 1 } as InventoryItem], { armorItemId: 'a' });
    const s = characterUnarmedStrike(c);
    expect(s.dice).toBeUndefined();
    expect(s.attack.total).toBe(3);
    expect(s.damage.total).toBe(2);
  });
  it('a Monk weapon uses Dex and the Martial Arts die only when it beats the weapon die', () => {
    const c = make('monk', 5, MONK, [weapon('q', 'quarterstaff'), weapon('d', 'dagger')]);
    const q = weaponAttackProfile(c, c.inventory![0])!;
    expect(q.attack.ability).toBe('dex');
    expect(q.damage.dice).toBe('1d8');
    expect(q.damage.flat).toBe(2);
    expect(weaponAttackProfile(c, c.inventory![1])!.damage.dice).toBe('1d8');
  });
});

describe('Rage Damage', () => {
  const BARB = { str: 15, dex: 14, con: 14, int: 8, wis: 10, cha: 10 };
  it('adds +2 at level 1 to Strength weapon damage while raging, 0 otherwise', () => {
    const c = make('barbarian', 1, BARB, [weapon('g', 'greataxe')]);
    expect(weaponAttackProfile(c, c.inventory![0])!.damage.flat).toBe(2);
    const r = raging(c);
    const p = weaponAttackProfile(r, r.inventory![0])!;
    expect(p.damage.flat).toBe(4);
    expect(p.damage.breakdown.components).toContainEqual({ label: 'Rage Damage', value: 2 });
  });
  it('adds to Unarmed Strike and scales to +3 at level 9', () => {
    expect(characterUnarmedStrike(raging(make('barbarian', 1, BARB))).damage.total).toBe(1 + 2 + 2);
    expect(characterUnarmedStrike(raging(make('barbarian', 9, BARB))).damage.total).toBe(1 + 2 + 3);
  });
  it('does not apply to a Dexterity attack', () => {
    const c = raging(make('barbarian', 1, { ...BARB, str: 8, dex: 16 }, [weapon('l', 'longbow')]));
    const p = weaponAttackProfile(c, c.inventory![0])!;
    expect(p.damage.breakdown.components).toContainEqual({ label: 'Rage Damage', value: 0 });
  });
});

describe('Origin feats', () => {
  it('Tavern Brawler: 1d4 + Str Unarmed Strike with a reroll note', () => {
    const c = withFeat(make('fighter', 1, FIGHTER), 'tavern-brawler');
    const s = characterUnarmedStrike(c);
    expect(s.dice).toBe('1d4');
    expect(s.damage.total).toBe(2);
    expect(s.damage.note).toMatch(/reroll a 1/);
  });
  it('Unarmed Fighting: d8 with empty hands, d6 holding a weapon', () => {
    const c = withFeat(make('fighter', 1, FIGHTER), 'unarmed-fighting');
    expect(characterUnarmedStrike(c).dice).toBe('1d8');
    const armed = { ...c, inventory: [weapon('w', 'longsword')], equipped: { weaponItemIds: ['w'] } } as Character;
    expect(characterUnarmedStrike(armed).dice).toBe('1d6');
  });
  it('Savage Attacker: once-per-turn mark toggles and clears on the round tick', () => {
    const c = withFeat(make('fighter', 1, FIGHTER), 'savage-attacker');
    expect(savageAttackerState(c)).toEqual({ held: true, used: false });
    const used = toggleSavageAttackerUsed(c, 'x1');
    expect(savageAttackerState(used).used).toBe(true);
    expect(savageAttackerState(toggleSavageAttackerUsed(used, 'x2')).used).toBe(false);
  });
});

describe('Stealth Disadvantage (PALA-13)', () => {
  it('names the worn armor with Stealth Disadvantage', () => {
    const chain = make('paladin', 1, FIGHTER, [{ id: 'a', kind: 'armor', catalogId: 'chain-mail', quantity: 1 } as InventoryItem], { armorItemId: 'a' });
    expect(stealthDisadvantageArmor(chain)).toBe('Chain Mail');
    const leather = make('paladin', 1, FIGHTER, [{ id: 'a', kind: 'armor', catalogId: 'leather-armor', quantity: 1 } as InventoryItem], { armorItemId: 'a' });
    expect(stealthDisadvantageArmor(leather)).toBeUndefined();
  });
});
