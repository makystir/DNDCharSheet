/**
 * DM-mode Loyalty trackers for NPC party members and hirelings (DMG 2024 "NPCs as Party Members", "Loyalty",
 * p.57-58). Shown only when `rules.loyalty` is on (gated by the Optional rules panel). Each tracker is secret DM
 * bookkeeping: the score is hidden from the player-facing views and never included in a share code.
 *
 * The scale, maximum, starting value, change amounts and bands reuse the same pure functions the player-facing
 * Companions page uses (`src/logic/companions.ts`), so both places agree on the rule. This module only adds the
 * per-campaign storage (a list of trackers) and the party-wide Charisma maximum.
 *
 * Crew Loyalty and Mutiny (DMG 2024 "Loyalty"): if at least half of a named group's trackers are at 0, the crew
 * turns Hostile and stages a mutiny (or, if berthed, disloyal members leave and never return). This module only
 * reports whether that condition holds; it does not resolve the encounter.
 */
import type { Character } from '../types/character';
import type { DmCampaign, DmData, DmLoyaltyLogEntry, DmLoyaltyRecord, DmPartyMember } from '../types/dm';
import { effectiveAbilityScores } from './feats';
import { adjustLoyalty, clampLoyalty, LOYALTY_CHANGES, loyaltyBand, loyaltyMaximum, loyaltyStart } from './companions';
import type { LoyaltyBand } from './companions';
import type { Breakdown } from './breakdown';
import { rollDice } from './dice';
import type { RNG } from './random';

export const MAX_LOYALTY_RECORDS = 200;
export const MAX_LOYALTY_LOG = 50;
export const MAX_LOYALTY_NAME = 80;

export function loyaltyRecordsOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmLoyaltyRecord[] {
  return campaign?.ext?.loyalty ?? [];
}

/** The highest Charisma score among imported party members, or undefined if none has a character attached. */
function highestPartyCharisma(party: readonly DmPartyMember[]): number | undefined {
  let best: number | undefined;
  for (const m of party) {
    if (m.source !== 'imported' || !m.character) continue;
    const cha = effectiveAbilityScores(m.character as Character).cha;
    if (best === undefined || cha > best) best = cha;
  }
  return best;
}

/**
 * The Loyalty maximum for a campaign's party (DMG p.57: highest Charisma score in the party), with its breakdown.
 * Manual-only parties have no Charisma score, so a DM-entered override is required; when present, the override
 * always wins (it is how the DM corrects or supplies the number).
 */
export function loyaltyMaximumFor(campaign: Pick<DmCampaign, 'party' | 'ext'>): { max: number; breakdown: Breakdown; needsOverride: boolean } {
  const override = campaign.ext?.loyaltyMaxOverride;
  const hasOverride = override !== undefined && Number.isFinite(override);
  const highest = highestPartyCharisma(campaign.party);
  const base = hasOverride ? override : (highest ?? 0);
  const max = loyaltyMaximum(base, hasOverride ? override : undefined);
  const components = [
    {
      label: hasOverride ? 'DM override' : highest !== undefined ? 'Highest Charisma in the party' : 'No party member has a Charisma score',
      value: base,
    },
  ];
  if (max !== base) components.push({ label: 'Capped to the 0-20 Loyalty scale', value: max - base });
  return { max, breakdown: { total: max, components }, needsOverride: !hasOverride && highest === undefined };
}

export function setLoyaltyMaxOverride(data: DmData, campaignId: string, value: number | undefined, now: number): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const ext = { ...c.ext };
      if (value === undefined || !Number.isFinite(value)) delete ext.loyaltyMaxOverride;
      else ext.loyaltyMaxOverride = clampLoyalty(Math.trunc(value), 20);
      return { ...c, updatedAt: now, ext };
    }),
  };
}

function withLoyalty(data: DmData, campaignId: string, now: number, fn: (records: DmLoyaltyRecord[]) => DmLoyaltyRecord[]): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) =>
      c.id === campaignId ? { ...c, updatedAt: now, ext: { ...c.ext, loyalty: fn(loyaltyRecordsOf(c)) } } : c,
    ),
  };
}

export function addLoyaltyRecord(
  data: DmData,
  campaignId: string,
  input: { id: string; name: string; noteId?: string; max: number; now: number },
): DmData {
  return withLoyalty(data, campaignId, input.now, (records) => {
    if (records.length >= MAX_LOYALTY_RECORDS) return records;
    const score = loyaltyStart(input.max);
    const record: DmLoyaltyRecord = {
      id: input.id,
      name: input.name.trim().slice(0, MAX_LOYALTY_NAME) || 'NPC',
      score,
      ...(input.noteId ? { noteId: input.noteId } : {}),
      log: [{ at: input.now, label: `Starting score (half of ${input.max})`, score }],
      createdAt: input.now,
      updatedAt: input.now,
    };
    return [...records, record];
  });
}

export function removeLoyaltyRecord(data: DmData, campaignId: string, id: string, now: number): DmData {
  return withLoyalty(data, campaignId, now, (records) => records.filter((r) => r.id !== id));
}

export function restoreLoyaltyRecord(data: DmData, campaignId: string, record: DmLoyaltyRecord, now: number): DmData {
  return withLoyalty(data, campaignId, now, (records) => (records.some((r) => r.id === record.id) ? records : [...records, record]));
}

function logged(record: DmLoyaltyRecord, label: string, score: number, now: number): DmLoyaltyRecord {
  const entry: DmLoyaltyLogEntry = { at: now, label, score };
  return { ...record, score, log: [...record.log, entry].slice(-MAX_LOYALTY_LOG), updatedAt: now };
}

/** Set a record's score directly (the DM typing a number), clamped to 0..max. */
export function setLoyaltyScore(data: DmData, campaignId: string, id: string, score: number, max: number, now: number): DmData {
  return withLoyalty(data, campaignId, now, (records) =>
    records.map((r) => (r.id === id ? logged(r, `Set to ${clampLoyalty(score, max)}`, clampLoyalty(score, max), now) : r)),
  );
}

/** Apply one of the book's three Loyalty changes (DMG p.58), rolling its dice. */
export function rollLoyaltyChange(
  data: DmData,
  campaignId: string,
  id: string,
  changeId: (typeof LOYALTY_CHANGES)[number]['id'],
  max: number,
  now: number,
  rng: RNG,
): { data: DmData; rollText: string } {
  const change = LOYALTY_CHANGES.find((c) => c.id === changeId);
  if (!change) return { data, rollText: '' };
  const result = rollDice(change.dice, rng);
  const delta = change.sign * result.total;
  let rollText = '';
  const next = withLoyalty(data, campaignId, now, (records) =>
    records.map((r) => {
      if (r.id !== id) return r;
      const score = adjustLoyalty(r.score, delta, max);
      rollText = `${change.label}: rolled ${change.dice} = ${result.total} (${delta >= 0 ? '+' : ''}${delta}), now ${score}.`;
      return logged(r, rollText, score, now);
    }),
  );
  return { data: next, rollText };
}

export function loyaltyBandLabel(band: LoyaltyBand): string {
  switch (band) {
    case 'risks-anything':
      return 'Risks anything for the party';
    case 'tenuous':
      return 'Tenuously faithful';
    case 'disloyal':
      return 'No longer acts in the party\u2019s interest';
  }
}

export { loyaltyBand, LOYALTY_CHANGES };
export type { LoyaltyBand };

/**
 * Crew Loyalty and Mutiny (DMG p.58): true when at least half of the given records are at 0. The caller decides
 * which records make up "the crew" (e.g. every tracker, or a DM-chosen subset).
 */
export function crewMutinyThresholdMet(records: readonly DmLoyaltyRecord[]): boolean {
  if (records.length === 0) return false;
  const atZero = records.filter((r) => r.score <= 0).length;
  return atZero * 2 >= records.length;
}
