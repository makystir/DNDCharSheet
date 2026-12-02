import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData, addImportedMember, addManualMember, DEFAULT_MANUAL_STATS } from '../dm-campaign';
import { generateRandomCharacter } from '../personal-details-generation';
import { createSeededRng } from '../random';
import { parseDmData } from '../dm-sanitize';
import {
  addLoyaltyRecord,
  crewMutinyThresholdMet,
  loyaltyMaximumFor,
  removeLoyaltyRecord,
  restoreLoyaltyRecord,
  rollLoyaltyChange,
  setLoyaltyMaxOverride,
  setLoyaltyScore,
  loyaltyRecordsOf,
} from '../dm-loyalty';

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
const fixedRng = (n: number) => () => n;

function withCharisma(cha: number) {
  const character = generateRandomCharacter(createSeededRng(3), {});
  return { ...character, abilities: { ...character.abilities, cha } };
}

describe('loyaltyMaximumFor', () => {
  it('needs an override when no party member has a Charisma score', () => {
    const d = base();
    const { max, needsOverride } = loyaltyMaximumFor(d.campaigns[0]);
    expect(needsOverride).toBe(true);
    expect(max).toBe(0);
  });

  it('uses the highest Charisma among imported members', () => {
    let d = base();
    d = addImportedMember(d, 'c', { id: 'm1', character: withCharisma(14), now: 1 }).data;
    d = addImportedMember(d, 'c', { id: 'm2', character: withCharisma(18), now: 1 }).data;
    d = addManualMember(d, 'c', { id: 'm3', name: 'Hand-typed', stats: DEFAULT_MANUAL_STATS, now: 1 });
    const { max, needsOverride, breakdown } = loyaltyMaximumFor(d.campaigns[0]);
    expect(max).toBe(18);
    expect(needsOverride).toBe(false);
    expect(breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(max);
  });

  it('an override always wins over the party Charisma', () => {
    let d = addImportedMember(base(), 'c', { id: 'm1', character: withCharisma(20), now: 1 }).data;
    d = setLoyaltyMaxOverride(d, 'c', 7, 2);
    expect(loyaltyMaximumFor(d.campaigns[0]).max).toBe(7);
    d = setLoyaltyMaxOverride(d, 'c', undefined, 3);
    expect(loyaltyMaximumFor(d.campaigns[0]).max).toBe(20);
  });
});

describe('loyalty trackers', () => {
  it('starts a new tracker at half the maximum and logs it', () => {
    const d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 15, now: 10 });
    const [r] = loyaltyRecordsOf(d.campaigns[0]);
    expect(r).toMatchObject({ name: 'Grondar', score: 7 });
    expect(r.log).toHaveLength(1);
  });

  it('setLoyaltyScore clamps to 0..max and logs the change', () => {
    let d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 10, now: 1 });
    d = setLoyaltyScore(d, 'c', 'r1', 99, 10, 2);
    expect(loyaltyRecordsOf(d.campaigns[0])[0].score).toBe(10);
    d = setLoyaltyScore(d, 'c', 'r1', -5, 10, 3);
    expect(loyaltyRecordsOf(d.campaigns[0])[0].score).toBe(0);
  });

  it('rollLoyaltyChange applies the signed dice total and clamps', () => {
    let d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 10, now: 1 }); // starts at 5
    const result = rollLoyaltyChange(d, 'c', 'r1', 'helped-or-treated-well', 10, 2, fixedRng(0.99)); // 1d4 -> 4
    d = result.data;
    expect(loyaltyRecordsOf(d.campaigns[0])[0].score).toBe(9);
    expect(result.rollText).toMatch(/\+4/);
    const down = rollLoyaltyChange(d, 'c', 'r1', 'abused-misled-or-endangered', 10, 3, fixedRng(0.99)); // 2d4 -> 8, sign -1 (9 - 8 = 1)
    expect(loyaltyRecordsOf(down.data.campaigns[0])[0].score).toBe(1);
  });

  it('removes and restores a tracker', () => {
    let d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 10, now: 1 });
    const record = loyaltyRecordsOf(d.campaigns[0])[0];
    d = removeLoyaltyRecord(d, 'c', 'r1', 2);
    expect(loyaltyRecordsOf(d.campaigns[0])).toHaveLength(0);
    d = restoreLoyaltyRecord(d, 'c', record, 3);
    expect(loyaltyRecordsOf(d.campaigns[0])).toHaveLength(1);
  });
});

describe('crew mutiny threshold (DMG 2024 "Loyalty", Crew Loyalty and Mutiny)', () => {
  it('is met once at least half the records are at 0', () => {
    let d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'A', max: 4, now: 1 });
    d = addLoyaltyRecord(d, 'c', { id: 'r2', name: 'B', max: 4, now: 1 });
    expect(crewMutinyThresholdMet(loyaltyRecordsOf(d.campaigns[0]))).toBe(false);
    d = setLoyaltyScore(d, 'c', 'r1', 0, 4, 2);
    expect(crewMutinyThresholdMet(loyaltyRecordsOf(d.campaigns[0]))).toBe(true);
  });
  it('is false for an empty crew', () => {
    expect(crewMutinyThresholdMet([])).toBe(false);
  });
});

describe('persistence', () => {
  it('round-trips loyalty records and the max override', () => {
    let d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 10, now: 1 });
    d = setLoyaltyMaxOverride(d, 'c', 12, 2);
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext).toEqual(d.campaigns[0].ext);
  });

  it('loads an old save with no loyalty data unchanged', () => {
    const old = JSON.stringify(base());
    const parsed = parseDmData(old);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.campaigns[0].ext).toBeUndefined();
  });

  it('drops junk loyalty records and clamps scores', () => {
    const d = addLoyaltyRecord(base(), 'c', { id: 'r1', name: 'Grondar', max: 10, now: 1 });
    const junk = JSON.parse(JSON.stringify(d));
    junk.campaigns[0].ext.loyalty = [
      { id: 'r1', name: 'Grondar', score: 999, log: [] },
      { name: 'no id' },
      { id: 'r1', name: 'dup', score: 1, log: [] },
    ];
    const cleaned = parseDmData(JSON.stringify(junk));
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) {
      const recs = loyaltyRecordsOf(cleaned.data.campaigns[0]);
      expect(recs).toHaveLength(1);
      expect(recs[0].score).toBe(20);
    }
  });
});
