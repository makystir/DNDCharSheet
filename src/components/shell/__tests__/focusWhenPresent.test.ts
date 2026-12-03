import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusWhenPresent } from '../focusWhenPresent';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('focusWhenPresent', () => {
  it('focuses an element that is already in the page', () => {
    document.body.innerHTML = '<input id="target" />';
    focusWhenPresent('target');
    expect(document.activeElement?.id).toBe('target');
  });

  it('waits for an element that arrives later (a lazy page)', () => {
    vi.useFakeTimers();
    focusWhenPresent('late', 5, 100);
    vi.advanceTimersByTime(250);
    document.body.innerHTML = '<input id="late" />';
    vi.advanceTimersByTime(100);
    expect(document.activeElement?.id).toBe('late');
  });

  it('gives up quietly when the element never appears', () => {
    vi.useFakeTimers();
    expect(() => {
      focusWhenPresent('never', 3, 50);
      vi.advanceTimersByTime(1000);
    }).not.toThrow();
  });
});
