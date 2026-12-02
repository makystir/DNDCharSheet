/**
 * A private Session Zero / Game Expectations sheet (DMG 2024 "Using the Game Expectations Sheet", pp.14-15 (sheet on p.14, "Using the Game Expectations Sheet" on p.15), and
 * "Session Zero" ch.1). The DMG sheet's own fields are: Game Theme and Flavor; Potentially Sensitive Elements;
 * Player's Hopes and Expectations; At-the-Table Concerns; and Limits (hard = don't mention or include, soft =
 * handle with care or off-camera). This is DM-private bookkeeping, not a game rule, so it is kept local-only and
 * is never included in a share code or in a campaign export unless the DM explicitly opts in.
 *
 * Tasha's Cauldron of Everything (2020, 5e, ch.4 "Session Zero") adds extra prompts for building party
 * relationships (how the characters know each other, whether they have a patron). These are offered only when
 * the `sessionZeroTasha` optional rule is on, as additional fields, never replacing the DMG ones.
 */
import type { DmCampaign, DmData, DmSessionZero } from '../types/dm';

export const MAX_FIELD_VALUE = 4000;

export interface SessionZeroField {
  key: string;
  label: string;
  hint?: string;
  multiline?: boolean;
}

/** DMG 2024 pp.14-15 (sheet on p.14, "Using the Game Expectations Sheet" on p.15) "Game Expectations" sheet fields, in the sheet's own order. */
export const DMG_SESSION_ZERO_FIELDS: readonly SessionZeroField[] = [
  { key: 'theme', label: 'Game theme and flavor', hint: 'What direction do you envision for this game?', multiline: true },
  { key: 'sensitive', label: 'Potentially sensitive elements', hint: 'Examples: spiders, snakes, demons, romance, mind control', multiline: true },
  {
    key: 'limits',
    label: 'Hard and soft limits',
    hint: "X = hard limit (don't mention or include); ? = soft limit (handle with care or off-camera)",
    multiline: true,
  },
  { key: 'hopes', label: "Players' hopes and expectations", hint: 'What do you want to see in this campaign?', multiline: true },
  { key: 'concerns', label: 'At-the-table concerns', hint: 'Examples: shouting, swearing, alcohol, sharing dice', multiline: true },
];

/** Tasha's Cauldron of Everything 2020 (5e, 2014 rules), ch.4 "Session Zero": party-relationship prompts. */
export const TASHA_SESSION_ZERO_FIELDS: readonly SessionZeroField[] = [
  { key: 'tasha-howMet', label: 'How do the characters know each other?', multiline: true },
  { key: 'tasha-together', label: 'What keeps the characters together as a party?', multiline: true },
  { key: 'tasha-patron', label: 'Does the group have a patron?', multiline: true },
];

export function sessionZeroOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmSessionZero {
  return campaign?.ext?.sessionZero ?? { fields: {} };
}

export function setSessionZeroField(data: DmData, campaignId: string, key: string, value: string, now: number): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const current = sessionZeroOf(c);
      const fields = { ...current.fields, [key]: value.slice(0, MAX_FIELD_VALUE) };
      return { ...c, updatedAt: now, ext: { ...c.ext, sessionZero: { fields } } };
    }),
  };
}
