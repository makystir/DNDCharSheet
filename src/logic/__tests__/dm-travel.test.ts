import { describe, it, expect } from 'vitest';
import { TRAVEL_TERRAIN } from '../../data/dmg-travel';
import { createSeededRng } from '../random';
import { effectivePace, extendedTravelDc, maxPaceFor, rollWeather, specialMovement, stageLabel, stageResult, terrainById, weatherText } from '../dm-travel';

describe('travel terrain data', () => {
  it('has the 11 printed terrains', () => {
    expect(TRAVEL_TERRAIN.map((t) => t.name)).toEqual(['Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Swamp', 'Underdark', 'Urban', 'Waterborne']);
    const f = terrainById('forest')!;
    expect([f.encounterDistance, f.foragingDc, f.navigationDc, f.searchDc]).toEqual(['2d8 \u00d7 10 feet', 10, 15, 15]);
    expect(terrainById('waterborne')!.maxPace).toBeNull();
  });
});

describe('pace', () => {
  it('raises the maximum pace one step on a good road, up to Fast', () => {
    expect(maxPaceFor(terrainById('mountain')!, false)).toBe('slow');
    expect(maxPaceFor(terrainById('mountain')!, true)).toBe('normal');
    expect(maxPaceFor(terrainById('forest')!, true)).toBe('fast');
    expect(maxPaceFor(terrainById('grassland')!, true)).toBe('fast');
    expect(maxPaceFor(terrainById('waterborne')!, true)).toBeNull();
  });
  it('holds the chosen pace to the maximum, and slows for a slowed traveler', () => {
    expect(effectivePace('fast', 'normal', false)).toBe('normal');
    expect(effectivePace('slow', 'normal', false)).toBe('slow');
    expect(effectivePace('fast', 'fast', true)).toBe('slow');
    expect(effectivePace('fast', null, false)).toBe('fast');
  });
});

describe('stage time', () => {
  it('uses 4, 3 and 2 miles per hour', () => {
    expect(stageResult(24, 'normal')).toMatchObject({ hours: 8, fullDays: 1, restHours: 0, clockMinutes: 1440 });
    expect(stageResult(30, 'fast')).toMatchObject({ hours: 7.5, fullDays: 0, restHours: 7.5, clockMinutes: 450 });
    expect(stageResult(18, 'slow')?.hours).toBe(9);
    expect(stageResult(18, 'slow')).toMatchObject({ fullDays: 1, restHours: 1, clockMinutes: 1440 + 60 });
  });
  it('rejects empty or non-positive lengths and labels the result', () => {
    expect(stageResult(0, 'normal')).toBeNull();
    expect(stageResult(NaN, 'normal')).toBeNull();
    expect(stageLabel(stageResult(60, 'normal')!)).toBe('2 days 4 hours');
    expect(stageLabel(stageResult(6, 'normal')!)).toBe('2 hours');
  });
});

describe('Extended Travel DC', () => {
  it('is 10 plus 1 for each hour past 8', () => {
    expect(extendedTravelDc(8)).toBeNull();
    expect(extendedTravelDc(9)?.total).toBe(11);
    const b = extendedTravelDc(12)!;
    expect(b.total).toBe(14);
    expect(b.components.reduce((s, c) => s + c.value, 0)).toBe(b.total);
  });
});

describe('Special Movement', () => {
  it('translates Speed into miles with round-down Fast and Slow', () => {
    expect(specialMovement(60, 8)).toEqual({ milesPerHour: 6, normalPerDay: 48, fastPerDay: 64, slowPerDay: 32 });
    expect(specialMovement(25, 8)).toEqual({ milesPerHour: 2.5, normalPerDay: 20, fastPerDay: 26, slowPerDay: 13 });
    expect(specialMovement(0, 8)).toBeNull();
  });
});

describe('weather', () => {
  it('maps three d20 rolls onto the printed bands', () => {
    const w = rollWeather(createSeededRng(7));
    for (const r of [w.temperature, w.wind, w.precipitation]) {
      expect(r.roll).toBeGreaterThanOrEqual(1);
      expect(r.roll).toBeLessThanOrEqual(20);
      expect(r.text).not.toBe('');
    }
    const seq = [0.0, 0.8, 0.95]; // d20 rolls 1, 17, 20
    let i = 0;
    const w2 = rollWeather(() => seq[i++]);
    expect(w2.temperature.text).toBe('Normal for the season');
    expect(w2.wind.text).toBe('Light');
    expect(w2.precipitation.text).toBe('Heavy rain or heavy snowfall');
    expect(weatherText(w2)).toContain('wind Light (17)');
  });
});
