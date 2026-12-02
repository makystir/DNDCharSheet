/**
 * The campaign clock: whole days elapsed and the time of day, advanced by the DM. This is DM bookkeeping, not a
 * game rule. No calendar is built in; the DM may type their own months (the DMG leaves the calendar to the DM).
 *
 * The only book figure used is the Bastion turn interval: "By default, a Bastion turn occurs every 7 days of
 * in-game time" (DMG 2024 chapter 8, "Frequency of Bastion Turns").
 */
import type { DmCalendar, DmCampaign, DmClock, DmClockLogEntry, DmData } from '../types/dm';
import type { Breakdown } from './breakdown';

export const MINUTES_PER_DAY = 24 * 60;
export const MAX_CLOCK_LOG = 100;
/** Largest day count kept (about 270 years), so a typed number cannot overflow. */
export const MAX_CLOCK_DAY = 99999;
/** DMG 2024 ch. 8 "Frequency of Bastion Turns": a Bastion turn occurs every 7 days by default. */
export const BASTION_TURN_DAYS = 7;
export const MAX_CALENDAR_MONTHS = 24;
export const MAX_MONTH_DAYS = 100;

export function emptyClock(): DmClock {
  return { day: 0, minutes: 0, lastBastionTurnDay: null, log: [] };
}

export function clockOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmClock {
  return campaign?.ext?.clock ?? emptyClock();
}

function clampInt(n: number, min: number, max: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : min;
}

/** The clock after moving forward by a number of minutes. Past the day limit the clock stays at the limit. */
export function advanced(clock: DmClock, deltaMinutes: number): { day: number; minutes: number } {
  const delta = clampInt(deltaMinutes, 0, MAX_CLOCK_DAY * MINUTES_PER_DAY);
  const total = clock.day * MINUTES_PER_DAY + clock.minutes + delta;
  const day = Math.floor(total / MINUTES_PER_DAY);
  if (day > MAX_CLOCK_DAY) return { day: MAX_CLOCK_DAY, minutes: MINUTES_PER_DAY - 1 };
  return { day, minutes: total % MINUTES_PER_DAY };
}

function withClock(data: DmData, campaignId: string, now: number, fn: (clock: DmClock) => DmClock): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) =>
      c.id === campaignId ? { ...c, updatedAt: now, ext: { ...c.ext, clock: fn(clockOf(c)) } } : c,
    ),
  };
}

/** Move the clock forward and log it. A zero advance changes nothing. */
export function advanceClock(data: DmData, campaignId: string, deltaMinutes: number, label: string, now: number): DmData {
  if (!(deltaMinutes > 0)) return data;
  return withClock(data, campaignId, now, (clock) => {
    const next = advanced(clock, deltaMinutes);
    const entry: DmClockLogEntry = {
      at: now,
      day: next.day,
      minutes: next.minutes,
      label: label.slice(0, 60),
      prevDay: clock.day,
      prevMinutes: clock.minutes,
    };
    return { ...clock, day: next.day, minutes: next.minutes, log: [...clock.log, entry].slice(-MAX_CLOCK_LOG) };
  });
}

/** Take back the most recent advance. Does nothing when the log is empty or the last entry cannot be reversed. */
export function undoLastAdvance(data: DmData, campaignId: string, now: number): DmData {
  const c = data.campaigns.find((x) => x.id === campaignId);
  const last = clockOf(c).log.at(-1);
  if (!last || last.prevDay === undefined || last.prevMinutes === undefined) return data;
  const { prevDay, prevMinutes } = last;
  return withClock(data, campaignId, now, (clock) => {
    const reverted: DmClock = { ...clock, day: prevDay, minutes: prevMinutes, log: clock.log.slice(0, -1) };
    // A Bastion turn recorded after the reverted time no longer happened.
    if (reverted.lastBastionTurnDay !== null && reverted.lastBastionTurnDay > prevDay) reverted.lastBastionTurnDay = null;
    return reverted;
  });
}

/** Record that a Bastion turn was taken today. */
export function markBastionTurn(data: DmData, campaignId: string, now: number): DmData {
  return withClock(data, campaignId, now, (clock) => ({ ...clock, lastBastionTurnDay: clock.day }));
}

/**
 * Let a Bastion turn's worth of time pass: move the clock forward 7 days (DMG 2024 ch. 8, "Frequency of Bastion Turns")
 * and record the new day as the day of the Bastion turn, so the countdown starts again.
 */
export function advanceBastionTurn(data: DmData, campaignId: string, now: number): DmData {
  return markBastionTurn(advanceClock(data, campaignId, BASTION_TURN_DAYS * MINUTES_PER_DAY, '+7 days (Bastion turn)', now), campaignId, now);
}
/** Days until the next Bastion turn (0 or less = due), or null when no turn has been recorded yet. */
export function bastionCountdown(clock: DmClock): Breakdown | null {
  if (clock.lastBastionTurnDay === null) return null;
  const elapsed = clock.day - clock.lastBastionTurnDay;
  return {
    total: BASTION_TURN_DAYS - elapsed,
    components: [
      { label: 'Days between Bastion turns (DMG 2024 ch. 8)', value: BASTION_TURN_DAYS },
      { label: `Days since the last turn (day ${clock.day} - day ${clock.lastBastionTurnDay})`, value: -elapsed },
    ],
  };
}

/** Replace or remove the calendar. A calendar with no usable months is removed. */
export function setCalendar(data: DmData, campaignId: string, calendar: DmCalendar | undefined, now: number): DmData {
  const clean = calendar ? cleanCalendar(calendar) : undefined;
  return withClock(data, campaignId, now, (clock) => {
    const next = { ...clock };
    if (clean) next.calendar = clean;
    else delete next.calendar;
    return next;
  });
}

export function cleanCalendar(cal: DmCalendar): DmCalendar | undefined {
  const months = cal.months
    .map((m) => ({ name: m.name.replace(/\s+/g, ' ').trim().slice(0, 40), days: clampInt(m.days, 1, MAX_MONTH_DAYS) }))
    .filter((m) => m.name !== '')
    .slice(0, MAX_CALENDAR_MONTHS);
  if (months.length === 0) return undefined;
  const startMonth = clampInt(cal.startMonth, 0, months.length - 1);
  return {
    months,
    startYear: clampInt(cal.startYear, -99999, 99999),
    startMonth,
    startDay: clampInt(cal.startDay, 1, months[startMonth].days),
  };
}

export interface CalendarDate {
  year: number;
  monthName: string;
  /** 1-based day of the month. */
  dayOfMonth: number;
}

/** The date `day` days after the calendar's start date. */
export function calendarDate(calendar: DmCalendar, day: number): CalendarDate {
  const yearLength = calendar.months.reduce((s, m) => s + m.days, 0);
  let offset = calendar.months.slice(0, calendar.startMonth).reduce((s, m) => s + m.days, 0) + calendar.startDay - 1 + day;
  const years = Math.floor(offset / yearLength);
  offset -= years * yearLength;
  for (const m of calendar.months) {
    if (offset < m.days) return { year: calendar.startYear + years, monthName: m.name, dayOfMonth: offset + 1 };
    offset -= m.days;
  }
  return { year: calendar.startYear + years, monthName: calendar.months[0].name, dayOfMonth: 1 };
}

export function formatCalendarDate(d: CalendarDate): string {
  return `${d.dayOfMonth} ${d.monthName}, year ${d.year}`;
}

/** 24-hour time, for example 07:05. */
export function formatTimeOfDay(minutes: number): string {
  const m = clampInt(minutes, 0, MINUTES_PER_DAY - 1);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "Day 3" for the first day being Day 1, so a new campaign reads "Day 1". */
export function formatDayLabel(day: number): string {
  return `Day ${day + 1}`;
}

/** Day number breakdown for the tooltip: displayed day = days elapsed + 1. */
export function dayBreakdown(clock: DmClock): Breakdown {
  return {
    total: clock.day + 1,
    components: [
      { label: 'Starting day', value: 1 },
      { label: 'Days elapsed (from the log of advances)', value: clock.day },
    ],
  };
}

/** Time of day breakdown for the tooltip: minutes after midnight. */
export function timeBreakdown(clock: DmClock): Breakdown {
  const hours = Math.floor(clock.minutes / 60);
  return {
    total: clock.minutes,
    components: [
      { label: `Hours (${hours} x 60 minutes)`, value: hours * 60 },
      { label: 'Minutes', value: clock.minutes - hours * 60 },
    ],
    note: `${formatTimeOfDay(clock.minutes)} on a 24-hour clock`,
  };
}
