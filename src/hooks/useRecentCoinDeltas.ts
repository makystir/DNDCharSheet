import { useCallback, useState } from 'react';
import type { CurrencyDelta } from '../logic/currency';
import { pushRecentCoinDelta, sanitizeRecentCoinDeltas } from '../logic/recent-coin-deltas';

export const RECENT_COIN_DELTAS_KEY = 'dnd-recent-coin-deltas';

function read(): CurrencyDelta[] {
  try {
    const raw = localStorage.getItem(RECENT_COIN_DELTAS_KEY);
    return raw ? sanitizeRecentCoinDeltas(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** The player's recent coin adjustments (this device only) and a function to record one. */
export function useRecentCoinDeltas(): { recent: CurrencyDelta[]; remember: (delta: CurrencyDelta) => void } {
  const [recent, setRecent] = useState<CurrencyDelta[]>(read);
  const remember = useCallback((delta: CurrencyDelta) => {
    setRecent((prev) => {
      const next = pushRecentCoinDelta(prev, delta);
      try {
        localStorage.setItem(RECENT_COIN_DELTAS_KEY, JSON.stringify(next));
      } catch {
        // The list simply will not persist (private browsing or a full disk).
      }
      return next;
    });
  }, []);
  return { recent, remember };
}
