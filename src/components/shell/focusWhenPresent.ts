/**
 * Scroll to and focus an element that may not be in the page yet (a lazy page that is still loading after a
 * navigation). Polls briefly, then gives up quietly: the navigation itself already worked.
 */
export function focusWhenPresent(id: string, tries = 20, delayMs = 100): void {
  const attempt = (left: number) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView?.({ block: 'center' });
      el.focus?.({ preventScroll: true });
      return;
    }
    if (left > 0) window.setTimeout(() => attempt(left - 1), delayMs);
  };
  attempt(tries);
}
