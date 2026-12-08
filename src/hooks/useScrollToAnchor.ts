import { useEffect } from 'react';

/** How many animation frames to wait for the target to render (lazy pages and tabs mount a frame or two late). */
const MAX_FRAMES = 6;

/**
 * After a navigation that carried an anchor, scrolls the element `fix-<anchor>`
 * into view and focuses it (without a second scroll). A target that never
 * appears is a silent no-op. `navSeq` changes on every navigate call, so a repeat
 * jump to the same anchor scrolls again.
 */
export function useScrollToAnchor(anchor: string | null, navSeq: number, page: string, subTab: string | null): void {
  useEffect(() => {
    if (!anchor || typeof document === 'undefined') return undefined;
    let frame = 0;
    let handle = 0;
    const tryScroll = () => {
      const el = document.getElementById(`fix-${anchor}`);
      if (el) {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.scrollIntoView?.({ block: 'start' });
        el.focus({ preventScroll: true });
        return;
      }
      frame += 1;
      if (frame < MAX_FRAMES) handle = requestAnimationFrame(tryScroll);
    };
    handle = requestAnimationFrame(tryScroll);
    return () => cancelAnimationFrame(handle);
  }, [anchor, navSeq, page, subTab]);
}