import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { TEXT_SIZE_KEY, getTextSize, useTextSize } from '../useTextSize';

afterEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
});

describe('useTextSize', () => {
  it('defaults to normal with no class on <html>', () => {
    expect(getTextSize()).toBe('normal');
    const { result } = renderHook(() => useTextSize());
    expect(result.current.size).toBe('normal');
    expect(document.documentElement.className).not.toMatch(/text-size-/);
  });

  it('treats an unknown stored value as normal', () => {
    localStorage.setItem(TEXT_SIZE_KEY, 'huge');
    expect(getTextSize()).toBe('normal');
  });

  it('applies the class, persists, and replaces the previous class', () => {
    const { result } = renderHook(() => useTextSize());
    act(() => result.current.setSize('large'));
    expect(document.documentElement.classList.contains('text-size-large')).toBe(true);
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe('large');
    act(() => result.current.setSize('larger'));
    expect(document.documentElement.classList.contains('text-size-large')).toBe(false);
    expect(document.documentElement.classList.contains('text-size-larger')).toBe(true);
    act(() => result.current.setSize('normal'));
    expect(document.documentElement.className).not.toMatch(/text-size-/);
  });

  it('restores the saved size on mount', () => {
    localStorage.setItem(TEXT_SIZE_KEY, 'larger');
    const { result } = renderHook(() => useTextSize());
    expect(result.current.size).toBe('larger');
    expect(document.documentElement.classList.contains('text-size-larger')).toBe(true);
  });
});
