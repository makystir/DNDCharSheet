import { describe, it, expect } from 'vitest';
import type { DmCampaign, DmCombatant, DmEncounter } from '../../types/dm';
import { remainingXp } from '../dm-encounter-summary';
import { DEFAULT_MANUAL_STATS, addManualMember, createCampaign, emptyDmData } from '../dm-campaign';
import { createEncounter } from '../dm-encounter';
import { XP_BUDGET_PER_CHARACTER } from '../../data/xp-tables';

function campaignWithParty(levels: number[]): DmCampaign {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
  levels.forEach((level, i) => {
    d = addManualMember(d, 'c', { id: `m${i}`, name: `P${i}`, stats: { ...DEFAULT_MANUAL_STATS, level }, now: 1 });
  });
  return d.campaigns[0];
}
describe('remainingXp', () => {
  it('is null when there is no party to build a budget from', () => {
    const c = campaignWithParty([]);
    expect(remainingXp(c, createEncounter('e', 'E', 1), 'moderate')).toBeNull();
  });

  it('is the difficulty budget minus the XP already in the encounter, with both parts listed', () => {
    const c = campaignWithParty([3, 3]);
    const e: DmEncounter = createEncounter('e', 'E', 1);
    const goblin = { id: 'g', kind: 'monster', name: 'Goblin', xp: 50 } as unknown as DmCombatant;
    const withMonster = { ...e, combatants: [goblin] };
    const budget = XP_BUDGET_PER_CHARACTER[2].moderate * 2;
    const r = remainingXp(c, withMonster, 'moderate');
    expect(r).not.toBeNull();
    expect(r?.total).toBe(budget - 50);
    expect(r?.components.map((x) => x.value)).toEqual([budget, -50]);
    expect(r?.components.reduce((s, x) => s + x.value, 0)).toBe(r?.total);
  });

  it('goes negative when the encounter is over the budget', () => {
    const c = campaignWithParty([1]);
    const big = { id: 'g', kind: 'monster', name: 'Dragon', xp: 99999 } as unknown as DmCombatant;
    const r = remainingXp(c, { ...createEncounter('e', 'E', 1), combatants: [big] }, 'low');
    expect(r?.total).toBeLessThan(0);
  });
});