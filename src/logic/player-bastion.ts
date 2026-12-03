/**
 * A player's own Bastion (DMG 2024 chapter 8, "Bastions"), kept on `Character.bastion` and shown on Inventory only
 * while the optional `houseRules.bastions` rule is on. It uses the same data and rules as the DM side: the facility
 * catalog and orders in `src/data/dmg-bastions/`, the event table and dice in `dm-bastion.ts`, the facility helpers in
 * `dm-bastion-facilities.ts`. Nothing here adds a rule; the owner's level is the character's level.
 */
import type { Character, PlayerBastion } from '../types/character';
import type { DmBastionFacility, DmBastionTurnEntry } from '../types/dm';
import {
  MAX_BASTION_DEFENDERS,
  MAX_BASTION_FACILITIES,
  MAX_BASTION_HIRELINGS,
  MAX_BASTION_LOG,
  MAX_BASTION_NAME,
  MAX_BASTION_NOTE,
  MAX_BASTION_ORDERS,
} from './dm-bastion';
import type { BastionTurnInput } from './dm-bastion';
import { MAX_BASTION_TURNS } from './bastion-sanitize';

/** A character gains a Bastion at level 5 (DMG 2024 p.333, "Gaining a Bastion"). */
export const BASTION_MIN_LEVEL = 5;

export function bastionsEnabled(character: Pick<Character, 'houseRules'>): boolean {
  return character.houseRules?.bastions === true;
}

export function emptyPlayerBastion(): PlayerBastion {
  return { name: 'My Bastion', defenders: 0, hirelings: '', facilities: [], turns: 0, log: [] };
}

/** The character's Bastion, or a blank one while none has been started. */
export function bastionOf(character: Pick<Character, 'bastion'>): PlayerBastion {
  return character.bastion ?? emptyPlayerBastion();
}

function clampInt(n: number, min: number, max: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : min;
}

function withBastion(character: Character, fn: (b: PlayerBastion) => PlayerBastion): Character {
  return { ...character, bastion: fn(bastionOf(character)) };
}

export interface PlayerBastionPatch {
  name?: string;
  defenders?: number;
  hirelings?: string;
}

export function updatePlayerBastion(character: Character, patch: PlayerBastionPatch): Character {
  return withBastion(character, (b) => ({
    ...b,
    ...(patch.name !== undefined ? { name: patch.name.slice(0, MAX_BASTION_NAME) } : {}),
    ...(patch.defenders !== undefined ? { defenders: clampInt(patch.defenders, 0, MAX_BASTION_DEFENDERS) } : {}),
    ...(patch.hirelings !== undefined ? { hirelings: patch.hirelings.slice(0, MAX_BASTION_HIRELINGS) } : {}),
  }));
}

export function addPlayerFacility(character: Character, facility: DmBastionFacility): Character {
  return withBastion(character, (b) =>
    b.facilities.length >= MAX_BASTION_FACILITIES || b.facilities.some((f) => f.id === facility.id)
      ? b
      : {
          ...b,
          facilities: [
            ...b.facilities,
            { ...facility, name: facility.name.trim().slice(0, MAX_BASTION_NAME) || 'Facility', note: facility.note.slice(0, MAX_BASTION_NOTE) },
          ],
        },
  );
}

export function setPlayerFacilityNote(character: Character, facilityId: string, note: string): Character {
  return withBastion(character, (b) => ({
    ...b,
    facilities: b.facilities.map((f) => (f.id === facilityId ? { ...f, note: note.slice(0, MAX_BASTION_NOTE) } : f)),
  }));
}

export function removePlayerFacility(character: Character, facilityId: string): Character {
  return withBastion(character, (b) => ({ ...b, facilities: b.facilities.filter((f) => f.id !== facilityId) }));
}

/** The Undo for removing a facility: put it back at its old position. */
export function restorePlayerFacility(character: Character, facility: DmBastionFacility, index: number): Character {
  return withBastion(character, (b) => {
    if (b.facilities.some((f) => f.id === facility.id) || b.facilities.length >= MAX_BASTION_FACILITIES) return b;
    const next = [...b.facilities];
    next.splice(Math.min(Math.max(0, index), next.length), 0, facility);
    return { ...b, facilities: next };
  });
}

/**
 * Record one Bastion turn: appends the log entry, applies Bastion Defenders lost or gained and counts the turn.
 * The player's log has no campaign clock, so the entry's day is null.
 */
export function recordPlayerBastionTurn(character: Character, input: BastionTurnInput): Character {
  return withBastion(character, (b) => {
    const entry: DmBastionTurnEntry = {
      id: input.id,
      at: input.now,
      day: null,
      maintain: input.maintain,
      orders: input.maintain ? [] : input.orders.slice(0, MAX_BASTION_ORDERS),
      ...(input.event ? { event: input.event } : {}),
      ...(input.defendersLost ? { defendersLost: input.defendersLost } : {}),
    };
    return {
      ...b,
      defenders: clampInt(b.defenders - (input.defendersLost ?? 0) + (input.defendersGained ?? 0), 0, MAX_BASTION_DEFENDERS),
      turns: clampInt(b.turns + 1, 0, MAX_BASTION_TURNS),
      log: [...b.log, entry].slice(-MAX_BASTION_LOG),
    };
  });
}
