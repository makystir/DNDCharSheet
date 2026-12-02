import { describe, it, expect } from 'vitest';
import { BASTION_EVENTS } from '../../data/dmg-bastions/events';
import { createCampaign, duplicateCampaign, emptyDmData, exportCampaignJson, importCampaignAsNew } from '../dm-campaign';
import { clockOf } from '../dm-clock';
import { advanceClock } from '../dm-clock';
import { isDmPageVisible } from '../dm-mode';
import { rulesOf, setRule } from '../dm-rules';
import { parseDmData, sanitizeDmData } from '../dm-sanitize';
import {
  MAX_BASTIONS,
  MAX_BASTION_LOG,
  addBastion,
  addBastionFacility,
  bastionsOf,
  eventForRoll,
  recordBastionTurn,
  removeBastion,
  removeBastionFacility,
  resolveRequestForAid,
  restoreBastion,
  restoreBastionFacility,
  rollBastionEvent,
  rollEventDetails,
  setFacilityNote,
  turnText,
  updateBastion,
} from '../dm-bastion';
import type { DmData } from '../../types/dm';
/** An RNG that returns the given values in turn (each in [0, 1)), repeating the last one. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};
/** The [0,1) value that makes a d`sides` roll land on `face`. */
const face = (sides: number, f: number) => (f - 1) / sides + 0.0001;
const base = (): DmData => setRule(createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 }), 'c', 'bastions', true, 2);
const withBastion = (d = base()): DmData => addBastion(d, 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', level: 5, now: 3 });
describe('Bastion Events table (DMG 2024 p.350)', () => {
  it('covers 1-100 once, with no gap or overlap, in order', () => {
    let next = 1;
    for (const e of BASTION_EVENTS) {
      expect(e.from).toBe(next);
      expect(e.to).toBeGreaterThanOrEqual(e.from);
      next = e.to + 1;
    }
    expect(next).toBe(101);
    for (let n = 1; n <= 100; n++) expect(BASTION_EVENTS.filter((e) => n >= e.from && n <= e.to)).toHaveLength(1);
  });
  it('has the eleven printed events with the printed ranges', () => {
    expect(BASTION_EVENTS.map((e) => [e.name, e.from, e.to])).toEqual([
      ['All Is Well', 1, 50],
      ['Attack', 51, 55],
      ['Criminal Hireling', 56, 58],
      ['Extraordinary Opportunity', 59, 63],
      ['Friendly Visitors', 64, 72],
      ['Guest', 73, 76],
      ['Lost Hirelings', 77, 79],
      ['Magical Discovery', 80, 83],
      ['Refugees', 84, 91],
      ['Request for Aid', 92, 98],
      ['Treasure', 99, 100],
    ]);
  });
  it('has sub-tables that cover their die once (All Is Well 1d8, Guest 1d4, Treasure 1d100)', () => {
    for (const e of BASTION_EVENTS.filter((x) => x.subTable)) {
      const t = e.subTable!;
      for (let n = 1; n <= t.sides; n++) expect(t.rows.filter((r) => n >= r.from && n <= r.to)).toHaveLength(1);
    }
    expect(BASTION_EVENTS.find((e) => e.id === 'all-is-well')?.subTable?.rows).toHaveLength(8);
    expect(BASTION_EVENTS.find((e) => e.id === 'guest')?.subTable?.rows).toHaveLength(4);
  });
  it('maps rolls to events, treating 00 as 100', () => {
    expect(eventForRoll(1).id).toBe('all-is-well');
    expect(eventForRoll(50).id).toBe('all-is-well');
    expect(eventForRoll(51).id).toBe('attack');
    expect(eventForRoll(98).id).toBe('request-for-aid');
    expect(eventForRoll(99).id).toBe('treasure');
    expect(eventForRoll(100).id).toBe('treasure');
  });
  it('rolls the 1d100 with the injected rng', () => {
    expect(rollBastionEvent(seq(face(100, 77))).event.id).toBe('lost-hirelings');
    expect(rollBastionEvent(seq(face(100, 77))).roll).toBe(77);
    expect(rollBastionEvent(seq(0.9999)).roll).toBe(100);
  });
  it('rerolls an excluded result (Extraordinary Opportunity rolls again)', () => {
    const r = rollBastionEvent(seq(face(100, 60), face(100, 10)), 'extraordinary-opportunity');
    expect(r.roll).toBe(10);
    expect(r.event.id).toBe('all-is-well');
  });
});
describe('event details', () => {
  const ev = (id: string) => BASTION_EVENTS.find((e) => e.id === id)!;
  it('Attack: one Bastion Defender dies per 1 on 6d6, never more than the roster', () => {
    const rng = seq(face(6, 1), face(6, 1), face(6, 3), face(6, 6), face(6, 1), face(6, 2));
    const r = rollEventDetails(ev('attack'), rng, { defenders: 5 });
    expect(r.defendersLost).toBe(3);
    expect(rollEventDetails(ev('attack'), seq(face(6, 1)), { defenders: 2 }).defendersLost).toBe(2);
  });
  it('Attack: walls remove two dice and a stocked Armory rolls d8', () => {
    expect(rollEventDetails(ev('attack'), seq(face(6, 1)), { defenders: 9, walled: true }).defendersLost).toBe(4);
    const armory = rollEventDetails(ev('attack'), seq(face(8, 1)), { defenders: 9, armoryStocked: true });
    expect(armory.defendersLost).toBe(6);
    expect(armory.lines[0]).toContain('6d8');
  });
  it('Attack with no Defenders shuts down a random special facility', () => {
    const r = rollEventDetails(ev('attack'), seq(face(6, 3), face(6, 3), face(6, 3), face(6, 3), face(6, 3), face(6, 3), 0.99), {
      defenders: 0,
      specialFacilities: ['Archive', 'Pub'],
    });
    expect(r.defendersLost).toBe(0);
    expect(r.lines.join(' ')).toContain('Pub is damaged and shut down');
  });
  it('Guest: 1d4 table, a gift on 2 and a Defender on 3', () => {
    const gift = rollEventDetails(ev('guest'), seq(face(4, 2), face(6, 4)), { defenders: 0 });
    expect(gift.lines.join(' ')).toContain('1d6 (4) \u00d7 100 = 400 GP');
    expect(rollEventDetails(ev('guest'), seq(face(4, 3)), { defenders: 0 }).defendersGained).toBe(1);
  });
  it('rolls the gold and counts the printed events call for', () => {
    expect(rollEventDetails(ev('criminal-hireling'), seq(face(6, 5)), { defenders: 0 }).lines[0]).toContain('500 GP');
    expect(rollEventDetails(ev('friendly-visitors'), seq(face(6, 2)), { defenders: 0 }).lines[0]).toContain('200 GP');
    const refugees = rollEventDetails(ev('refugees'), seq(face(4, 3), face(4, 4), face(6, 1)), { defenders: 0 });
    expect(refugees.lines[0]).toContain('= 7');
    expect(refugees.lines[1]).toContain('100 GP');
  });
  it('Lost Hirelings picks a recorded special facility', () => {
    const r = rollEventDetails(ev('lost-hirelings'), seq(0), { defenders: 0, specialFacilities: ['Archive'] });
    expect(r.lines[0]).toContain('Archive loses its hirelings');
  });
  it('leaves a choice open for Request for Aid and Extraordinary Opportunity', () => {
    expect(rollEventDetails(ev('request-for-aid'), seq(0), { defenders: 3 }).choice).toBe('aid');
    expect(rollEventDetails(ev('extraordinary-opportunity'), seq(0), { defenders: 3 }).choice).toBe('opportunity');
  });
  it('Request for Aid: 10 or more solves it, less than 10 halves the reward and kills one Defender', () => {
    const win = resolveRequestForAid(seq(face(6, 5), face(6, 5), face(6, 4)), 2, 5);
    expect(win.defendersLost).toBe(0);
    expect(win.lines[1]).toContain('Reward 400 GP');
    const lose = resolveRequestForAid(seq(face(6, 2), face(6, 2), face(6, 4)), 2, 5);
    expect(lose.defendersLost).toBe(1);
    expect(lose.lines[1]).toContain('halved to 200 GP');
    expect(resolveRequestForAid(seq(0), 0, 5).lines[0]).toBe('No Bastion Defenders were sent.');
    expect(resolveRequestForAid(seq(face(6, 6)), 9, 2).lines[0]).toContain('Sent 2');
  });
});
describe('Bastion records', () => {
  it('adds, edits and removes a Bastion, with undo', () => {
    let d = withBastion();
    expect(bastionsOf(d.campaigns[0])).toHaveLength(1);
    d = updateBastion(d, 'c', 'b1', { defenders: 4, level: 9, hirelings: 'Cook', ownerName: 'Brin', memberId: 'm' }, 5);
    expect(bastionsOf(d.campaigns[0])[0]).toMatchObject({ defenders: 4, level: 9, hirelings: 'Cook', ownerName: 'Brin', memberId: 'm' });
    d = updateBastion(d, 'c', 'b1', { defenders: -5, level: 99, memberId: null }, 6);
    expect(bastionsOf(d.campaigns[0])[0]).toMatchObject({ defenders: 0, level: 20 });
    expect(bastionsOf(d.campaigns[0])[0]).not.toHaveProperty('memberId');
    const bastion = bastionsOf(d.campaigns[0])[0];
    d = removeBastion(d, 'c', 'b1', 7);
    expect(bastionsOf(d.campaigns[0])).toHaveLength(0);
    d = restoreBastion(d, 'c', bastion, 0, 8);
    d = restoreBastion(d, 'c', bastion, 0, 9);
    expect(bastionsOf(d.campaigns[0])).toHaveLength(1);
  });
  it('caps the number of Bastions', () => {
    let d = base();
    for (let i = 0; i < MAX_BASTIONS + 3; i++) d = addBastion(d, 'c', { id: `b${i}`, name: 'B', ownerName: '', now: 1 });
    expect(bastionsOf(d.campaigns[0])).toHaveLength(MAX_BASTIONS);
  });
  it('adds, notes, removes and restores a facility', () => {
    let d = withBastion();
    d = addBastionFacility(d, 'c', 'b1', { id: 'f1', name: ' Pub ', kind: 'special' }, 4);
    d = setFacilityNote(d, 'c', 'b1', 'f1', 'Run by Olga', 5);
    const facility = bastionsOf(d.campaigns[0])[0].facilities[0];
    expect(facility).toMatchObject({ name: 'Pub', note: 'Run by Olga', kind: 'special' });
    d = removeBastionFacility(d, 'c', 'b1', 'f1', 6);
    expect(bastionsOf(d.campaigns[0])[0].facilities).toHaveLength(0);
    d = restoreBastionFacility(d, 'c', 'b1', facility, 0, 7);
    expect(bastionsOf(d.campaigns[0])[0].facilities).toEqual([facility]);
  });
  it('records a turn: log, Defenders, last turn day and the campaign countdown', () => {
    let d = withBastion();
    d = updateBastion(d, 'c', 'b1', { defenders: 5 }, 4);
    d = advanceClock(d, 'c', 3 * 24 * 60, '+3 days', 5);
    d = recordBastionTurn(d, 'c', 'b1', {
      id: 't1',
      now: 6,
      maintain: true,
      orders: [],
      event: { roll: 52, name: 'Attack', lines: ['x'] },
      defendersLost: 2,
      defendersGained: 1,
    });
    const b = bastionsOf(d.campaigns[0])[0];
    expect(b.defenders).toBe(4);
    expect(b.lastTurnDay).toBe(3);
    expect(b.log).toHaveLength(1);
    expect(b.log[0]).toMatchObject({ id: 't1', day: 3, maintain: true, defendersLost: 2 });
    expect(clockOf(d.campaigns[0]).lastBastionTurnDay).toBe(3);
  });
  it('caps the turn log and never lets the roster go below zero', () => {
    let d = withBastion();
    for (let i = 0; i < MAX_BASTION_LOG + 5; i++) {
      d = recordBastionTurn(d, 'c', 'b1', { id: `t${i}`, now: i, maintain: true, orders: [], defendersLost: 3 });
    }
    const b = bastionsOf(d.campaigns[0])[0];
    expect(b.log).toHaveLength(MAX_BASTION_LOG);
    expect(b.defenders).toBe(0);
  });
  it('describes a turn as text', () => {
    const text = turnText(
      { name: 'Keep', ownerName: 'Aria' },
      { id: 't', at: 1, day: 7, maintain: true, orders: [], event: { roll: 3, name: 'All Is Well', lines: ['Fine.'] } },
    );
    expect(text).toContain('Bastion turn: Keep (Aria), day 7.');
    expect(text).toContain('Event (1d100 = 3): All Is Well.');
  });
});
describe('Bastion saved data', () => {
  const legacy = {
    v: 1,
    campaigns: [{ id: 'c', name: 'Old', notes: 'n', party: [], encounters: [], journal: [], createdAt: 1, updatedAt: 2 }],
    customMonsters: [],
    activeCampaignId: 'c',
  };
  it('loads an older save with no Bastions unchanged', () => {
    const data = sanitizeDmData(legacy);
    expect(data.campaigns[0]).not.toHaveProperty('ext');
    expect(bastionsOf(data.campaigns[0])).toEqual([]);
  });
  it('round-trips Bastions through parseDmData', () => {
    let d = withBastion();
    d = addBastionFacility(d, 'c', 'b1', { id: 'f1', name: 'Pub', kind: 'special', catalogId: 'pub', space: 'roomy' }, 4);
    d = recordBastionTurn(d, 'c', 'b1', {
      id: 't1',
      now: 6,
      maintain: false,
      orders: [{ facilityName: 'Pub', order: 'research', note: 'rumors' }],
    });
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext?.bastions).toEqual(d.campaigns[0].ext?.bastions);
  });
  it('drops junk and enforces limits', () => {
    const junk = {
      ...legacy,
      campaigns: [
        {
          ...legacy.campaigns[0],
          ext: {
            bastions: [
              'x',
              { id: '' },
              { id: 'a', name: 5, level: 99, defenders: -4, lastTurnDay: 'no', hirelings: 7, facilities: 'no', log: 'no' },
              { id: 'a', name: 'Dup' },
              {
                id: 'b',
                name: 'N'.repeat(200),
                facilities: [{ id: 'f' }, { id: 'f', name: 'dup' }, { name: 'noid' }, { id: 'g', kind: 'basic', space: 'huge', note: 'n'.repeat(900) }],
                log: [{ id: '' }, { id: 't', day: 3, maintain: 'yes', orders: [{ order: '' }, { order: 'craft', facilityName: 'F' }], event: { roll: 500, lines: [1, 'ok'] }, defendersLost: -2 }],
              },
            ],
          },
        },
      ],
    };
    const list = sanitizeDmData(junk).campaigns[0].ext?.bastions ?? [];
    expect(list.map((b) => b.id)).toEqual(['a', 'b']);
    expect(list[0]).toMatchObject({ name: 'Bastion', level: 20, defenders: 0, lastTurnDay: null, hirelings: '', facilities: [], log: [] });
    expect(list[1].name).toHaveLength(80);
    expect(list[1].facilities.map((f) => f.id)).toEqual(['f', 'g']);
    expect(list[1].facilities[1]).toMatchObject({ kind: 'basic', note: 'n'.repeat(300) });
    expect(list[1].facilities[1]).not.toHaveProperty('space');
    expect(list[1].log).toHaveLength(1);
    expect(list[1].log[0]).toMatchObject({ id: 't', day: 3, maintain: false, orders: [{ order: 'craft', facilityName: 'F' }] });
    expect(list[1].log[0].event).toEqual({ roll: 100, name: '', lines: ['ok'] });
    expect(list[1].log[0]).not.toHaveProperty('defendersLost');
  });
});
describe('Bastions in campaign copies and exports', () => {
  const populated = () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    d = {
      ...d,
      campaigns: d.campaigns.map((c) => ({
        ...c,
        party: [{ id: 'm1', name: 'Aria', source: 'manual' as const, manual: undefined, addedAt: 1, updatedAt: 1 }] as never,
      })),
    };
    d = setRule(d, 'c', 'bastions', true, 2);
    d = addBastion(d, 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', memberId: 'm1', now: 3 });
    return d;
  };
  it('carries Bastions in a per-campaign export', () => {
    const json = exportCampaignJson(populated(), 'c');
    const parsed = parseDmData(json ?? '');
    expect(parsed.ok && parsed.data.campaigns[0].ext?.bastions?.[0].name).toBe('Keep');
  });
  it('gives a duplicate its own Bastion ids and follows the owner to the copied party member', () => {
    let n = 0;
    const d = duplicateCampaign(populated(), 'c', { newId: () => `new${n++}`, now: 9 });
    const original = d.campaigns[0].ext?.bastions?.[0];
    const copy = d.campaigns[1].ext?.bastions?.[0];
    expect(copy?.id).not.toBe(original?.id);
    expect(copy?.name).toBe('Keep');
    expect(copy?.memberId).toBe(d.campaigns[1].party[0].id);
    expect(copy?.memberId).not.toBe('m1');
  });
  it('keeps Bastions when a campaign is imported as new', () => {
    let n = 0;
    const { data } = importCampaignAsNew(emptyDmData(), populated(), { newId: () => `i${n++}`, now: 9 });
    expect(data.campaigns[0].ext?.bastions).toHaveLength(1);
  });
});
describe('Bastions page gate', () => {
  it('is hidden until the Bastions rule is on, and turning it off keeps the data', () => {
    let d = withBastion();
    expect(isDmPageVisible('bastion', rulesOf(d.campaigns[0]))).toBe(true);
    expect(isDmPageVisible('campaign', {})).toBe(true);
    expect(isDmPageVisible('bastion', {})).toBe(false);
    d = setRule(d, 'c', 'bastions', false, 9);
    expect(isDmPageVisible('bastion', rulesOf(d.campaigns[0]))).toBe(false);
    expect(bastionsOf(d.campaigns[0])).toHaveLength(1);
  });
});
