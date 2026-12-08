import { useState, useEffect, useCallback } from 'react';
import type { PageSection } from '../components/layout/navItems';
import { parseHash, formatHash } from '../logic/hash-route';

interface UseHashRouteResult {
  page: PageSection;
  subTab: string | null;
  /** The `fix-<anchor>` element to scroll to after navigation, or null. */
  anchor: string | null;
  /** Changes on every navigate call, so a repeat jump to the same anchor scrolls again. */
  navSeq: number;
  navigate: (page: PageSection, subTab?: string | null, anchor?: string | null) => void;
}

/**
 * Manages URL hash synchronisation with app navigation state.
 * - Parses the hash on mount and on `hashchange` into a page + optional sub-tab.
 * - Validates the page against known PageSection values, falling back to
 *   'character' for an unknown/empty hash; the sub-tab is returned verbatim and
 *   validated by the owning page.
 * - Uses `history.replaceState` so tab switches do not pollute back-history.
 */
export function useHashRoute(): UseHashRouteResult {
  const [state, setState] = useState<{ page: PageSection; subTab: string | null; anchor: string | null; seq: number }>(() => {
    if (typeof window === 'undefined') {
      return { page: 'character', subTab: null, anchor: null, seq: 0 };
    }
    const parsed = parseHash(window.location.hash);
    return { page: parsed.page as PageSection, subTab: parsed.subTab, anchor: parsed.anchor, seq: 0 };
  });

  useEffect(() => {
    const handleHashChange = () => {
      const parsed = parseHash(window.location.hash);
      setState((prev) => ({ page: parsed.page as PageSection, subTab: parsed.subTab, anchor: parsed.anchor, seq: prev.seq }));
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((page: PageSection, subTab?: string | null, anchor?: string | null) => {
    const hash = formatHash(page, subTab, anchor);
    // Use replaceState to avoid polluting back-button history
    history.replaceState(null, '', hash);
    setState((prev) => ({ page, subTab: subTab ?? null, anchor: anchor || null, seq: prev.seq + 1 }));
    // replaceState fires no event, so tell other hash readers (the Dungeon Master
    // route switch) that the hash changed.
    window.dispatchEvent(new Event('hashchange'));
  }, []);

  return { page: state.page, subTab: state.subTab, anchor: state.anchor, navSeq: state.seq, navigate };
}
