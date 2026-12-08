import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNow, NOW_TICK_MS } from '../useNow';
import { visibleSuggestions } from '../../logic/assistant/visible';
import type { Suggestion } from '../../logic/assistant/types';

const SNOOZED: Suggestion = {
  id: 'rest:exhaustion',
  title: 't',
  rationale: '',
  category: 'health',
  urgency: 'recommended',
  action: { kind: 'navigate', page: 'combat' },
};

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes after 5 minutes so snooze expiry is re-evaluated', () => {
    const { result } = renderHook(() => useNow());
    const start = result.current[0];
    const state = { dismissed: [], snoozedUntil: { [SNOOZED.id]: start + NOW_TICK_MS - 1000 } };
    expect(visibleSuggestions([SNOOZED], state, start)).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(NOW_TICK_MS);
    });
    expect(result.current[0]).toBe(start + NOW_TICK_MS);
    expect(visibleSuggestions([SNOOZED], state, result.current[0])).toHaveLength(1);
  });

  it('refreshes on visibilitychange when the document becomes visible', () => {
    const { result } = renderHook(() => useNow());
    const start = result.current[0];
    vi.setSystemTime(start + 60_000); // time passes without a timer tick (tab asleep)

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current[0]).toBe(start + 60_000);
  });

  it('refresh() updates immediately and unmount removes the listener and timer', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { result, unmount } = renderHook(() => useNow());
    vi.setSystemTime(2_000_000);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(2_000_000);
    unmount();
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    remove.mockRestore();
  });
});
