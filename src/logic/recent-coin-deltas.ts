/**
 * Recent coin adjustments (UX report P16): a per-device list of the last few gains and spends, shown as
 * one-tap chips on the Loot card. It is not character data and carries no rule. Coins are never converted
 * between denominations (PHB 2024 "Coins").
 */
import type { CurrencyDelta } from './currency';

export const MAX_RECENT_COIN_DELTAS = 4;

const KEYS = ['pp', 'gp', 'ep', 'sp', 'cp'] as const;
const LABELS: Record<(typeof KEYS)[number], string> = { pp: 'PP', gp: 'GP', ep: 'EP', sp: 'SP', cp: 'CP' };
const MAX_AMOUNT = 999999;

/** "+25 GP" or "-5 SP +10 CP": the non-zero denominations of a delta, in coin order. */
export function formatCoinDelta(delta: CurrencyDelta): string {
  return KEYS.filter((k) => delta[k] !== 0)
    .map((k) => `${delta[k] > 0 ? '+' : '-'}${Math.abs(delta[k])} ${LABELS[k]}`)
    .join(' ');
}

const isZero = (d: CurrencyDelta) => KEYS.every((k) => d[k] === 0);
const sameDelta = (a: CurrencyDelta, b: CurrencyDelta) => KEYS.every((k) => a[k] === b[k]);

/** Put `delta` first, drop an identical older entry, keep at most `max`. A delta that changes nothing is not remembered. */
export function pushRecentCoinDelta(
  list: readonly CurrencyDelta[],
  delta: CurrencyDelta,
  max: number = MAX_RECENT_COIN_DELTAS,
): CurrencyDelta[] {
  if (isZero(delta)) return [...list].slice(0, max);
  return [delta, ...list.filter((d) => !sameDelta(d, delta))].slice(0, max);
}

/** Read an untrusted stored value: whole-number deltas in range, not all zero, unique, capped. */
export function sanitizeRecentCoinDeltas(raw: unknown, max: number = MAX_RECENT_COIN_DELTAS): CurrencyDelta[] {
  if (!Array.isArray(raw)) return [];
  const out: CurrencyDelta[] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Record<string, unknown>;
    const d: CurrencyDelta = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };
    let ok = true;
    for (const k of KEYS) {
      const x = rec[k] ?? 0;
      if (typeof x !== 'number' || !Number.isInteger(x) || Math.abs(x) > MAX_AMOUNT) {
        ok = false;
        break;
      }
      d[k] = x;
    }
    if (!ok || isZero(d) || out.some((o) => sameDelta(o, d))) continue;
    out.push(d);
    if (out.length >= max) break;
  }
  return out;
}
