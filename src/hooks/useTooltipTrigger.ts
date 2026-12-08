import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusEvent, PointerEvent as ReactPointerEvent } from 'react';

/**
 * Emulated mouse events follow a touch within this window. Browsers send
 * mouseenter/mousemove right after touchend, so they are not real hovering.
 */
const EMULATED_MOUSE_MS = 1000;

/**
 * Hover close delay. Leaving the trigger (or the tooltip) only closes after this
 * long, and entering the other one cancels it. This is the hover bridge: moving
 * the pointer from the trigger into the tooltip, or a tooltip that ends up under
 * the pointer, can no longer close and reopen the tooltip in a loop (flicker).
 */
export const HOVER_CLOSE_DELAY_MS = 150;

/**
 * Open/close logic for the tap-or-hover calculation and content tooltips
 * (UX report P1). Shared by CalculatedValue, ContentTooltip and CoinWeightValue.
 *
 * Why this exists: a single tap on a touch screen emits pointerdown, then
 * (emulated) mouseenter, focus and finally click. The old handlers opened the
 * tooltip on mouseenter/focus and then CLOSED it on click (a toggle), and the
 * Tooltip took focus on mount, which blurred the trigger and closed it again.
 *
 * Rules implemented here:
 *  - Hover opens on mouse enter and closes HOVER_CLOSE_DELAY_MS after the pointer has
 *    left both the trigger and the tooltip (entering either cancels the close), but
 *    mouse events that a touch emulates (within {EMULATED_MOUSE_MS} ms of a touch press, or on a device with
 *    no hover) are ignored.
 *  - Focus opens only for keyboard focus. Focus that follows a pointer press is
 *    ignored, so the press's click decides.
 *  - A click from a touch or keyboard toggles; a mouse click keeps it open (the
 *    hover already opened it, so a click must not close what the user is reading).
 *  - Blur closes, unless focus moved into the tooltip itself (it takes focus on
 *    mount). The tooltip closes itself when focus leaves both.
 *
 * Touch behaviour cannot be proven in jsdom against a real browser; the logic is
 * unit-tested with simulated pointer sequences and flagged for a phone check.
 */
export function useTooltipTrigger(tooltipId: string) {
  const [open, setOpen] = useState(false);
  // The pointer type of the press that is currently focusing the trigger, or null
  // when focus came from the keyboard. Cleared on blur.
  const pressRef = useRef<string | null>(null);
  // The pointer type of the last pointer interaction, for the click handler.
  const lastPointerRef = useRef<string | null>(null);
  // When the last touch press happened (ms), for ignoring emulated mouse events.
  const touchAtRef = useRef(-Infinity);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);
  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setOpen(false);
    }, HOVER_CLOSE_DELAY_MS);
  };
  useEffect(() => cancelClose, [cancelClose]);

  const close = useCallback(() => {
    cancelClose();
    setOpen(false);
  }, [cancelClose]);

  const hoverIsEmulated = () => {
    if (Date.now() - touchAtRef.current < EMULATED_MOUSE_MS) return true;
    try {
      return typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;
    } catch {
      return false;
    }
  };
  const onMouseEnter = () => {
    if (hoverIsEmulated()) return;
    cancelClose();
    setOpen(true);
  };
  const onMouseLeave = () => {
    if (hoverIsEmulated()) return;
    scheduleClose();
  };
  const onPointerDown = useCallback((e: ReactPointerEvent) => {
    const kind = e.pointerType || 'mouse';
    pressRef.current = kind;
    lastPointerRef.current = kind;
    if (kind === 'touch') touchAtRef.current = Date.now();
  }, []);
  const onFocus = useCallback(() => {
    // Focus from a pointer press: the click that follows decides.
    if (pressRef.current !== null) return;
    setOpen(true);
  }, []);
  const onBlur = useCallback(
    (e: FocusEvent) => {
      pressRef.current = null;
      cancelClose();
      const next = e.relatedTarget as Node | null;
      const tip = typeof document !== 'undefined' ? document.getElementById(tooltipId) : null;
      // Focus moved into the tooltip (it focuses itself on mount): stay open.
      if (next && tip && tip.contains(next)) return;
      setOpen(false);
    },
    [tooltipId, cancelClose],
  );
  const onClick = useCallback(() => {
    cancelClose();
    const kind = lastPointerRef.current;
    lastPointerRef.current = null;
    // The press is over; later keyboard focus must open the tooltip again.
    pressRef.current = null;
    if (kind === 'mouse') {
      setOpen(true);
      return;
    }
    setOpen((v) => !v);
  }, [cancelClose]);

  return {
    open,
    close,
    triggerProps: { onMouseEnter, onMouseLeave, onPointerDown, onFocus, onBlur, onClick },
    /** Pass to the Tooltip: hovering the tooltip keeps it open (hover bridge). */
    tooltipProps: { onMouseEnter, onMouseLeave },
  };
}
