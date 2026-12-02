/**
 * Faction Renown (DMG 2024 "Renown", p.92). Shown only when `rules.renown` is on. A faction is a journal entry of
 * kind 'faction'; a Renown Score (0+, no printed maximum) can be tracked for the party as a whole or per member.
 *
 * Gaining Renown (p.92 "Gaining Renown"): completing a mission that advances the group's interests is +1;
 * completing a mission specifically assigned by (or that directly benefits) the group is +2. Hugely significant
 * quests "might" grant +3 or +4, but the book gives no formula for those, so this module offers +1 and +2 as
 * buttons and a free-form adjustment for anything else; it never invents the "hugely significant" amount.
 *
 * Thresholds (p.92): Recognition at 3+ (Friendly by default, lodging/food in dire circumstances), Perks at 3+
 * (reliable contact, safe house, discount) and 10+ (Potions and Scrolls, a favor, backup) and 50 (a small army, a
 * Rare item, a spellcaster contact, assigning missions). These are DM-discretion guidelines, not automatic game
 * effects, so this module exposes them as reference text only, never as an automatic unlock.
 *
 * Level-Based Renown (p.92, read from the page image because the OCR text is damaged): an optional shortcut that
 * treats a character's level as their Renown Score, for a character who has worked with the group for most of
 * their career. Score 1 = level 1, 3 = level 3, 10 = level 5, 25 = level 11, 50 = level 17.
 */
import type { DmCampaign, DmData, DmRenownRecord, DmRenownScope } from '../types/dm';

export const MAX_RENOWN_RECORDS = 200;
export const RENOWN_MIN = 0;

/** DMG p.92 "Level-Based Renown": Renown Score equivalents by character level, lowest first. */
export const LEVEL_BASED_RENOWN: readonly { score: number; level: number }[] = [
  { score: 1, level: 1 },
  { score: 3, level: 3 },
  { score: 10, level: 5 },
  { score: 25, level: 11 },
  { score: 50, level: 17 },
];

/** DMG p.92 "Gaining Renown": the two printed, fixed-amount ways to gain Renown. */
export const RENOWN_GAINS: readonly { id: string; label: string; amount: number }[] = [
  { id: 'advance', label: "Advanced the group's interests", amount: 1 },
  { id: 'mission', label: 'Completed a mission for (or that benefits) the group', amount: 2 },
];

export const RENOWN_THRESHOLDS: readonly { score: number; text: string }[] = [
  { score: 3, text: 'Recognition: Friendly by default; lodging and food in dire circumstances (p.92 "Recognition").' },
  { score: 3, text: 'Perks: a reliable contact, a safe house, or a discount on gear, at the DM\u2019s discretion (p.92 "Perks").' },
  { score: 10, text: 'Perks: access to Potions and Scrolls, calling in a favor, or backup on dangerous missions (p.92 "Perks").' },
  { score: 50, text: 'Perks: a small army, a Rare magic item, a helpful spellcaster contact, or assigning missions (p.92 "Perks").' },
];

function clampScore(n: number): number {
  return Number.isFinite(n) ? Math.max(RENOWN_MIN, Math.trunc(n)) : RENOWN_MIN;
}

export function renownRecordsOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmRenownRecord[] {
  return campaign?.ext?.renown ?? [];
}

export function renownRecordFor(records: readonly DmRenownRecord[], factionId: string, scope: DmRenownScope): DmRenownRecord | undefined {
  return records.find((r) => r.factionId === factionId && r.scope === scope);
}

function withRenown(data: DmData, campaignId: string, now: number, fn: (records: DmRenownRecord[]) => DmRenownRecord[]): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) =>
      c.id === campaignId ? { ...c, updatedAt: now, ext: { ...c.ext, renown: fn(renownRecordsOf(c)) } } : c,
    ),
  };
}

/** Add `delta` Renown to a faction/scope pair, creating the record at 0 first if it does not exist yet. Never below 0. */
export function adjustRenown(
  data: DmData,
  campaignId: string,
  input: { id: string; factionId: string; scope: DmRenownScope; delta: number; now: number },
): DmData {
  return withRenown(data, campaignId, input.now, (records) => {
    const existing = renownRecordFor(records, input.factionId, input.scope);
    if (existing) {
      return records.map((r) =>
        r === existing ? { ...r, score: clampScore(r.score + input.delta), updatedAt: input.now } : r,
      );
    }
    if (records.length >= MAX_RENOWN_RECORDS) return records;
    const record: DmRenownRecord = {
      id: input.id,
      factionId: input.factionId,
      scope: input.scope,
      score: clampScore(input.delta),
      updatedAt: input.now,
    };
    return [...records, record];
  });
}

export function setRenownScore(data: DmData, campaignId: string, recordId: string, score: number, now: number): DmData {
  return withRenown(data, campaignId, now, (records) =>
    records.map((r) => (r.id === recordId ? { ...r, score: clampScore(score), updatedAt: now } : r)),
  );
}

export function removeRenownRecord(data: DmData, campaignId: string, recordId: string, now: number): DmData {
  return withRenown(data, campaignId, now, (records) => records.filter((r) => r.id !== recordId));
}

/** The highest character level whose Level-Based Renown equivalent is <= the given score, or null below level 1 (score 0). */
export function levelBasedEquivalent(score: number): number | null {
  let level: number | null = null;
  for (const row of LEVEL_BASED_RENOWN) if (score >= row.score) level = row.level;
  return level;
}
