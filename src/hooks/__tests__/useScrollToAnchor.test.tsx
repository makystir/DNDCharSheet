import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useScrollToAnchor } from '../useScrollToAnchor';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useScrollToAnchor', () => {
  it('scrolls to and focuses fix-<anchor> after a frame', async () => {
    const el = document.createElement('section');
    el.id = 'fix-mastery';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);
    renderHook(() => useScrollToAnchor('mastery', 1, 'character', 'build'));
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start' }));
    expect(el.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(el);
  });

  it('is a silent no-op when the target is missing or no anchor is given', () => {
    expect(() => renderHook(() => useScrollToAnchor('nope', 1, 'character', null))).not.toThrow();
    expect(() => renderHook(() => useScrollToAnchor(null, 0, 'character', null))).not.toThrow();
  });
});