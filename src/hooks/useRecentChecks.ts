import { useCallback, useState } from 'react';
import { pushRecentCheck, sanitizeRecentChecks } from '../logic/recent-checks';
export const RECENT_CHECKS_KEY = 'dnd-recent-checks';
function read(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CHECKS_KEY);
    return raw ? sanitizeRecentChecks(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}
/** The player's recently rolled check keys (this device only) and a function to record one. */
export function useRecentChecks(): { recent: string[]; remember: (key: string) => void } {
  const [recent, setRecent] = useState<string[]>(read);
  const remember = useCallback((key: string) => {
    setRecent((prev) => {
      const next = pushRecentCheck(prev, key);
      try {
        localStorage.setItem(RECENT_CHECKS_KEY, JSON.stringify(next));
      } catch {
        // The list simply will not persist (private browsing or a full disk).
      }
      return next;
    });
  }, []);
  return { recent, remember };
}
