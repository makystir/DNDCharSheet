import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';
import {
  LEVEL_BASED_RENOWN,
  RENOWN_GAINS,
  adjustRenown,
  levelBasedEquivalent,
  removeRenownRecord,
  renownRecordFor,
  renownRecordsOf,
  setRenownScore,
} from '../dm-renown';

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });

describe('DMG 2024 "Renown" (p.92)', () => {
  it('starts a faction/scope pair at 0 and never drops below 0', () => {
    let d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: -5, now: 1 });
    expect(renownRecordFor(renownRecordsOf(d.campaigns[0]), 'f1', 'party')?.score).toBe(0);
    d = adjustRenown(d, 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 2, now: 2 });
    d = adjustRenown(d, 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: -10, now: 3 });
    expect(renownRecordFor(renownRecordsOf(d.campaigns[0]), 'f1', 'party')?.score).toBe(0);
  });

  it('the two printed gains are +1 (advanced interests) and +2 (completed a mission)', () => {
    expect(RENOWN_GAINS.map((g) => g.amount)).toEqual([1, 2]);
  });

  it('tracks the party and named members separately for the same faction', () => {
    let d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 5, now: 1 });
    d = adjustRenown(d, 'c', { id: 'r2', factionId: 'f1', scope: 'Thelra', delta: 10, now: 2 });
    const recs = renownRecordsOf(d.campaigns[0]);
    expect(recs.find((r) => r.scope === 'party')?.score).toBe(5);
    expect(recs.find((r) => r.scope === 'Thelra')?.score).toBe(10);
  });

  it('setRenownScore sets a value directly, clamped to 0+', () => {
    let d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 1, now: 1 });
    const id = renownRecordsOf(d.campaigns[0])[0].id;
    d = setRenownScore(d, 'c', id, -3, 2);
    expect(renownRecordsOf(d.campaigns[0])[0].score).toBe(0);
    d = setRenownScore(d, 'c', id, 42, 3);
    expect(renownRecordsOf(d.campaigns[0])[0].score).toBe(42);
  });

  it('removes a record', () => {
    let d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 1, now: 1 });
    const id = renownRecordsOf(d.campaigns[0])[0].id;
    d = removeRenownRecord(d, 'c', id, 2);
    expect(renownRecordsOf(d.campaigns[0])).toHaveLength(0);
  });

  it('Level-Based Renown equivalents read from the page image: 1=L1, 3=L3, 10=L5, 25=L11, 50=L17', () => {
    expect(LEVEL_BASED_RENOWN).toEqual([
      { score: 1, level: 1 },
      { score: 3, level: 3 },
      { score: 10, level: 5 },
      { score: 25, level: 11 },
      { score: 50, level: 17 },
    ]);
    expect(levelBasedEquivalent(0)).toBeNull();
    expect(levelBasedEquivalent(1)).toBe(1);
    expect(levelBasedEquivalent(9)).toBe(3);
    expect(levelBasedEquivalent(50)).toBe(17);
    expect(levelBasedEquivalent(1000)).toBe(17);
  });
});

describe('persistence', () => {
  it('round-trips renown records', () => {
    const d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 3, now: 1 });
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext).toEqual(d.campaigns[0].ext);
  });

  it('loads an old save with no renown data unchanged', () => {
    const parsed = parseDmData(JSON.stringify(base()));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.campaigns[0].ext).toBeUndefined();
  });

  it('drops junk renown records (missing ids, negative scores)', () => {
    const d = adjustRenown(base(), 'c', { id: 'r1', factionId: 'f1', scope: 'party', delta: 3, now: 1 });
    const junk = JSON.parse(JSON.stringify(d));
    junk.campaigns[0].ext.renown = [
      { id: 'r1', factionId: 'f1', scope: 'party', score: -9 },
      { id: 'r2', scope: 'party', score: 5 },
      { factionId: 'f1', scope: 'party', score: 5 },
    ];
    const cleaned = parseDmData(JSON.stringify(junk));
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) {
      const recs = renownRecordsOf(cleaned.data.campaigns[0]);
      expect(recs).toHaveLength(1);
      expect(recs[0].score).toBe(0);
    }
  });
});
