/**
 * G4: hand count warning (PHB 2024 Weapons: Two-Handed property; one Shield, one hand) and the
 * Climb and Swim Speeds (PHB 2024 Ranger Roving L6, Aspect of the Wilds, Thief Second-Story Work,
 * Circle of the Sea Aquatic Affinity, Athlete, Gift of the Depths).
 */
import { describe, expect, it } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character, InventoryItem } from '../../types/character';
import { equippedHandCount, handCountWarning } from '../hand-count';
import { movementSpeeds } from '../movement-speeds';
import { speedBreakdown } from '../species';
import { magicInitiateHeld } from '../feat-spell-picks';
import { EQUIPMENT_LIST, getEquipment } from '../../data/equipment';

const w = (id: string, catalogId: string): InventoryItem => ({ id, kind: 'weapon', catalogId, quantity: 1 });
const nameOf = (i: InventoryItem) => i.catalogId ?? i.id;

function holding(weapons: InventoryItem[], equippedWeapons: string[], shield = false): Character {
  const inventory: InventoryItem[] = [...weapons, ...(shield ? [{ id: 'sh', kind: 'armor' as const, catalogId: 'shield', quantity: 1 }] : [])];
  return { ...BLANK_CHARACTER, inventory, equipped: { weaponItemIds: equippedWeapons, shieldItemId: shield ? 'sh' : undefined } } as Character;
}

describe('hand count', () => {
  it('Two-Handed weapon plus Shield needs three hands', () => {
    const c = equippedHandCount(holding([w('g', 'greatsword')], ['g'], true), nameOf);
    expect(c.total).toBe(3);
    expect(c.over).toBe(true);
    expect(handCountWarning(c)).toContain('shield (1) + greatsword (2) = 3 hands');
  });
  it('Two-Handed weapon plus another weapon needs three hands', () => {
    expect(equippedHandCount(holding([w('g', 'greatsword'), w('d', 'dagger')], ['g', 'd']), nameOf).over).toBe(true);
  });
  it('one-handed weapon and Shield, or two Light weapons, fit in two hands', () => {
    expect(equippedHandCount(holding([w('s', 'longsword')], ['s'], true), nameOf).over).toBe(false);
    expect(equippedHandCount(holding([w('a', 'shortsword'), w('b', 'dagger')], ['a', 'b']), nameOf).over).toBe(false);
    expect(handCountWarning(equippedHandCount(holding([], []), nameOf))).toBe('');
  });
  it('three one-handed weapons need three hands', () => {
    expect(equippedHandCount(holding([w('a', 'dagger'), w('b', 'dagger'), w('c', 'dagger')], ['a', 'b', 'c']), nameOf).total).toBe(3);
  });
  it('a custom weapon counts as one hand and an unequipped Two-Handed weapon counts for nothing', () => {
    const custom: InventoryItem = { id: 'x', kind: 'weapon', quantity: 1 };
    expect(equippedHandCount(holding([custom, w('g', 'greatsword')], ['x']), nameOf).total).toBe(1);
  });
});

function build(classes: Array<Record<string, unknown>>, over: Partial<Character> = {}): Character {
  return {
    ...BLANK_CHARACTER,
    level: 6,
    abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 14, cha: 10 },
    classes: classes as never,
    ...over,
  } as Character;
}

describe('Climb and Swim Speeds', () => {
  it('Ranger level 6 has both, equal to Speed (40 ft with the Roving bonus), and level 5 has neither', () => {
    const ranger = movementSpeeds(build([{ id: 'ranger', level: 6, skillChoices: [] }]));
    expect(ranger.map((m) => m.kind)).toEqual(['Climb', 'Swim']);
    expect(ranger.every((m) => m.breakdown.total === 40)).toBe(true);
    expect(ranger[0].breakdown.components.reduce((n, c) => n + c.value, 0)).toBe(40);
    expect(ranger[0].breakdown.note).toContain('Ranger Roving');
    expect(movementSpeeds(build([{ id: 'ranger', level: 5, skillChoices: [] }], { level: 5 }))).toEqual([]);
  });
  it('Heavy armor drops the Roving bonus but keeps both speeds, equal to the lower Speed', () => {
    const c = build([{ id: 'ranger', level: 6, skillChoices: [] }], {
      inventory: [{ id: 'a', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }],
      equipped: { armorItemId: 'a' },
      abilities: { str: 15, dex: 14, con: 14, int: 10, wis: 14, cha: 10 },
    });
    const speeds = movementSpeeds(c);
    expect(speeds).toHaveLength(2);
    expect(speeds[0].breakdown.total).toBe(speedBreakdown(c).total);
  });
  it('follows Speed down, for example with Exhaustion', () => {
    const base = build([{ id: 'ranger', level: 6, skillChoices: [] }]);
    const tired = { ...base, exhaustion: 2 } as Character;
    const m = movementSpeeds(tired);
    expect(m[0].breakdown.total).toBe(speedBreakdown(tired).total);
  });
  it('Aspect of the Wilds gives Climb for Panther and Swim for Salmon only', () => {
    const wild = (aspect: string) =>
      build([{ id: 'barbarian', level: 6, subclassId: 'wildHeart', skillChoices: [] }], { classChoices: { 'barbarian.aspectOfTheWilds': [aspect] } });
    expect(movementSpeeds(wild('panther')).map((m) => m.kind)).toEqual(['Climb']);
    expect(movementSpeeds(wild('salmon')).map((m) => m.kind)).toEqual(['Swim']);
    expect(movementSpeeds(wild('owl'))).toEqual([]);
  });
  it('Thief, Circle of the Sea, Athlete and Gift of the Depths each give one speed; the same speed from two sources is not added', () => {
    expect(movementSpeeds(build([{ id: 'rogue', level: 3, subclassId: 'thief', skillChoices: [] }], { level: 3 })).map((m) => m.kind)).toEqual(['Climb']);
    expect(movementSpeeds(build([{ id: 'druid', level: 6, subclassId: 'sea', skillChoices: [] }])).map((m) => m.kind)).toEqual(['Swim']);
    const gift = build([{ id: 'warlock', level: 5, skillChoices: [] }], { level: 5, classChoices: { 'warlock.invocations': ['gift-of-the-depths'] } });
    expect(movementSpeeds(gift).map((m) => m.kind)).toEqual(['Swim']);
    const both = build([{ id: 'ranger', level: 6, skillChoices: [] }], {
      advancement: { feats: [{ featId: 'athlete', level: 4 }] } as never,
    });
    const climb = movementSpeeds(both).find((m) => m.kind === 'Climb')!;
    expect(climb.sources).toEqual(['Ranger Roving', 'Athlete feat']);
    expect(climb.breakdown.total).toBe(40);
  });
  it('a character with no such feature has no special speeds, and Barbarian Fast Movement adds none', () => {
    expect(movementSpeeds(build([{ id: 'fighter', level: 6, skillChoices: [] }]))).toEqual([]);
    expect(movementSpeeds(build([{ id: 'barbarian', level: 6, subclassId: 'berserker', skillChoices: [] }]))).toEqual([]);
  });
});

describe('Magic Initiate list for the Spell Change note', () => {
  it('lists a background Magic Initiate and ignores other feats', () => {
    const c = build([{ id: 'fighter', level: 3, skillChoices: [] }], {
      advancement: { feats: [{ featId: 'magic-initiate-cleric', level: 0 }, { featId: 'alert', level: 0 }] } as never,
    });
    expect(magicInitiateHeld(c)).toEqual([{ featId: 'magic-initiate-cleric', featName: 'Magic Initiate (Cleric)', level: 0 }]);
  });
});

describe('Adventuring Gear added in G4', () => {
  const rows: Array<[string, string, number, number]> = [
    ['barrel', 'Barrel', 70, 2], ['basket', 'Basket', 2, 0.4], ['bell', 'Bell', 0, 1], ['block-and-tackle', 'Block and Tackle', 5, 1],
    ['bottle-glass', 'Bottle, Glass', 2, 2], ['bucket', 'Bucket', 2, 0.05], ['case-map-or-scroll', 'Case, Map or Scroll', 1, 1],
    ['chain', 'Chain', 10, 5], ['chest', 'Chest', 25, 5], ['climbers-kit', "Climber's Kit", 12, 25], ['flask', 'Flask', 1, 0.02],
    ['hunting-trap', 'Hunting Trap', 25, 5], ['ink', 'Ink', 0, 10], ['ink-pen', 'Ink Pen', 0, 0.02], ['jug', 'Jug', 4, 0.02],
    ['ladder', 'Ladder', 25, 0.1], ['lock', 'Lock', 1, 10], ['magnifying-glass', 'Magnifying Glass', 0, 100], ['map', 'Map', 0, 1],
    ['net', 'Net', 3, 1], ['paper', 'Paper', 0, 0.2], ['poison-basic', 'Poison, Basic', 0, 100], ['pole', 'Pole', 7, 0.05],
    ['ram-portable', 'Ram, Portable', 35, 4], ['sack', 'Sack', 0.5, 0.01], ['signal-whistle', 'Signal Whistle', 0, 0.05],
    ['spell-scroll-cantrip', 'Spell Scroll (Cantrip)', 0, 30], ['spell-scroll-level-1', 'Spell Scroll (Level 1)', 0, 50],
    ['spikes-iron', 'Spikes, Iron', 5, 1], ['spyglass', 'Spyglass', 1, 1000], ['string', 'String', 0, 0.1], ['vial', 'Vial', 0, 1],
    ['poisoners-kit', "Poisoner's Kit", 2, 50],
  ];
  it.each(rows)('%s matches the printed table', (id, name, weight, cost) => {
    const e = getEquipment(id);
    expect(e?.name).toBe(name);
    expect(e?.weightLb).toBe(weight);
    expect(e?.costGp).toBe(cost);
  });
  it('keeps catalog names unique', () => {
    const names = EQUIPMENT_LIST.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
