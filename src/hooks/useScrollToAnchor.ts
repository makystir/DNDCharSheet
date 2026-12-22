import { useEffect } from 'react';
/** How long to wait for the target to render: lazy page chunks and tabs can mount well after the navigation. */
const MAX_WAIT_MS = 2500;
/**
 * Opens every collapsed CollapsibleSection that contains el (nested ones too) by pressing its header.
 * Returns whether anything was opened.
 */
export function openCollapsedSections(el: HTMLElement): boolean {
  let opened = false;
  let collapsed = el.closest('[data-expanded="false"]');
  while (collapsed) {
    // The header is the button just before the section, or any button that names it with aria-controls
    // (a fold whose Edit or More button sits elsewhere, such as Personal Details or Level Up "More").
    const previous = collapsed.previousElementSibling;
    const controller = collapsed.id
      ? Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-controls]')).find(
          (b) => b.getAttribute('aria-controls') === collapsed!.id,
        )
      : undefined;
    const header = previous instanceof HTMLButtonElement ? previous : controller;
    if (!(header instanceof HTMLButtonElement) || header.getAttribute('aria-expanded') !== 'false') break;
    header.click();
    opened = true;
    collapsed = collapsed.parentElement?.closest('[data-expanded="false"]') ?? null;
  }
  return opened;
}

/**
 * After a navigation that carried an anchor, scrolls the element `fix-<anchor>`
 * into view and focuses it (without a second scroll). The target is awaited with
 * a MutationObserver for up to MAX_WAIT_MS, so a lazy page that is still loading
 * is covered; a target that never appears is a silent no-op. `navSeq` changes on
 * every navigate call, so a repeat jump to the same anchor scrolls again.
 *
 * A target inside a collapsed CollapsibleSection is hidden (zero height), so the section is opened first by
 * pressing its own header button (the saved expanded state follows), and the scroll waits one frame for the
 * section to lay out (G-12).
 */
export function useScrollToAnchor(anchor: string | null, navSeq: number, page: string, subTab: string | null): void {
  useEffect(() => {
    if (!anchor || typeof document === 'undefined') return undefined;
    let handle = 0;
    let revealHandle = 0;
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
      const reveal = () => {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.scrollIntoView?.({ block: 'start' });
        // A block may name its own focus target (the first open checkbox of a picker).
        const target = el.querySelector<HTMLElement>('[data-anchor-focus]') ?? el;
        target.focus({ preventScroll: true });
      };
      if (openCollapsedSections(el)) revealHandle = requestAnimationFrame(reveal);
      else reveal();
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
      cancelAnimationFrame(revealHandle);
      stop();
    };
  }, [anchor, navSeq, page, subTab]);
}