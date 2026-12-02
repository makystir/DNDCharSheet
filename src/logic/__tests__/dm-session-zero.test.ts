import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { campaignExportData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';
import { DMG_SESSION_ZERO_FIELDS, TASHA_SESSION_ZERO_FIELDS, sessionZeroOf, setSessionZeroField } from '../dm-session-zero';

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });

describe('DMG 2024 "Game Expectations" sheet (p.14-15)', () => {
  it('starts with no fields set', () => {
    expect(sessionZeroOf(base().campaigns[0])).toEqual({ fields: {} });
  });

  it('stores a field value, capped at the max length', () => {
    let d = setSessionZeroField(base(), 'c', 'theme', 'Grim fantasy', 1);
    expect(sessionZeroOf(d.campaigns[0]).fields.theme).toBe('Grim fantasy');
    d = setSessionZeroField(d, 'c', 'limits', 'x'.repeat(10000), 2);
    expect(sessionZeroOf(d.campaigns[0]).fields.limits.length).toBe(4000);
  });

  it('has the five printed sheet fields', () => {
    expect(DMG_SESSION_ZERO_FIELDS.map((f) => f.key)).toEqual(['theme', 'sensitive', 'limits', 'hopes', 'concerns']);
  });

  it("Tasha's extras are separate from the DMG fields", () => {
    expect(TASHA_SESSION_ZERO_FIELDS.length).toBeGreaterThan(0);
    expect(TASHA_SESSION_ZERO_FIELDS.every((f) => !DMG_SESSION_ZERO_FIELDS.some((d) => d.key === f.key))).toBe(true);
  });
});

describe('private: never included in a campaign export unless opted in', () => {
  it('is left out of exportCampaignJson by default', () => {
    const d = setSessionZeroField(base(), 'c', 'theme', 'Secret plans', 1);
    const doc = campaignExportData(d, 'c');
    expect(doc?.campaigns[0].ext?.sessionZero).toBeUndefined();
  });

  it('is included only when the DM opts in', () => {
    const d = setSessionZeroField(base(), 'c', 'theme', 'Secret plans', 1);
    const doc = campaignExportData(d, 'c', true);
    expect(doc?.campaigns[0].ext?.sessionZero).toEqual({ fields: { theme: 'Secret plans' } });
  });
});

describe('persistence', () => {
  it('round-trips the Session Zero sheet', () => {
    const d = setSessionZeroField(base(), 'c', 'theme', 'Grim fantasy', 1);
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext).toEqual(d.campaigns[0].ext);
  });

  it('loads an old save with no Session Zero sheet unchanged', () => {
    const parsed = parseDmData(JSON.stringify(base()));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.campaigns[0].ext).toBeUndefined();
  });

  it('drops a Session Zero sheet with no usable fields', () => {
    const junk = JSON.parse(JSON.stringify(setSessionZeroField(base(), 'c', 'theme', 'x', 1)));
    junk.campaigns[0].ext.sessionZero = { fields: { '': 'nope', good: 5 } };
    const cleaned = parseDmData(JSON.stringify(junk));
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) expect(cleaned.data.campaigns[0].ext).toBeUndefined();
  });
});
