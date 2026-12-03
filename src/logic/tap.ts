/**
 * Tell a tap from a swipe (UX report P34). The phone navigation bar scrolls sideways, so a finger that
 * starts on a tab and drags is scrolling, not choosing that tab.
 */
/** A touch that moves farther than this many pixels in any direction is a drag, not a tap. */
export const TAP_SLOP_PX = 10;

export interface TouchPoint {
  x: number;
  y: number;
}

export function isTap(start: TouchPoint, end: TouchPoint, slop: number = TAP_SLOP_PX): boolean {
  return Math.abs(end.x - start.x) <= slop && Math.abs(end.y - start.y) <= slop;
}