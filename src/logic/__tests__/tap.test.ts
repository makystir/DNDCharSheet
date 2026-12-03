import { describe, it, expect } from 'vitest';
import { TAP_SLOP_PX, isTap } from '../tap';

describe('isTap', () => {
  it('is a tap when the finger barely moved', () => {
    expect(isTap({ x: 100, y: 100 }, { x: 103, y: 98 })).toBe(true);
    expect(isTap({ x: 100, y: 100 }, { x: 100 + TAP_SLOP_PX, y: 100 })).toBe(true);
  });
  it('is a swipe when the finger moved past the slop in either direction', () => {
    expect(isTap({ x: 100, y: 100 }, { x: 100 + TAP_SLOP_PX + 1, y: 100 })).toBe(false);
    expect(isTap({ x: 100, y: 100 }, { x: 100, y: 60 })).toBe(false);
  });
});