import { useCallback, useState } from 'react';
import { pushRecentCondition, sanitizeRecentConditions } from '../logic/recent-conditions';

export const RECENT_CONDITIONS_KEY = 'dnd-recent-conditions';

function read(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CONDITIONS_KEY);
    return raw ? sanitizeRecentConditions(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** The player's recently added condition ids (this device only) and a function to record one. */
export function useRecentConditions(): { recent: string[]; remember: (id: string) => void } {
  const [recent, setRecent] = useState<string[]>(read);
  const remember = useCallback((id: string) => {
    setRecent((prev) => {
      const next = pushRecentCondition(prev, id);
      try {
        localStorage.setItem(RECENT_CONDITIONS_KEY, JSON.stringify(next));
      } catch {
        // The list simply will not persist (private browsing or a full disk).
      }
      return next;
    });
  }, []);
  return { recent, remember };
}
