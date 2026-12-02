/**
 * Travel calculations for the DM Reference page. Sources:
 * - DMG 2024 ch. 2 "Travel Pace": maximum pace by terrain, Good Roads (+1 step), Slower Travelers (Slow),
 *   Extended Travel (Constitution save DC 10 plus 1 for each hour past 8 hours), Special Movement
 *   (miles per hour = Speed / 10; Fast = miles per day x 1 1/3, Slow = x 2/3, both rounded down).
 * - PHB 2024 "Travel Pace" table: Fast 4, Normal 3, Slow 2 miles per hour (30, 24, 18 miles per 8-hour day).
 * - DMG 2024 "Weather": roll 1d20 three times (temperature, wind, precipitation).
 * Clock tie-in: the clock is DM bookkeeping. One 8-hour travel day is taken to use one full 24-hour day (flagged in
 * the resolution notes, since the book gives no rule for the rest of the day).
 */
import {
  PACE_LABEL,
  PACE_MPH,
  TRAVEL_TERRAIN,
  WEATHER_PRECIPITATION,
  WEATHER_TEMPERATURE,
  WEATHER_WIND,
  type TravelPace,
  type TravelTerrain,
  type WeatherRow,
} from '../data/dmg-travel';
import type { Breakdown } from './breakdown';
import { rollDie } from './dice';
import type { RNG } from './random';

export const TRAVEL_DAY_HOURS = 8;
const ORDER: TravelPace[] = ['slow', 'normal', 'fast'];

export function terrainById(id: string): TravelTerrain | undefined {
  return TRAVEL_TERRAIN.find((t) => t.id === id);
}

/** The terrain's maximum pace, raised one step by a good road. Null for Waterborne (set by the vehicle). */
export function maxPaceFor(terrain: TravelTerrain, goodRoad: boolean): TravelPace | null {
  if (!terrain.maxPace) return null;
  const i = ORDER.indexOf(terrain.maxPace);
  return ORDER[Math.min(ORDER.length - 1, i + (goodRoad ? 1 : 0))];
}

/** The pace actually used: the chosen pace, held to the maximum, and Slow when a traveler is slowed to half Speed or less. */
export function effectivePace(chosen: TravelPace, max: TravelPace | null, slowedTraveler: boolean): TravelPace {
  if (slowedTraveler) return 'slow';
  if (!max) return chosen;
  return ORDER.indexOf(chosen) > ORDER.indexOf(max) ? max : chosen;
}

/** Constitution save DC for the end of the given hour of travel (the 9th hour is 1 hour past 8). Null up to hour 8. */
export function extendedTravelDc(hour: number): Breakdown | null {
  if (!Number.isFinite(hour) || hour <= TRAVEL_DAY_HOURS) return null;
  const past = Math.trunc(hour) - TRAVEL_DAY_HOURS;
  return {
    total: 10 + past,
    components: [
      { label: 'Base DC', value: 10 },
      { label: `Hours past ${TRAVEL_DAY_HOURS} (1 each)`, value: past },
    ],
  };
}

export function milesPerHour(pace: TravelPace): number {
  return PACE_MPH[pace];
}

export interface StageResult {
  pace: TravelPace;
  milesPerHour: number;
  /** Hours of travel for the stage. */
  hours: number;
  /** Whole 8-hour travel days, and the hours left over. */
  fullDays: number;
  restHours: number;
  /** Minutes the clock moves for this stage. */
  clockMinutes: number;
}

/** Travel time for a stage: miles divided by miles per hour (PHB Travel Pace table). */
export function stageResult(miles: number, pace: TravelPace): StageResult | null {
  if (!Number.isFinite(miles) || miles <= 0) return null;
  const mph = PACE_MPH[pace];
  // Work in whole minutes so 2.5 hours does not carry a floating-point tail.
  const minutes = Math.round((miles / mph) * 60);
  const hours = minutes / 60;
  const fullDays = Math.floor(minutes / (TRAVEL_DAY_HOURS * 60));
  const leftMinutes = minutes - fullDays * TRAVEL_DAY_HOURS * 60;
  return {
    pace,
    milesPerHour: mph,
    hours,
    fullDays,
    restHours: leftMinutes / 60,
    clockMinutes: fullDays * 24 * 60 + leftMinutes,
  };
}

export function hoursBreakdown(r: StageResult, miles: number): Breakdown {
  return {
    total: r.hours,
    components: [
      { label: `${r.fullDays} full ${TRAVEL_DAY_HOURS}-hour travel day${r.fullDays === 1 ? '' : 's'} (${r.fullDays} x ${TRAVEL_DAY_HOURS})`, value: r.fullDays * TRAVEL_DAY_HOURS },
      { label: 'Remaining hours', value: r.restHours },
    ],
    note: `${miles} miles at ${PACE_LABEL[r.pace]} pace (${r.milesPerHour} miles per hour, PHB Travel Pace table)`,
  };
}

/** "2 days 3 hours" style label for a stage. */
export function stageLabel(r: StageResult): string {
  const parts: string[] = [];
  if (r.fullDays > 0) parts.push(`${r.fullDays} ${r.fullDays === 1 ? 'day' : 'days'}`);
  const h = Math.round(r.restHours * 100) / 100;
  if (h > 0 || parts.length === 0) parts.push(`${h} ${h === 1 ? 'hour' : 'hours'}`);
  return parts.join(' ');
}

export interface SpecialMovement {
  milesPerHour: number;
  normalPerDay: number;
  fastPerDay: number;
  slowPerDay: number;
}

/** DMG 2024 "Travel Pace", Special Movement. Fast is x 1 1/3 and Slow x 2/3 of the Normal miles per day, rounded down. */
export function specialMovement(speed: number, hours: number): SpecialMovement | null {
  if (!Number.isFinite(speed) || !Number.isFinite(hours) || speed <= 0 || hours <= 0) return null;
  const mph = speed / 10;
  const normalPerDay = mph * hours;
  return {
    milesPerHour: mph,
    normalPerDay,
    fastPerDay: Math.floor((normalPerDay * 4) / 3),
    slowPerDay: Math.floor((normalPerDay * 2) / 3),
  };
}

export interface WeatherRoll {
  temperature: { roll: number; text: string };
  wind: { roll: number; text: string };
  precipitation: { roll: number; text: string };
}

const lookup = (rows: readonly WeatherRow[], roll: number) => rows.find((r) => roll >= r.from && roll <= r.to)?.text ?? '';

/** Roll 1d20 three times: temperature, wind, precipitation (DMG 2024 "Weather"). */
export function rollWeather(rng: RNG): WeatherRoll {
  const t = rollDie(rng, 20);
  const w = rollDie(rng, 20);
  const p = rollDie(rng, 20);
  return {
    temperature: { roll: t, text: lookup(WEATHER_TEMPERATURE, t) },
    wind: { roll: w, text: lookup(WEATHER_WIND, w) },
    precipitation: { roll: p, text: lookup(WEATHER_PRECIPITATION, p) },
  };
}

export function weatherText(w: WeatherRoll): string {
  return `Weather: temperature ${w.temperature.text} (${w.temperature.roll}); wind ${w.wind.text} (${w.wind.roll}); precipitation ${w.precipitation.text} (${w.precipitation.roll}).`;
}
