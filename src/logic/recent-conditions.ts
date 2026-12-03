/**
 * Recently added conditions (UX report P28). A per-device convenience list of condition ids shown as
 * one-tap chips on the "Affecting you" card; it is not character data and carries no rule.
 */
import { getCondition } from '../data/conditions';

export const MAX_RECENT_CONDITIONS = 4;

/** Put `id` first, drop any older copy, keep at most `max` entries. */
export function pushRecentCondition(list: readonly string[], id: string, max: number = MAX_RECENT_CONDITIONS): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

/** Read an untrusted stored value: known condition ids only, unique, capped. */
export function sanitizeRecentConditions(raw: unknown, max: number = MAX_RECENT_CONDITIONS): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v === 'string' && getCondition(v) && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
