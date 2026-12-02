/**
 * Optional rules for a Dungeon Master campaign. Each rule is opt-in per campaign and off by default; an absent
 * `ext.rules` object means every rule is off. Turning a rule off hides its tools and keeps its data.
 *
 * This module only holds the switches and where each rule is defined. The rules themselves are implemented
 * where they are used (and cite their own book sections there).
 */
import type { DmCampaign, DmData, DmOptionalRules } from '../types/dm';

export type OptionalRuleId = keyof DmOptionalRules;

export interface OptionalRuleInfo {
  id: OptionalRuleId;
  label: string;
  /** One line saying what turning the rule on adds. */
  description: string;
  /** The book and section that defines the rule. */
  citation: string;
}

/** In display order. DMG = Dungeon Master's Guide (2024); Tasha's = Tasha's Cauldron of Everything (2020). */
export const RULE_INFO: readonly OptionalRuleInfo[] = [
  {
    id: 'loyalty',
    label: 'Loyalty',
    description: 'Track a secret Loyalty Score (0 to 20) for NPC party members.',
    citation: "DMG 2024, \"NPCs as Party Members\", \"Loyalty\"",
  },
  {
    id: 'renown',
    label: 'Renown',
    description: 'Track the standing of the party or a character with a faction or other group.',
    citation: 'DMG 2024, "Renown"',
  },
  {
    id: 'bastions',
    label: 'Bastions',
    description: "Track player characters' Bastions and their Bastion turns.",
    citation: 'DMG 2024, chapter 8, "Bastions"',
  },
  {
    id: 'initiativeScores',
    label: 'Initiative scores',
    description: 'Offer Initiative scores (10 plus the modifier) as an alternative to rolling Initiative.',
    citation: 'DMG 2024, "Using Initiative Scores"',
  },
  {
    id: 'mobAttacks',
    label: 'Mob attacks',
    description: 'Show a helper for resolving the attacks of a large group of monsters.',
    citation: 'DMG 2024, "Mobs"',
  },
  {
    id: 'sidekicks',
    label: 'Sidekicks',
    description: 'Make Expert, Spellcaster and Warrior sidekick tools available.',
    citation: "Tasha's Cauldron of Everything, ch. 4 \"Dungeon Master's Tools\", \"Sidekicks\"",
  },
  {
    id: 'patrons',
    label: 'Group patrons',
    description: 'Make group patron tools available.',
    citation: "Tasha's Cauldron of Everything, ch. 2 \"Group Patrons\"",
  },
  {
    id: 'sessionZeroTasha',
    label: 'Session Zero extras',
    description: 'Add the extra Session Zero prompts to the Session Zero sheet.',
    citation: "Tasha's Cauldron of Everything, ch. 4 \"Dungeon Master's Tools\", \"Session Zero\"",
  },
];

/** Every rule with its on/off state for a campaign. Absent means off. */
export function rulesOf(campaign: Pick<DmCampaign, 'ext'> | undefined): Record<OptionalRuleId, boolean> {
  const stored = campaign?.ext?.rules;
  const out = {} as Record<OptionalRuleId, boolean>;
  for (const r of RULE_INFO) out[r.id] = stored?.[r.id] === true;
  return out;
}

/** Switch one rule on or off for a campaign. Other settings and stored data are untouched. */
export function setRule(data: DmData, campaignId: string, id: OptionalRuleId, on: boolean, now: number): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) =>
      c.id === campaignId
        ? { ...c, updatedAt: now, ext: { ...c.ext, rules: { ...c.ext?.rules, [id]: on } } }
        : c,
    ),
  };
}
