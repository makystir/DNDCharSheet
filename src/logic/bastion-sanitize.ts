/**
 * Defensive reading of Bastion records (DMG 2024 chapter 8) from storage, imports and share codes. The DM's Bastion
 * list and the player's own Bastion (`Character.bastion`) use the same facility and turn-log shapes, so they share
 * these readers. Anything wrong-typed is dropped or coerced and every list is capped.
 */
import type {
  DmBastionEventEntry,
  DmBastionFacility,
  DmBastionOrderEntry,
  DmBastionTurnEntry,
} from '../types/dm';
import type { PlayerBastion } from '../types/character';
import {
  MAX_BASTION_DEFENDERS,
  MAX_BASTION_FACILITIES,
  MAX_BASTION_HIRELINGS,
  MAX_BASTION_LOG,
  MAX_BASTION_NAME,
  MAX_BASTION_NOTE,
  MAX_BASTION_ORDERS,
  MAX_EVENT_LINE,
  MAX_EVENT_LINES,
} from './dm-bastion';
import { MAX_CLOCK_DAY } from './dm-clock';

/** Upper bound for the player's Bastion turn counter. */
export const MAX_BASTION_TURNS = 9999;

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}
function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function int(v: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(num(v, fallback))));
}
function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeBastionFacility(raw: unknown): DmBastionFacility | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const space = raw.space === 'cramped' || raw.space === 'roomy' || raw.space === 'vast' ? raw.space : undefined;
  const catalogId = str(raw.catalogId).slice(0, 60);
  return {
    id: id.slice(0, 100),
    name: str(raw.name, 'Facility').slice(0, MAX_BASTION_NAME) || 'Facility',
    kind: raw.kind === 'basic' ? 'basic' : 'special',
    ...(catalogId !== '' ? { catalogId } : {}),
    ...(space ? { space } : {}),
    note: str(raw.note).slice(0, MAX_BASTION_NOTE),
  };
}
function sanitizeBastionOrder(raw: unknown): DmBastionOrderEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const order = str(raw.order).slice(0, 20);
  if (order === '') return undefined;
  const note = str(raw.note).slice(0, MAX_BASTION_NOTE);
  return { facilityName: str(raw.facilityName).slice(0, MAX_BASTION_NAME), order, ...(note !== '' ? { note } : {}) };
}
function sanitizeBastionEvent(raw: unknown): DmBastionEventEntry | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    roll: int(raw.roll, 1, 1, 100),
    name: str(raw.name).slice(0, 80),
    lines: strList(raw.lines).slice(0, MAX_EVENT_LINES).map((l) => l.slice(0, MAX_EVENT_LINE)),
  };
}
export function sanitizeBastionTurn(raw: unknown): DmBastionTurnEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const event = sanitizeBastionEvent(raw.event);
  const lost = int(raw.defendersLost, 0, 0, MAX_BASTION_DEFENDERS);
  return {
    id: id.slice(0, 100),
    at: num(raw.at, 0),
    day: typeof raw.day === 'number' ? int(raw.day, 0, 0, MAX_CLOCK_DAY) : null,
    maintain: raw.maintain === true,
    orders: (Array.isArray(raw.orders) ? raw.orders : [])
      .slice(0, MAX_BASTION_ORDERS)
      .map(sanitizeBastionOrder)
      .filter((o): o is DmBastionOrderEntry => o !== undefined),
    ...(event ? { event } : {}),
    ...(lost > 0 ? { defendersLost: lost } : {}),
  };
}

/** Unique facilities, capped at the DM side's limit. */
export function sanitizeBastionFacilities(raw: unknown): DmBastionFacility[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : [])
    .slice(0, MAX_BASTION_FACILITIES)
    .map(sanitizeBastionFacility)
    .filter((f): f is DmBastionFacility => f !== undefined && !seen.has(f.id) && (seen.add(f.id), true));
}
export function sanitizeBastionLog(raw: unknown): DmBastionTurnEntry[] {
  return (Array.isArray(raw) ? raw : [])
    .map(sanitizeBastionTurn)
    .filter((e): e is DmBastionTurnEntry => e !== undefined)
    .slice(-MAX_BASTION_LOG);
}

/**
 * A player's own Bastion (`Character.bastion`). Additive-optional and untrusted: returns undefined when the value is
 * not an object, so a save without the field loads exactly as before.
 */
export function sanitizePlayerBastion(raw: unknown): PlayerBastion | undefined {
  if (!isRecord(raw)) return undefined;
  const log = sanitizeBastionLog(raw.log);
  return {
    name: str(raw.name, 'Bastion').slice(0, MAX_BASTION_NAME) || 'Bastion',
    defenders: int(raw.defenders, 0, 0, MAX_BASTION_DEFENDERS),
    hirelings: str(raw.hirelings).slice(0, MAX_BASTION_HIRELINGS),
    facilities: sanitizeBastionFacilities(raw.facilities),
    turns: int(raw.turns, log.length, 0, MAX_BASTION_TURNS),
    log,
  };
}
