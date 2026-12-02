import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { RULE_INFO, rulesOf, setRule } from '../dm-rules';
import {
  BASTION_TURN_DAYS,
  MAX_CLOCK_LOG,
  advanceClock,
  advanced,
  bastionCountdown,
  calendarDate,
  clockOf,
  emptyClock,
  formatCalendarDate,
  formatDayLabel,
  formatTimeOfDay,
  markBastionTurn,
  setCalendar,
  undoLastAdvance,
} from '../dm-clock';
import { sanitizeDmData, parseDmData } from '../dm-sanitize';

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });

describe('optional rules', () => {
  it('are all off for a campaign with no ext', () => {
    const rules = rulesOf(base().campaigns[0]);
    expect(Object.values(rules).every((v) => v === false)).toBe(true);
    expect(Object.keys(rules).sort()).toEqual(RULE_INFO.map((r) => r.id).sort());
  });
  it('cite a book section for every rule', () => {
    for (const r of RULE_INFO) {
      expect(r.citation).toMatch(/DMG 2024|Tasha's Cauldron of Everything/);
      expect(r.description.length).toBeGreaterThan(10);
    }
  });
  it('switch on and off for one campaign without touching the others or the clock', () => {
    let d = createCampaign(base(), { id: 'd', name: 'D', now: 2 });
    d = advanceClock(d, 'c', 60, '+1 hour', 3);
    d = setRule(d, 'c', 'loyalty', true, 4);
    expect(rulesOf(d.campaigns[0]).loyalty).toBe(true);
    expect(rulesOf(d.campaigns[1]).loyalty).toBe(false);
    expect(clockOf(d.campaigns[0]).minutes).toBe(60);
    d = setRule(d, 'c', 'loyalty', false, 5);
    expect(rulesOf(d.campaigns[0]).loyalty).toBe(false);
  });
});

describe('campaign clock', () => {
  it('rolls minutes over into days', () => {
    expect(advanced({ ...emptyClock(), minutes: 23 * 60 }, 120)).toEqual({ day: 1, minutes: 60 });
    expect(advanced(emptyClock(), 7 * 24 * 60)).toEqual({ day: 7, minutes: 0 });
  });
  it('logs each advance and a zero advance changes nothing', () => {
    let d = advanceClock(base(), 'c', 8 * 60, '+8 hours', 10);
    expect(advanceClock(d, 'c', 0, 'nothing', 11)).toBe(d);
    d = advanceClock(d, 'c', 24 * 60, '+1 day', 12);
    const clock = clockOf(d.campaigns[0]);
    expect(clock).toMatchObject({ day: 1, minutes: 8 * 60 });
    expect(clock.log.map((e) => e.label)).toEqual(['+8 hours', '+1 day']);
  });
  it('undoes the last advance only', () => {
    let d = advanceClock(base(), 'c', 60, '+1 hour', 10);
    d = advanceClock(d, 'c', 24 * 60, '+1 day', 11);
    d = undoLastAdvance(d, 'c', 12);
    expect(clockOf(d.campaigns[0])).toMatchObject({ day: 0, minutes: 60 });
    expect(clockOf(d.campaigns[0]).log).toHaveLength(1);
    d = undoLastAdvance(d, 'c', 13);
    d = undoLastAdvance(d, 'c', 14);
    expect(clockOf(d.campaigns[0])).toMatchObject({ day: 0, minutes: 0, log: [] });
  });
  it('keeps the log to its cap', () => {
    let d = base();
    for (let i = 0; i < MAX_CLOCK_LOG + 20; i++) d = advanceClock(d, 'c', 1, `+${i}`, i);
    expect(clockOf(d.campaigns[0]).log).toHaveLength(MAX_CLOCK_LOG);
  });
  it('counts down to the next Bastion turn (DMG 2024 ch. 8: every 7 days)', () => {
    expect(bastionCountdown(emptyClock())).toBeNull();
    let d = markBastionTurn(base(), 'c', 1);
    d = advanceClock(d, 'c', 3 * 24 * 60, '+3 days', 2);
    const c = bastionCountdown(clockOf(d.campaigns[0]));
    expect(BASTION_TURN_DAYS).toBe(7);
    expect(c?.total).toBe(4);
    expect(c?.components.reduce((s, x) => s + x.value, 0)).toBe(c?.total);
    d = advanceClock(d, 'c', 5 * 24 * 60, '+5 days', 3);
    expect(bastionCountdown(clockOf(d.campaigns[0]))?.total).toBe(-1);
  });
  it('forgets a Bastion turn recorded after an advance that is undone', () => {
    let d = advanceClock(base(), 'c', 24 * 60, '+1 day', 1);
    d = markBastionTurn(d, 'c', 2);
    d = undoLastAdvance(d, 'c', 3);
    expect(clockOf(d.campaigns[0]).lastBastionTurnDay).toBeNull();
  });
  it('formats day labels and times', () => {
    expect(formatDayLabel(0)).toBe('Day 1');
    expect(formatTimeOfDay(7 * 60 + 5)).toBe('07:05');
  });
});

describe('typed calendar', () => {
  const cal = {
    months: [
      { name: 'Alpha', days: 30 },
      { name: 'Beta', days: 28 },
    ],
    startYear: 100,
    startMonth: 1,
    startDay: 27,
  };
  it('turns a day count into a date and rolls over the year', () => {
    expect(formatCalendarDate(calendarDate(cal, 0))).toBe('27 Beta, year 100');
    expect(calendarDate(cal, 2)).toEqual({ year: 101, monthName: 'Alpha', dayOfMonth: 1 });
    expect(calendarDate(cal, 2 + 58)).toEqual({ year: 102, monthName: 'Alpha', dayOfMonth: 1 });
  });
  it('is stored cleaned, and removed when it has no months', () => {
    let d = setCalendar(base(), 'c', { ...cal, months: [{ name: '  Alpha  ', days: 500 }, { name: '', days: 3 }], startMonth: 9, startDay: 99 }, 1);
    expect(clockOf(d.campaigns[0]).calendar).toEqual({ months: [{ name: 'Alpha', days: 100 }], startYear: 100, startMonth: 0, startDay: 99 });
    d = setCalendar(d, 'c', undefined, 2);
    expect(clockOf(d.campaigns[0]).calendar).toBeUndefined();
  });
});

describe('ext sanitizer and older saves', () => {
  const legacy = {
    v: 1,
    campaigns: [{ id: 'c', name: 'Old', notes: 'n', party: [], encounters: [], journal: [], createdAt: 1, updatedAt: 2 }],
    customMonsters: [],
    activeCampaignId: 'c',
  };
  it('loads an old save with no ext unchanged, all rules off and no clock', () => {
    const data = sanitizeDmData(legacy);
    expect(data.campaigns[0]).not.toHaveProperty('ext');
    expect(rulesOf(data.campaigns[0]).bastions).toBe(false);
    expect(clockOf(data.campaigns[0])).toEqual(emptyClock());
  });
  it('round-trips rules and clock', () => {
    let d = setRule(base(), 'c', 'renown', true, 1);
    d = advanceClock(d, 'c', 90, '+90 minutes', 2);
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext).toEqual(d.campaigns[0].ext);
  });
  it('drops junk: unknown rules, non-true values, bad clock numbers, oversized logs', () => {
    const junk = {
      ...legacy,
      campaigns: [
        {
          ...legacy.campaigns[0],
          ext: {
            rules: { loyalty: 'yes', renown: true, madeUp: true, bastions: 1 },
            clock: {
              day: -5,
              minutes: 99999,
              lastBastionTurnDay: 'x',
              calendar: { months: 'no' },
              log: Array.from({ length: 300 }, (_, i) => ({ at: i, day: i, minutes: 5, label: 'x'.repeat(200) })),
            },
          },
        },
      ],
    };
    const ext = sanitizeDmData(junk).campaigns[0].ext;
    expect(ext?.rules).toEqual({ renown: true });
    expect(ext?.clock).toMatchObject({ day: 0, minutes: 1439, lastBastionTurnDay: null });
    expect(ext?.clock?.calendar).toBeUndefined();
    expect(ext?.clock?.log).toHaveLength(MAX_CLOCK_LOG);
    expect(ext?.clock?.log[0].label).toHaveLength(60);
  });
  it('drops an ext that holds nothing usable', () => {
    const data = sanitizeDmData({ ...legacy, campaigns: [{ ...legacy.campaigns[0], ext: { rules: {}, clock: 5 } }] });
    expect(data.campaigns[0]).not.toHaveProperty('ext');
  });
});
