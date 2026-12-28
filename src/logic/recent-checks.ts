/**
 * Recently rolled checks (in-session audit I-5). A per-device convenience list of row keys from the
 * "Roll a check" list (`abil-str`, `save-dex`, `skill-perception`), shown as one-tap rows above the filter.
 * It is not character data and carries no rule.
 */
import { ABILITIES, SKILLS } from '../types/character';
export const MAX_RECENT_CHECKS = 4;
const VALID_KEYS: ReadonlySet<string> = new Set([
  ...ABILITIES.map((a) => `abil-${a}`),
  ...ABILITIES.map((a) => `save-${a}`),
  ...SKILLS.map((s) => `skill-${s.id}`),
]);
/** Put `key` first, drop any older copy, keep at most `max` entries. */
export function pushRecentCheck(list: readonly string[], key: string, max: number = MAX_RECENT_CHECKS): string[] {
  return [key, ...list.filter((x) => x !== key)].slice(0, max);
}
/** Read an untrusted stored value: known check keys only, unique, capped. */
export function sanitizeRecentChecks(raw: unknown, max: number = MAX_RECENT_CHECKS): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v === 'string' && VALID_KEYS.has(v) && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
