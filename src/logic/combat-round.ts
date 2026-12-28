/**
 * The simple fight tracker behind the Combat page. The player resolves the fight
 * at the table, so the app tracks only what is useful to count: whether a fight is
 * on, the round number, the player's own Initiative result, and the timers on
 * conditions and effects. It does not run turns or an initiative order.
 *
 * "Next round" is the one thing that moves time: it adds 1 to the round and takes
 * one round off every timed condition (logic/condition-duration.ts) and every
 * timed effect (logic/combat-effects.ts). It never restores time, so the tick
 * cannot be undone by going back. Starting a fight sets round 1. It also clears the
 * turn chips (Action, Bonus Action, Reaction, Move, Free Object Interaction) below.
 */

import type { Character, CombatState } from '../types/character';
import { advanceRounds } from './condition-duration';
import { advanceEffects } from './combat-effects';
import { getCondition } from '../data/conditions';
import { clearAmmoFired } from './ammunition';

export function isInFight(character: Character): boolean {
  return character.combat?.inCombat === true;
}

/** The current round number (0 when no fight is on). */
export function currentRound(character: Character): number {
  return isInFight(character) ? Math.max(1, character.combat?.round ?? 1) : 0;
}

/** Start a fight at round 1. Does nothing when one is already on. */
export function beginFight(character: Character): Character {
  if (isInFight(character)) return character;
  return { ...character, combat: { inCombat: true, round: 1 } };
}

/** The character's own Initiative result for this fight, if rolled. */
export function initiativeResult(character: Character): number | undefined {
  const v = character.combat?.initiative;
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** Record the Initiative result, starting the fight if one is not on yet. */
export function recordInitiative(character: Character, total: number): Character {
  if (!Number.isFinite(total)) return character;
  const started = beginFight(character);
  const combat = started.combat as CombatState;
  return { ...started, combat: { ...combat, initiative: Math.trunc(total) } };
}

/** The five advisory turn chips, in display order (PHB 2024 "Your Turn" L880-909, "Reactions" L620-623). */
export const TURN_CHIPS = [
  { key: 'actionUsed', label: 'Action' },
  { key: 'bonusUsed', label: 'Bonus Action' },
  { key: 'reactionUsed', label: 'Reaction' },
  { key: 'moveUsed', label: 'Move' },
  { key: 'objectInteractionUsed', label: 'Free Object Interaction' },
] as const;

export type TurnChipKey = (typeof TURN_CHIPS)[number]['key'];

/** Whether a turn chip is ticked. Chips are advisory and never disable anything. */
export function turnChipUsed(character: Character, key: TurnChipKey): boolean {
  return character.combat?.turn?.[key] === true;
}

/**
 * Tick or untick one turn chip. Ticking one with no fight on starts the fight at round 1
 * (the chips and the round counter share the same fight state). An unticked chip is
 * removed rather than stored as false, and an empty `turn` is dropped.
 */
export function toggleTurnChip(character: Character, key: TurnChipKey): Character {
  const started = beginFight(character);
  const combat = started.combat as CombatState;
  const turn = { ...combat.turn };
  if (turn[key] === true) delete turn[key];
  else turn[key] = true;
  const next: CombatState = { ...combat };
  if (Object.keys(turn).length > 0) next.turn = turn;
  else delete next.turn;
  return { ...started, combat: next };
}

/**
 * Clean a stored `combat` value from an older save or share code. Keeps the round,
 * Initiative and the turn chips; drops the retired roster fields (`combatants`,
 * `activeIndex`) and the retired `turn.movementUsed` and `turn.dashes`. Returns
 * undefined when nothing usable remains.
 */
export function sanitizeCombat(value: unknown): CombatState | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (typeof raw.inCombat !== 'boolean') return undefined;
  const round = typeof raw.round === 'number' && Number.isInteger(raw.round) && raw.round >= 1 ? Math.min(raw.round, 9999) : 1;
  const out: CombatState = { inCombat: raw.inCombat, round };
  if (typeof raw.tickedThroughRound === 'number' && Number.isInteger(raw.tickedThroughRound) && raw.tickedThroughRound >= 0) {
    out.tickedThroughRound = Math.min(raw.tickedThroughRound, 9999);
  }
  if (typeof raw.initiative === 'number' && Number.isFinite(raw.initiative)) out.initiative = Math.trunc(raw.initiative);
  if (raw.turn !== null && typeof raw.turn === 'object' && !Array.isArray(raw.turn)) {
    const t = raw.turn as Record<string, unknown>;
    const turn: NonNullable<CombatState['turn']> = {};
    for (const { key } of TURN_CHIPS) if (t[key] === true) turn[key] = true;
    if (Object.keys(turn).length > 0) out.turn = turn;
  }
  return out;
}

export interface NextRoundResult {
  character: Character;
  round: number;
  /** Names of the conditions and effects that ran out this round. */
  expired: string[];
}

/** Move to the next round and take a round off every timed condition and effect. */
export function nextRound(character: Character): NextRoundResult {
  // No fight yet: starting one is the whole step (round 1, nothing to count down).
  if (!isInFight(character)) return { character: beginFight(character), round: 1, expired: [] };
  const started = character;
  const combat = started.combat as CombatState;
  const round = combat.round + 1;
  const before = (started.conditions ?? []).map((c) => c.id);
  // A new round clears the turn chips (O19).
  const nextCombat: CombatState = { ...combat, round, tickedThroughRound: Math.max(round, combat.tickedThroughRound ?? 0) };
  delete nextCombat.turn;
  let next: Character = { ...started, combat: nextCombat };
  next = advanceRounds(next, 1);
  const goneConditions = before
    .filter((id) => !(next.conditions ?? []).some((c) => c.id === id))
    .map((id) => getCondition(id)?.name ?? id);
  const effects = advanceEffects(next, 1);
  return {
    character: effects.character,
    round,
    expired: [...goneConditions, ...effects.expired],
  };
}

/** End the fight: clears the round, the Initiative result and the ammunition fired count. Timers keep their values. */
export function endFight(character: Character): Character {
  const next = { ...clearAmmoFired(character) };
  delete next.combat;
  return next;
}
