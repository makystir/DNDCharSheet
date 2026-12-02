import { describe, it, expect } from 'vitest';
import {
  ADD_BASIC_FACILITY,
  BASIC_FACILITIES,
  ENLARGE_BASIC_FACILITY,
  FACILITY_SPACE,
  SPECIAL_FACILITIES,
  specialFacilityById,
} from '../../data/dmg-bastions/facilities';
import { BASTION_ORDERS, orderById } from '../../data/dmg-bastions/orders';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { advanceBastionTurn, bastionCountdown, clockOf, undoLastAdvance } from '../dm-clock';
import {
  addBasicFacilityCost,
  basicFacility,
  facilityFromCatalog,
  levelAllows,
  ordersForFacility,
  specialFacilityAllowance,
  specialFacilityCount,
} from '../dm-bastion-facilities';
describe('special facility catalog (DMG 2024 p.337 table)', () => {
  it('lists the 29 printed special facilities with unique ids and names', () => {
    expect(SPECIAL_FACILITIES).toHaveLength(29);
    expect(new Set(SPECIAL_FACILITIES.map((f) => f.id)).size).toBe(29);
    expect(new Set(SPECIAL_FACILITIES.map((f) => f.name)).size).toBe(29);
  });
  it('has 9 facilities at level 5, 10 at 9, 6 at 13 and 4 at 17, in table order', () => {
    const count = (l: number) => SPECIAL_FACILITIES.filter((f) => f.level === l).length;
    expect([count(5), count(9), count(13), count(17)]).toEqual([9, 10, 6, 4]);
    const levels = SPECIAL_FACILITIES.map((f) => f.level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });
  it('gives every facility a printed page, a space, hirelings and a real order that is not Maintain', () => {
    for (const f of SPECIAL_FACILITIES) {
      expect(f.page).toBeGreaterThanOrEqual(336);
      expect(f.page).toBeLessThanOrEqual(349);
      expect(f.hirelings).toMatch(/^\d/);
      expect(FACILITY_SPACE[f.space]).toBeDefined();
      expect(orderById(f.order)).toBeDefined();
      expect(f.order).not.toBe('maintain');
    }
  });
  it('matches values read from the page images', () => {
    const f = (id: string) => specialFacilityById(id)!;
    expect(f('arcane-study')).toMatchObject({ level: 5, space: 'roomy', hirelings: '1', order: 'craft' });
    expect(f('arcane-study').prerequisite).toBe('Ability to use an Arcane Focus or a tool as a Spellcasting Focus');
    expect(f('smithy')).toMatchObject({ level: 5, hirelings: '2', order: 'craft' });
    expect(f('workshop')).toMatchObject({ level: 5, hirelings: '3', order: 'craft' });
    expect(f('gaming-hall')).toMatchObject({ level: 9, space: 'vast', hirelings: '4', order: 'trade' });
    expect(f('laboratory')).toMatchObject({ level: 9, order: 'craft', orderPrerequisites: true });
    expect(f('scriptorium')).toMatchObject({ level: 9, orderPrerequisites: true });
    expect(f('meditation-chamber')).toMatchObject({ level: 13, space: 'cramped', order: 'empower' });
    expect(f('menagerie')).toMatchObject({ level: 13, space: 'vast', hirelings: '2', order: 'recruit' });
    expect(f('reliquary')).toMatchObject({ level: 13, space: 'cramped', order: 'harvest' });
    expect(f('observatory').prerequisite).toBe('Ability to use a Spellcasting Focus');
    expect(f('sanctum')).toMatchObject({ level: 17, space: 'roomy', hirelings: '4', order: 'empower', page: 346 });
    expect(f('guildhall').prerequisite).toBe('Expertise in a skill');
    expect(f('war-room')).toMatchObject({ level: 17, space: 'vast', hirelings: '2+ (see below)', order: 'recruit' });
    expect(f('war-room').prerequisite).toBe('Fighting Style feature or Unarmored Defense feature');
  });
});
describe('basic facilities, space and orders (DMG 2024 pp.335-336)', () => {
  it('lists the six basic facilities', () => {
    expect([...BASIC_FACILITIES]).toEqual(['Bedroom', 'Courtyard', 'Dining Room', 'Kitchen', 'Parlor', 'Storage']);
  });
  it('has the Facility Space areas and the add and enlarge costs', () => {
    expect([FACILITY_SPACE.cramped.squares, FACILITY_SPACE.roomy.squares, FACILITY_SPACE.vast.squares]).toEqual([4, 16, 36]);
    expect(ADD_BASIC_FACILITY).toEqual({
      cramped: { gp: 500, days: 20 },
      roomy: { gp: 1000, days: 45 },
      vast: { gp: 3000, days: 125 },
    });
    expect(ENLARGE_BASIC_FACILITY.map((e) => [e.from, e.to, e.gp, e.days])).toEqual([
      ['cramped', 'roomy', 500, 25],
      ['roomy', 'vast', 2000, 80],
    ]);
    expect(addBasicFacilityCost('vast')).toEqual({ gp: 3000, days: 125 });
  });
  it('has the seven orders, each with text', () => {
    expect(BASTION_ORDERS.map((o) => o.name)).toEqual(['Craft', 'Empower', 'Harvest', 'Maintain', 'Recruit', 'Research', 'Trade']);
    for (const o of BASTION_ORDERS) expect(o.text.length).toBeGreaterThan(20);
  });
  it('every catalog facility order is one of the orders', () => {
    const ids = new Set(BASTION_ORDERS.map((o) => o.id));
    for (const f of SPECIAL_FACILITIES) expect(ids.has(f.order)).toBe(true);
  });
});
describe('special facility allowance (DMG 2024 p.335 Special Facility Acquisition)', () => {
  it('follows 2 at level 5, 4 at 9, 5 at 13 and 6 at 17', () => {
    const totals = [1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map((l) => specialFacilityAllowance(l).total);
    expect(totals).toEqual([0, 0, 2, 2, 4, 4, 5, 5, 6, 6]);
  });
  it('explains the total step by step, with every step shown even when zero', () => {
    const b = specialFacilityAllowance(13);
    expect(b.components.map((c) => c.value)).toEqual([2, 2, 1, 0]);
    expect(b.components.reduce((s, c) => s + c.value, 0)).toBe(b.total);
    expect(b.components[0].label).toContain('initial');
  });
  it('counts the special facilities used against the allowance', () => {
    const count = specialFacilityCount({
      level: 9,
      facilities: [
        { id: '1', name: 'Pub', kind: 'special', note: '' },
        { id: '2', name: 'Kitchen', kind: 'basic', note: '' },
      ],
    });
    expect(count.used).toBe(1);
    expect(count.allowed.total).toBe(4);
  });
  it('checks the facility level against the owner level', () => {
    expect(levelAllows(specialFacilityById('archive')!, 12)).toBe(false);
    expect(levelAllows(specialFacilityById('archive')!, 13)).toBe(true);
  });
});
describe('facility records and orders', () => {
  it('builds records from the catalog and for basic facilities', () => {
    expect(facilityFromCatalog('pub', 'r1')).toEqual({ id: 'r1', name: 'Pub', kind: 'special', catalogId: 'pub', space: 'roomy', note: '' });
    expect(facilityFromCatalog('nope', 'r2')).toBeUndefined();
    expect(basicFacility('Kitchen', 'cramped', 'r3')).toEqual({ id: 'r3', name: 'Kitchen', kind: 'basic', space: 'cramped', note: '' });
  });
  it('offers a catalog facility only its own order, a typed one every order but Maintain, and a basic one none', () => {
    expect(ordersForFacility({ kind: 'special', catalogId: 'library' })).toEqual(['research']);
    expect(ordersForFacility({ kind: 'special' })).toEqual(['craft', 'empower', 'harvest', 'recruit', 'research', 'trade']);
    expect(ordersForFacility({ kind: 'basic' })).toEqual([]);
  });
});
describe('tie to the campaign clock', () => {
  it('moves the clock 7 days, records the Bastion turn and restarts the countdown', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    d = advanceBastionTurn(d, 'c', 2);
    const clock = clockOf(d.campaigns[0]);
    expect(clock.day).toBe(7);
    expect(clock.lastBastionTurnDay).toBe(7);
    expect(clock.log.at(-1)?.label).toContain('Bastion turn');
    expect(bastionCountdown(clock)?.total).toBe(7);
    d = advanceBastionTurn(d, 'c', 3);
    expect(clockOf(d.campaigns[0]).day).toBe(14);
    expect(bastionCountdown(clockOf(d.campaigns[0]))?.total).toBe(7);
  });
  it('forgets the Bastion turn when the advance is undone', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    d = advanceBastionTurn(d, 'c', 2);
    d = undoLastAdvance(d, 'c', 3);
    expect(clockOf(d.campaigns[0]).day).toBe(0);
    expect(clockOf(d.campaigns[0]).lastBastionTurnDay).toBeNull();
  });
});
