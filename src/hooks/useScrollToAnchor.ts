import { useEffect } from 'react';
/** How long to wait for the target to render: lazy page chunks and tabs can mount well after the navigation. */
const MAX_WAIT_MS = 2500;
/**
 * After a navigation that carried an anchor, scrolls the element `fix-<anchor>`
 * into view and focuses it (without a second scroll). The target is awaited with
 * a MutationObserver for up to MAX_WAIT_MS, so a lazy page that is still loading
 * is covered; a target that never appears is a silent no-op. `navSeq` changes on
 * every navigate call, so a repeat jump to the same anchor scrolls again.
 */
export function useScrollToAnchor(anchor: string | null, navSeq: number, page: string, subTab: string | null): void {
  useEffect(() => {
    if (!anchor || typeof document === 'undefined') return undefined;
    let handle = 0;
    let timeout = 0;
    let observer: MutationObserver | null = null;
    const stop = () => {
      observer?.disconnect();
      observer = null;
      window.clearTimeout(timeout);
    };
    const tryScroll = (): boolean => {
      const el = document.getElementById(`fix-${anchor}`);
      if (!el) return false;
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.scrollIntoView?.({ block: 'start' });
      el.focus({ preventScroll: true });
      return true;
    };
    // One frame first so the page that was just routed to has committed.
    handle = requestAnimationFrame(() => {
      if (tryScroll()) return;
      observer = new MutationObserver(() => {
        if (tryScroll()) stop();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      timeout = window.setTimeout(stop, MAX_WAIT_MS);
    });
    return () => {
      cancelAnimationFrame(handle);
      stop();
    };
  }, [anchor, navSeq, page, subTab]);
}