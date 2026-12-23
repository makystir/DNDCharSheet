import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_TOAST_CHARS, UNDO_TIMEOUT_MS, toastDurationMs } from '../../../config/toast-timing';
import { Toast } from '../Toast';

describe('toastDurationMs', () => {
  it('keeps a short plain toast at its requested time', () => {
    expect(toastDurationMs(3000, false, 'Saved')).toBe(3000);
  });

  it('raises a toast with an action to the undo window', () => {
    expect(toastDurationMs(3000, true, 'Sword removed')).toBe(UNDO_TIMEOUT_MS);
    expect(toastDurationMs(5000, true, 'Sword removed')).toBe(UNDO_TIMEOUT_MS);
  });

  it('raises a long message to the undo window', () => {
    expect(toastDurationMs(3000, false, 'x'.repeat(LONG_TOAST_CHARS + 1))).toBe(UNDO_TIMEOUT_MS);
  });

  it('never shortens a longer request', () => {
    expect(toastDurationMs(10000, true, 'Sword removed')).toBe(10000);
  });

  it('is at least 6 seconds', () => {
    expect(UNDO_TIMEOUT_MS).toBeGreaterThanOrEqual(6000);
  });
});

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps the Undo button for the whole undo window even when the caller asks for 3 s', () => {
    render(<Toast message="Sword removed" duration={3000} action={{ label: 'Undo', onAction: () => {} }} />);
    act(() => {
      vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1);
    });
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('still hides a short toast without an action after its own time', () => {
    render(<Toast message="Saved" duration={3000} />);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3001);
    });
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });
});
