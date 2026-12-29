import { describe, it, expect } from 'vitest';
import { quickRules } from '../quick-rules';
import { craftableItems, craftingDays, craftingEnabled, craftingMaterials, SPELL_SCROLL_COSTS } from '../crafting';
import { EQUIPMENT_CATALOG, getEquipment } from '../../data/equipment';
import { PACE_MILES_PER_DAY } from '../../data/dmg-travel';
import type { Character } from '../../types/character';

const text = (id: string) => quickRules().find((r) => r.id === id)!.content.sections.map((s) => s.text).join(' ');

describe('Quick rules: travel pace and every PHB action (A9, B7)', () => {
  it('travel pace shows the printed table values and effects', () => {
    const t = text('travel-pace');
    expect(t).toMatch(/400 feet per minute, 4 miles per hour, 30 miles per day/);
    expect(t).toMatch(/300 feet per minute, 3 miles per hour, 24 miles per day/);
    expect(t).toMatch(/200 feet per minute, 2 miles per hour, 18 miles per day/);
    expect(t).toMatch(/Disadvantage on a traveler's Wisdom \(Perception or Survival\)/);
    expect(PACE_MILES_PER_DAY.fast).toBe(30);
  });
  it('has an entry for each of the twelve PHB actions', () => {
    const titles = quickRules().map((r) => r.content.title);
    for (const a of ['Disengage', 'Dodge', 'Influence', 'Magic', 'Ready', 'Search', 'Study', 'Utilize', 'Help', 'Hide']) {
      expect(titles.some((x) => x.startsWith(a)), a).toBe(true);
    }
    for (const id of ['attack:attack-roll', 'turn:dash']) expect(quickRules().some((r) => r.id === id), id).toBe(true);
  });
  it('keeps the printed numbers and cites a printed page', () => {
    expect(text('influence')).toMatch(/15 or the monster's Intelligence score/);
    expect(text('influence')).toMatch(/24 hours/);
    for (const id of ['disengage', 'dodge', 'influence', 'magic-action', 'ready', 'search', 'study', 'utilize', 'travel-pace']) {
      expect(text(id), id).toMatch(/PHB 2024 ".*" \(PHB p\. \d+\)/);
    }
  });
});

describe('Mounts and vehicles catalog (B1)', () => {
  it('has the printed prices from the PHB tables', () => {
    const cost = (id: string) => getEquipment(id)?.costGp;
    expect([cost('camel'), cost('elephant'), cost('draft-horse'), cost('riding-horse'), cost('mastiff'), cost('mule'), cost('pony'), cost('warhorse')]).toEqual([50, 200, 50, 75, 25, 8, 30, 400]);
    expect([cost('carriage'), cost('cart'), cost('chariot'), cost('sled'), cost('wagon'), cost('saddle-exotic'), cost('saddle-military'), cost('saddle-riding')]).toEqual([100, 15, 250, 20, 35, 60, 20, 10]);
    expect([cost('airship'), cost('galley'), cost('keelboat'), cost('longship'), cost('rowboat'), cost('sailing-ship'), cost('warship')]).toEqual([40000, 30000, 3000, 10000, 50, 10000, 25000]);
    expect(getEquipment('feed-per-day')).toMatchObject({ costGp: 0.05, weightLb: 10 });
    expect(getEquipment('rowboat')?.weightLb).toBe(100);
    expect(getEquipment('rowboat')?.description).toMatch(/HP 50/);
    expect(getEquipment('wagon')?.weightLb).toBe(400);
  });
  it('every added entry has a matching id key and a source', () => {
    for (const [k, v] of Object.entries(EQUIPMENT_CATALOG)) {
      expect(v.id).toBe(k);
      expect(v.source.length).toBeGreaterThan(0);
    }
  });
});

describe('Crafting (B2)', () => {
  it('is off unless the setting is on', () => {
    expect(craftingEnabled({})).toBe(false);
    expect(craftingEnabled({ houseRules: { crafting: true } })).toBe(true);
  });
  it('raw materials are half the price rounded down; days are price / 10 rounded up (PHB examples)', () => {
    expect(craftingMaterials(1500).total).toBe(750); // Plate Armor
    expect(craftingDays(50, 1).total).toBe(5); // Heavy Crossbow
    expect(craftingMaterials(5).total).toBe(2);
    expect(craftingDays(1, 1).total).toBe(1);
    const shared = craftingDays(50, 2);
    expect(shared.total).toBe(2.5);
    expect(shared.components.reduce((s, c) => s + c.value, 0)).toBeCloseTo(shared.total);
  });
  it('lists priced catalog items once, and the scroll table matches the book', () => {
    const c = { inventory: [{ id: 'a', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }, { id: 'b', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }, { id: 'c', kind: 'equipment', name: 'Custom', quantity: 1 }] } as unknown as Character;
    const items = craftableItems(c);
    expect(items).toHaveLength(1);
    expect(items[0].costGp).toBe(1500);
    expect(SPELL_SCROLL_COSTS.map((r) => `${r.days}/${r.costGp}`)).toEqual(['1/15', '1/25', '3/100', '5/150', '10/1000', '25/1500', '40/10000', '50/12500', '60/15000', '120/50000']);
  });
});