import type { DmCampaign, DmCombatant, DmEncounter } from '../types/dm';
import { memberStats } from './dm-campaign';
import { difficultyFit, encounterXp, fitLabel, xpBudget, type BudgetMember } from './dm-balance';
import { DIFFICULTIES, DIFFICULTY_LABELS, type EncounterDifficulty } from '../data/xp-tables';
import type { Breakdown } from './breakdown';

/** Budget for the characters in a fight, or the whole party until some are added. */
export function budgetMembersFor(campaign: DmCampaign, combatants: DmCombatant[]): BudgetMember[] {
  const inFight: BudgetMember[] = combatants.flatMap((c) => {
    const m = c.kind === 'pc' && c.memberId ? campaign.party.find((p) => p.id === c.memberId) : undefined;
    const s = m ? memberStats(m) : undefined;
    return s ? [{ name: c.name, level: s.level }] : [];
  });
  if (inFight.length > 0) return inFight;
  return campaign.party.flatMap((m) => {
    const s = memberStats(m);
    return s ? [{ name: m.name, level: s.level }] : [];
  });
}

/** Encounter XP and where it sits against the DMG 2024 budgets (same math as the balance card). */
export function encounterSummary(campaign: DmCampaign, e: DmEncounter) {
  const xpBreakdown = encounterXp(e.combatants).total;
  const xp = xpBreakdown.total;
  const [low, moderate, high] = DIFFICULTIES.map((d) => xpBudget(budgetMembersFor(campaign, e.combatants), d).total);
  return { xp, xpBreakdown, fit: fitLabel(difficultyFit(xp, { low, moderate, high })) };
}

/**
 * The XP still unspent in an encounter against one difficulty's budget (DMG 2024 ch.4 "XP Budget per Character"):
 * the budget minus the creatures' XP so far. Null when there is no party to build a budget from. Negative when over.
 */
export function remainingXp(campaign: DmCampaign, e: DmEncounter, difficulty: EncounterDifficulty): Breakdown | null {
  const members = budgetMembersFor(campaign, e.combatants);
  if (members.length === 0) return null;
  const budget = xpBudget(members, difficulty).total;
  const used = encounterXp(e.combatants).total.total;
  return {
    total: budget - used,
    components: [
      { label: `${DIFFICULTY_LABELS[difficulty]} budget`, value: budget },
      { label: 'XP already in the encounter', value: -used },
    ],
    note: 'Creatures that fit have an XP value no higher than this.',
  };
}