import { useCallback, useEffect, useState } from 'react';

/** How often the clock snapshot refreshes while the app stays open. */
export const NOW_TICK_MS = 5 * 60 * 1000;

/**
 * A clock snapshot (epoch ms) that refreshes every 5 minutes and whenever the
 * document becomes visible again, so snooze expiry and backup staleness are
 * re-evaluated in a long-lived session. The pure Assistant engine takes `now`
 * from the shell, so the shell must keep it current. Returns the snapshot and a
 * `refresh` function for an immediate update.
 */
export function useNow(): [number, () => void] {
  const [now, setNow] = useState(() => Date.now());
  const refresh = useCallback(() => setNow(Date.now()), []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    };
    const timer = setInterval(() => setNow(Date.now()), NOW_TICK_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return [now, refresh];
}
