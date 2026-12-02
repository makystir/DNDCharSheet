import { describe, it, expect } from 'vitest';
import { MONSTER_MANUAL_2024_LIST, type MmFeature } from '../../data/monster-manual-2024';
import {
  abilitiesFromEntries,
  abilitiesFromFeatures,
  abilityMax,
  abilityReady,
  parseRecharge,
  parseUses,
  rechargeSucceeds,
} from '../dm-abilities';

/** Strings the parser deliberately does not turn into a tracker (none today). */
const UNPARSED_USES: string[] = [];

function allFeatures(): MmFeature[] {
  return MONSTER_MANUAL_2024_LIST.flatMap((e) => [...e.traits, ...e.actions, ...e.bonusActions, ...e.reactions, ...e.legendaryActions, ...e.lairActions]);
}

describe('parseUses', () => {
  it('reads X/Day and the in-lair count', () => {
    expect(parseUses('3/Day, or 4/Day in Lair')).toEqual({ max: 3, lair: 4 });
    expect(parseUses('4/Day, or 5/Day in Lair')).toEqual({ max: 4, lair: 5 });
    expect(parseUses('2/Day')).toEqual({ max: 2 });
    expect(parseUses('1/Day; Requires Soul Bag')).toEqual({ max: 1 });
  });
  it('rejects text that is not an X/Day form', () => {
    expect(parseUses('Recharge 5-6')).toBeUndefined();
    expect(parseUses('0/Day')).toBeUndefined();
    expect(parseUses('')).toBeUndefined();
  });
  it('parses every distinct uses string printed in monsters.json (or lists it as unparsed)', () => {
    const distinct = new Set(allFeatures().flatMap((f) => (f.uses !== undefined ? [f.uses] : [])));
    expect(distinct.size).toBeGreaterThan(5);
    for (const u of distinct) {
      if (UNPARSED_USES.includes(u)) continue;
      expect(parseUses(u), u).toBeDefined();
    }
  });
});

describe('parseRecharge', () => {
  it('reads ranges and the single-number form', () => {
    expect(parseRecharge('5-6')).toEqual({ min: 5, max: 6, text: '5-6' });
    expect(parseRecharge('Recharge 4\u20136')).toEqual({ min: 4, max: 6, text: '4-6' });
    expect(parseRecharge('6-6')).toEqual({ min: 6, max: 6, text: '6-6' });
    expect(parseRecharge('6')).toEqual({ min: 6, max: 6, text: '6-6' });
  });
  it('rejects things that are not a d6 range', () => {
    expect(parseRecharge('7-8')).toBeUndefined();
    expect(parseRecharge('6-5')).toBeUndefined();
    expect(parseRecharge('abc')).toBeUndefined();
  });
  it('parses every recharge string printed in monsters.json', () => {
    const distinct = new Set(allFeatures().flatMap((f) => (f.recharge !== undefined ? [f.recharge] : [])));
    expect([...distinct].sort()).toEqual(['4-6', '5-6', '6-6']);
    for (const r of distinct) expect(parseRecharge(r), r).toBeDefined();
  });
  it('recharges on a result within the range only', () => {
    expect(rechargeSucceeds(4, 5)).toBe(false);
    expect(rechargeSucceeds(5, 5)).toBe(true);
    expect(rechargeSucceeds(6, 5)).toBe(true);
    expect(rechargeSucceeds(5, 6)).toBe(false);
  });
});

describe('abilitiesFromFeatures', () => {
  it('builds Legendary Resistance with an in-lair count from the Aboleth', () => {
    const aboleth = MONSTER_MANUAL_2024_LIST.find((e) => e.name === 'Aboleth')!;
    const list = abilitiesFromFeatures([...aboleth.traits, ...aboleth.actions]);
    const lr = list.find((a) => a.name === 'Legendary Resistance');
    expect(lr).toMatchObject({ kind: 'uses', max: 3, used: 0, maxLair: 4 });
    expect(list.find((a) => a.name === 'Dominate Mind')).toMatchObject({ kind: 'uses', max: 2 });
    expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
  });
  it('builds a recharge ability that starts ready', () => {
    const e = MONSTER_MANUAL_2024_LIST.find((x) => x.actions.some((a) => a.recharge === '5-6'))!;
    const list = abilitiesFromFeatures(e.actions);
    const r = list.find((a) => a.kind === 'recharge')!;
    expect(r).toMatchObject({ rechargeMin: 5, rechargeText: '5-6', available: true });
  });
  it('gives nothing for a creature without limited-use parts', () => {
    expect(abilitiesFromFeatures([{ name: 'Slam', summary: 'Hit.' }])).toEqual([]);
  });
});

describe('abilitiesFromEntries (library and custom monsters)', () => {
  it('reads the usage from the last parenthesis of the entry name', () => {
    const list = abilitiesFromEntries([
      { name: 'Legendary Resistance (3/Day, or 4/Day in Lair)', description: '' },
      { name: 'Fire Breath (Recharge 5-6)', description: '' },
      { name: 'Spellcasting (Psionics)', description: '' },
      { name: 'Multiattack', description: '' },
    ]);
    expect(list.map((a) => [a.name, a.kind])).toEqual([
      ['Legendary Resistance', 'uses'],
      ['Fire Breath', 'recharge'],
    ]);
    expect(list[0]).toMatchObject({ max: 3, maxLair: 4 });
  });
  it('reads both parts of a combined tag', () => {
    const list = abilitiesFromEntries([{ name: 'Burst (1/Day; Recharge 6-6)', description: '' }]);
    expect(list.map((a) => a.kind)).toEqual(['uses', 'recharge']);
  });
});

describe('abilityMax and abilityReady', () => {
  it('uses the in-lair count only while in the lair', () => {
    const a = { id: 'a1', name: 'LR', kind: 'uses' as const, max: 3, used: 3, maxLair: 4 };
    expect(abilityMax(a, false)).toBe(3);
    expect(abilityMax(a, true)).toBe(4);
    expect(abilityReady(a, false)).toBe(false);
    expect(abilityReady(a, true)).toBe(true);
    expect(abilityReady({ ...a, kind: 'recharge', available: false }, false)).toBe(false);
  });
});
