/**
 * Chase tracker (DMG 2024 "Chases", printed pp.52-54, Docs/DungeonMastersGuide.md L2040-2150).
 *
 * RULES:
 *  - Dashing: a participant can take the Dash action a number of times equal to 3 plus its Constitution
 *    modifier (minimum of once). Each additional Dash needs a DC 10 Constitution saving throw at the end of
 *    its turn or the participant gains 1 Exhaustion level.
 *  - Track the distance between the quarry and the pursuers; the pursuer closest to the quarry is the lead.
 *  - Ending a chase: on Initiative count 0 each round the quarry makes a Dexterity (Stealth) check. If the
 *    quarry is never out of the lead pursuer's sight the check fails automatically. Otherwise the quarry
 *    escapes if the total is greater than the highest Passive Perception among the pursuers. Escape Factors
 *    give Advantage or Disadvantage.
 *  - Complications: each participant rolls 1d12 at the end of its turn on the Urban or Wilderness table.
 * Nothing here rolls on its own, and no Constitution modifier is ever assumed: it is typed in when unknown.
 */
import type { DmCampaign, DmChase, DmChaseParticipant, DmCombatant, DmCustomMonster, DmEncounter } from '../types/dm';
import { CHASE_COMPLICATIONS, complicationFor, type ChaseKind } from '../data/dmg-chase';
import { abilityModifier } from './abilities';
import { effectiveAbilityScores } from './feats';
import { memberStats } from './dm-campaign';
import { resolveCombatantStatBlock } from './dm-library';
import type { Breakdown } from './breakdown';
import { rollDie } from './dice';
import type { RNG } from './random';

export const MAX_CHASE_PARTICIPANTS = 30;

export function createChase(kind: ChaseKind = 'urban'): DmChase {
  return { kind, round: 1, participants: [] };
}

/** Dash limit: 3 plus the Constitution modifier, minimum of once (DMG 2024 "Dashing"). Undefined until the modifier is known. */
export function dashLimit(conMod: number | null): Breakdown | undefined {
  if (conMod === null) return undefined;
  const sum = 3 + conMod;
  const components = [
    { label: 'Base', value: 3 },
    { label: 'Constitution modifier', value: conMod },
  ];
  if (sum < 1) components.push({ label: 'Raised to the minimum of once', value: 1 - sum });
  return { total: Math.max(1, sum), components };
}

/** Whether the participant's next Dash is beyond its limit (so a DC 10 Constitution save at the end of its turn is needed). */
export function nextDashNeedsSave(p: DmChaseParticipant): boolean {
  const limit = dashLimit(p.conMod);
  return limit !== undefined && p.dashes >= limit.total;
}

function mapParticipant(chase: DmChase, id: string, fn: (p: DmChaseParticipant) => DmChaseParticipant): DmChase {
  return { ...chase, participants: chase.participants.map((p) => (p.id === id ? fn(p) : p)) };
}

export function addParticipant(chase: DmChase, p: DmChaseParticipant): DmChase {
  if (chase.participants.length >= MAX_CHASE_PARTICIPANTS || chase.participants.some((x) => x.id === p.id)) return chase;
  return { ...chase, participants: [...chase.participants, p] };
}

export function removeParticipant(chase: DmChase, id: string): DmChase {
  return { ...chase, participants: chase.participants.filter((p) => p.id !== id) };
}

export function updateParticipant(chase: DmChase, id: string, patch: Partial<Omit<DmChaseParticipant, 'id'>>): DmChase {
  return mapParticipant(chase, id, (p) => ({ ...p, ...patch }));
}

/** Count one Dash action. */
export function takeDash(chase: DmChase, id: string): DmChase {
  return mapParticipant(chase, id, (p) => ({ ...p, dashes: Math.min(99, p.dashes + 1) }));
}

export function undoDash(chase: DmChase, id: string): DmChase {
  return mapParticipant(chase, id, (p) => ({ ...p, dashes: Math.max(0, p.dashes - 1) }));
}

/** The pursuer closest to the quarry (smallest distance); the first one listed on a tie. Undefined when no pursuer has a distance. */
export function leadPursuer(chase: DmChase): DmChaseParticipant | undefined {
  let lead: DmChaseParticipant | undefined;
  for (const p of chase.participants) {
    if (p.role !== 'pursuer' || p.distance === undefined) continue;
    if (lead === undefined || (lead.distance ?? Infinity) > p.distance) lead = p;
  }
  return lead;
}

/** The highest Passive Perception among the pursuers whose value is known, with the number of pursuers it was read from. */
export function highestPursuerPerception(chase: DmChase): { value: number; of: string } | undefined {
  let best: DmChaseParticipant | undefined;
  for (const p of chase.participants) {
    if (p.role !== 'pursuer' || p.passivePerception === undefined) continue;
    if (best === undefined || (best.passivePerception ?? 0) < p.passivePerception) best = p;
  }
  return best?.passivePerception === undefined ? undefined : { value: best.passivePerception, of: best.name };
}

/** Roll 1d12 on the chase's complication table (DMG 2024 "Chase Complications"). */
export function rollComplication(chase: DmChase, rng: RNG): DmChase {
  const roll = rollDie(rng, 12);
  const row = complicationFor(chase.kind, roll);
  return { ...chase, lastComplication: { roll, text: row?.text ?? '' } };
}

export function nextChaseRound(chase: DmChase): DmChase {
  const { lastComplication: _gone, ...rest } = chase;
  void _gone;
  return { ...rest, round: Math.min(999, chase.round + 1) };
}

export function setChaseKind(chase: DmChase, kind: ChaseKind): DmChase {
  const { lastComplication: _gone, ...rest } = chase;
  void _gone;
  return { ...rest, kind };
}

/** How many rows the table has for a chase kind (the printed tables cover 1d12 completely). */
export function complicationCoverage(kind: ChaseKind): number {
  return CHASE_COMPLICATIONS[kind].reduce((n, r) => n + (r.to - r.from + 1), 0);
}

/** Passive Perception printed in a library senses line ("Darkvision 60 ft., Passive Perception 12"). */
function passiveFromSenses(senses: string): number | undefined {
  const m = /Passive Perception\s+(\d+)/i.exec(senses);
  return m ? Number(m[1]) : undefined;
}

/**
 * A chase participant for a combatant. The Constitution modifier is read from the imported character or the
 * stat block; a manual party member or a combatant without a stat block gets null (the DM types it in).
 */
export function participantFromCombatant(
  c: DmCombatant,
  campaign: Pick<DmCampaign, 'party'>,
  enc: Pick<DmEncounter, 'customMonsterSnapshots'>,
  customMonsters: readonly DmCustomMonster[],
  role: DmChaseParticipant['role'],
): DmChaseParticipant {
  const base: DmChaseParticipant = { id: c.id, name: c.name, role, conMod: null, dashes: 0 };
  if (c.kind === 'pc' && c.memberId) {
    const member = campaign.party.find((m) => m.id === c.memberId);
    const stats = member ? memberStats(member) : undefined;
    const conMod = member?.character ? abilityModifier(effectiveAbilityScores(member.character).con) : null;
    return { ...base, conMod, ...(stats ? { passivePerception: stats.passivePerception.total } : {}) };
  }
  const resolved = resolveCombatantStatBlock(c, enc, customMonsters);
  const con = resolved?.monster.abilities.con;
  const passive = resolved ? passiveFromSenses(resolved.monster.senses) : undefined;
  return { ...base, conMod: con === undefined ? null : abilityModifier(con), ...(passive !== undefined ? { passivePerception: passive } : {}) };
}
