/**
 * Bastions on the DM side (DMG 2024 chapter 8, "Bastions"), shown only when `rules.bastions` is on.
 *
 * A Bastion belongs to a player character. The DM keeps a record per Bastion (owner, level, Bastion Defenders,
 * hirelings, facilities, last turn) and rolls the 1d100 Bastion Events table when the Maintain order is issued.
 * The record mirrors the printed Bastion Tracker sheet (DMG 2024 p.353: Bastion's name, character's name, level,
 * basic facilities, special facilities, Bastion Defenders) so a player-side tracker can reuse the same shape later.
 *
 * Nothing here invents a rule: the table, the event texts and every number come from the book (see
 * `src/data/dmg-bastions/events.ts`).
 */
import type {
  DmBastion,
  DmBastionEventEntry,
  DmBastionFacility,
  DmBastionOrderEntry,
  DmBastionTurnEntry,
  DmCampaign,
  DmData,
} from '../types/dm';
import { BASTION_EVENTS } from '../data/dmg-bastions/events';
import type { BastionEvent } from '../data/dmg-bastions/events';
import { clockOf } from './dm-clock';
import { rollDice, rollDie } from './dice';
import type { RNG } from './random';
export const MAX_BASTIONS = 20;
export const MAX_BASTION_LOG = 100;
export const MAX_BASTION_FACILITIES = 60;
export const MAX_BASTION_ORDERS = 40;
export const MAX_BASTION_DEFENDERS = 999;
export const MAX_BASTION_NAME = 80;
export const MAX_BASTION_NOTE = 300;
export const MAX_BASTION_HIRELINGS = 2000;
export const MAX_EVENT_LINES = 12;
export const MAX_EVENT_LINE = 600;
export function bastionsOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmBastion[] {
  return campaign?.ext?.bastions ?? [];
}
function clampInt(n: number, min: number, max: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : min;
}
// ------------------------------------------------------------------ events
/** The event a 1d100 roll lands on (DMG 2024 p.350). Rolls outside 1-100 are clamped. */
export function eventForRoll(roll: number): BastionEvent {
  const n = clampInt(roll, 1, 100);
  return BASTION_EVENTS.find((e) => n >= e.from && n <= e.to) ?? BASTION_EVENTS[0];
}
/** Roll on the Bastion Events table. `excludeId` rerolls that result (used by Extraordinary Opportunity). */
export function rollBastionEvent(rng: RNG, excludeId?: string): { roll: number; event: BastionEvent } {
  for (let i = 0; i < 1000; i++) {
    const roll = rollDie(rng, 100);
    const event = eventForRoll(roll);
    if (event.id !== excludeId) return { roll, event };
  }
  // Unreachable with a real RNG; keeps a stubbed RNG that always returns the excluded roll from looping forever.
  return { roll: 1, event: BASTION_EVENTS[0] };
}
export interface EventContext {
  /** Bastion Defenders on the roster now. */
  defenders: number;
  /** An Armory is stocked: roll 1d8 in place of each d6 for Bastion Defenders lost (DMG 2024 Armory, p.339). */
  armoryStocked?: boolean;
  /** The Bastion is completely enclosed by defensive walls: two fewer dice for the Attack roll (DMG 2024 p.334). */
  walled?: boolean;
  /** Names of the Bastion's special facilities, for events that pick one at random. */
  specialFacilities?: string[];
}
export interface EventResolution {
  /** What happened, one line each, for the log. */
  lines: string[];
  defendersLost: number;
  defendersGained: number;
  /** The event needs a choice from the player before it can finish. */
  choice?: 'aid' | 'opportunity';
}
function hundredsLine(rng: RNG, label: string): string {
  const n = rollDie(rng, 6);
  return `${label}: 1d6 (${n}) \u00d7 100 = ${n * 100} GP.`;
}
function subRoll(event: BastionEvent, rng: RNG): { roll: number; text: string } | undefined {
  const table = event.subTable;
  if (!table) return undefined;
  const roll = rollDie(rng, table.sides);
  const row = table.rows.find((r) => roll >= r.from && roll <= r.to);
  return row ? { roll, text: row.text } : undefined;
}
function randomFacility(ctx: EventContext, rng: RNG): string | undefined {
  const list = ctx.specialFacilities ?? [];
  return list.length > 0 ? list[Math.min(list.length - 1, Math.floor(rng() * list.length))] : undefined;
}
/**
 * Roll the dice an event calls for and describe the result. The printed event text is shown separately; these lines
 * are only the numbers the DM would otherwise roll by hand.
 */
export function rollEventDetails(event: BastionEvent, rng: RNG, ctx: EventContext): EventResolution {
  const out: EventResolution = { lines: [], defendersLost: 0, defendersGained: 0 };
  switch (event.id) {
    case 'all-is-well':
    case 'treasure': {
      const sub = subRoll(event, rng);
      if (sub) out.lines.push(`${event.subTable?.title} (${sub.roll}): ${sub.text}`);
      break;
    }
    case 'guest': {
      const sub = subRoll(event, rng);
      if (sub) out.lines.push(`${event.subTable?.title} (${sub.roll}): ${sub.text}`);
      if (sub?.roll === 2) out.lines.push(hundredsLine(rng, 'Gift'));
      if (sub?.roll === 3) out.defendersGained = 1;
      break;
    }
    case 'attack': {
      // DMG 2024 p.350: roll 6d6, one Bastion Defender dies for each 1. Walls: two fewer dice (p.334). Stocked Armory: d8 (p.339).
      const dice = ctx.walled ? 4 : 6;
      const sides = ctx.armoryStocked ? 8 : 6;
      const roll = rollDice(`${dice}d${sides}`, rng);
      const ones = roll.rolls.filter((r) => r === 1).length;
      out.defendersLost = Math.min(ctx.defenders, ones);
      out.lines.push(`Attack: ${dice}d${sides} (${roll.rolls.join(', ')}). ${ones} ${ones === 1 ? 'die rolled' : 'dice rolled'} a 1.`);
      if (ctx.defenders === 0) {
        const f = randomFacility(ctx, rng);
        out.lines.push(
          f
            ? `No Bastion Defenders: ${f} is damaged and shut down. It can't be used on the next Bastion turn, then it is repaired at no cost.`
            : 'No Bastion Defenders: a special facility (determined randomly) is damaged and shut down. None is recorded for this Bastion.',
        );
      } else {
        out.lines.push(`${out.defendersLost} Bastion ${out.defendersLost === 1 ? 'Defender dies' : 'Defenders die'}.`);
      }
      break;
    }
    case 'criminal-hireling':
      out.lines.push(hundredsLine(rng, 'Bribe to keep the hireling'));
      break;
    case 'friendly-visitors':
      out.lines.push(hundredsLine(rng, 'Payment for the facility'));
      break;
    case 'refugees': {
      const n = rollDice('2d4', rng);
      out.lines.push(`Refugees: 2d4 (${n.rolls.join(' + ')}) = ${n.total}.`);
      out.lines.push(hundredsLine(rng, 'Payment'));
      break;
    }
    case 'lost-hirelings': {
      const f = randomFacility(ctx, rng);
      out.lines.push(
        f
          ? `${f} loses its hirelings and can't be used on the next Bastion turn.`
          : 'A special facility (determined randomly) loses its hirelings. None is recorded for this Bastion.',
      );
      break;
    }
    case 'extraordinary-opportunity':
      out.choice = 'opportunity';
      break;
    case 'request-for-aid':
      out.choice = 'aid';
      break;
    default:
      break;
  }
  return out;
}
/**
 * Request for Aid (DMG 2024 p.352): roll 1d6 for each Bastion Defender sent. A total of 10 or higher solves the
 * problem for a reward of 1d6 \u00d7 100 GP. Less than 10 still solves it, but the reward is halved and one Bastion
 * Defender is killed.
 */
export function resolveRequestForAid(rng: RNG, sent: number, defenders: number): EventResolution {
  const count = clampInt(sent, 0, Math.max(0, defenders));
  if (count < 1) return { lines: ['No Bastion Defenders were sent.'], defendersLost: 0, defendersGained: 0 };
  const dice = rollDice(`${count}d6`, rng);
  const reward = rollDie(rng, 6) * 100;
  const success = dice.total >= 10;
  const paid = success ? reward : Math.floor(reward / 2);
  return {
    lines: [
      `Sent ${count}: ${count}d6 (${dice.rolls.join(' + ')}) = ${dice.total}.`,
      success
        ? `${dice.total} is 10 or higher: the problem is solved. Reward ${paid} GP.`
        : `${dice.total} is less than 10: the problem is still solved, the reward is halved to ${paid} GP and one Bastion Defender is killed.`,
    ],
    defendersLost: success ? 0 : 1,
    defendersGained: 0,
  };
}
export function bastionEventEntry(roll: number, event: BastionEvent, lines: string[]): DmBastionEventEntry {
  return { roll: clampInt(roll, 1, 100), name: event.name, lines: lines.slice(0, MAX_EVENT_LINES).map((l) => l.slice(0, MAX_EVENT_LINE)) };
}
// ------------------------------------------------------------------ records
function withBastions(data: DmData, campaignId: string, now: number, fn: (list: DmBastion[]) => DmBastion[]): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) =>
      c.id === campaignId ? { ...c, updatedAt: now, ext: { ...c.ext, bastions: fn(bastionsOf(c)) } } : c,
    ),
  };
}
function withBastion(data: DmData, campaignId: string, id: string, now: number, fn: (b: DmBastion) => DmBastion): DmData {
  return withBastions(data, campaignId, now, (list) => list.map((b) => (b.id === id ? { ...fn(b), updatedAt: now } : b)));
}
export function addBastion(
  data: DmData,
  campaignId: string,
  input: { id: string; name: string; ownerName: string; memberId?: string; level?: number; now: number },
): DmData {
  return withBastions(data, campaignId, input.now, (list) => {
    if (list.length >= MAX_BASTIONS) return list;
    const bastion: DmBastion = {
      id: input.id,
      name: input.name.trim().slice(0, MAX_BASTION_NAME) || 'Bastion',
      ownerName: input.ownerName.trim().slice(0, MAX_BASTION_NAME),
      ...(input.memberId ? { memberId: input.memberId } : {}),
      level: clampInt(input.level ?? 5, 1, 20),
      defenders: 0,
      hirelings: '',
      facilities: [],
      lastTurnDay: null,
      log: [],
      createdAt: input.now,
      updatedAt: input.now,
    };
    return [...list, bastion];
  });
}
export interface BastionPatch {
  name?: string;
  ownerName?: string;
  memberId?: string | null;
  level?: number;
  defenders?: number;
  hirelings?: string;
}
export function updateBastion(data: DmData, campaignId: string, id: string, patch: BastionPatch, now: number): DmData {
  return withBastion(data, campaignId, id, now, (b) => {
    const next = { ...b };
    if (patch.name !== undefined) next.name = patch.name.slice(0, MAX_BASTION_NAME);
    if (patch.ownerName !== undefined) next.ownerName = patch.ownerName.slice(0, MAX_BASTION_NAME);
    if (patch.memberId !== undefined) {
      if (patch.memberId === null || patch.memberId === '') delete next.memberId;
      else next.memberId = patch.memberId;
    }
    if (patch.level !== undefined) next.level = clampInt(patch.level, 1, 20);
    if (patch.defenders !== undefined) next.defenders = clampInt(patch.defenders, 0, MAX_BASTION_DEFENDERS);
    if (patch.hirelings !== undefined) next.hirelings = patch.hirelings.slice(0, MAX_BASTION_HIRELINGS);
    return next;
  });
}
export function removeBastion(data: DmData, campaignId: string, id: string, now: number): DmData {
  return withBastions(data, campaignId, now, (list) => list.filter((b) => b.id !== id));
}
/** The Undo for removing a Bastion: put it back at its old position. */
export function restoreBastion(data: DmData, campaignId: string, bastion: DmBastion, index: number, now: number): DmData {
  return withBastions(data, campaignId, now, (list) => {
    if (list.some((b) => b.id === bastion.id)) return list;
    const next = [...list];
    next.splice(Math.min(Math.max(0, index), next.length), 0, bastion);
    return next;
  });
}
export function addBastionFacility(
  data: DmData,
  campaignId: string,
  bastionId: string,
  facility: Omit<DmBastionFacility, 'note'> & { note?: string },
  now: number,
): DmData {
  return withBastion(data, campaignId, bastionId, now, (b) =>
    b.facilities.length >= MAX_BASTION_FACILITIES
      ? b
      : {
          ...b,
          facilities: [
            ...b.facilities,
            { ...facility, name: facility.name.trim().slice(0, MAX_BASTION_NAME) || 'Facility', note: (facility.note ?? '').slice(0, MAX_BASTION_NOTE) },
          ],
        },
  );
}
export function setFacilityNote(data: DmData, campaignId: string, bastionId: string, facilityId: string, note: string, now: number): DmData {
  return withBastion(data, campaignId, bastionId, now, (b) => ({
    ...b,
    facilities: b.facilities.map((f) => (f.id === facilityId ? { ...f, note: note.slice(0, MAX_BASTION_NOTE) } : f)),
  }));
}
export function removeBastionFacility(data: DmData, campaignId: string, bastionId: string, facilityId: string, now: number): DmData {
  return withBastion(data, campaignId, bastionId, now, (b) => ({ ...b, facilities: b.facilities.filter((f) => f.id !== facilityId) }));
}
export function restoreBastionFacility(
  data: DmData,
  campaignId: string,
  bastionId: string,
  facility: DmBastionFacility,
  index: number,
  now: number,
): DmData {
  return withBastion(data, campaignId, bastionId, now, (b) => {
    if (b.facilities.some((f) => f.id === facility.id)) return b;
    const next = [...b.facilities];
    next.splice(Math.min(Math.max(0, index), next.length), 0, facility);
    return { ...b, facilities: next };
  });
}
// ------------------------------------------------------------------ turns
export interface BastionTurnInput {
  id: string;
  now: number;
  maintain: boolean;
  orders: DmBastionOrderEntry[];
  event?: DmBastionEventEntry;
  defendersLost?: number;
  defendersGained?: number;
}
/**
 * Record one Bastion turn: appends the log entry, applies the Bastion Defenders lost or gained, and stamps the
 * Bastion's last turn with the campaign clock's day. Also marks the campaign's own Bastion turn countdown as taken
 * today (the clock card's countdown).
 */
export function recordBastionTurn(data: DmData, campaignId: string, bastionId: string, input: BastionTurnInput): DmData {
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return data;
  const day = clockOf(campaign).day;
  const withTurn = withBastion(data, campaignId, bastionId, input.now, (b) => {
    const entry: DmBastionTurnEntry = {
      id: input.id,
      at: input.now,
      day,
      maintain: input.maintain,
      orders: input.maintain ? [] : input.orders.slice(0, MAX_BASTION_ORDERS),
      ...(input.event ? { event: input.event } : {}),
      ...(input.defendersLost ? { defendersLost: input.defendersLost } : {}),
    };
    const defenders = clampInt(b.defenders - (input.defendersLost ?? 0) + (input.defendersGained ?? 0), 0, MAX_BASTION_DEFENDERS);
    return { ...b, defenders, lastTurnDay: day, log: [...b.log, entry].slice(-MAX_BASTION_LOG) };
  });
  return {
    ...withTurn,
    campaigns: withTurn.campaigns.map((c) =>
      c.id === campaignId ? { ...c, ext: { ...c.ext, clock: { ...clockOf(c), lastBastionTurnDay: day } } } : c,
    ),
  };
}
/** Plain text for the Bastion's last turn, for "Save to journal". */
export function turnText(bastion: Pick<DmBastion, 'name' | 'ownerName'>, entry: DmBastionTurnEntry): string {
  const head = `Bastion turn: ${bastion.name}${bastion.ownerName ? ` (${bastion.ownerName})` : ''}${entry.day !== null ? `, day ${entry.day}` : ''}.`;
  const parts = [head];
  if (entry.maintain) parts.push('Order: Maintain.');
  for (const o of entry.orders) parts.push(`Order: ${o.order} at ${o.facilityName}${o.note ? ` (${o.note})` : ''}.`);
  if (entry.event) {
    parts.push(`Event (1d100 = ${entry.event.roll}): ${entry.event.name}.`);
    parts.push(...entry.event.lines);
  }
  if (entry.defendersLost) parts.push(`Bastion Defenders lost: ${entry.defendersLost}.`);
  return parts.join('\n');
}
