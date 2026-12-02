import { describe, it, expect } from 'vitest';
import { formatAgo, formatDate, formatNumber } from '../dm-format';

describe('dm-format', () => {
  it('formats numbers the same way whatever the browser locale', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(0)).toBe('0');
  });
  it('formats a date as month/day/year', () => {
    expect(formatDate(new Date(2025, 2, 14, 12).getTime())).toBe('3/14/2025');
  });
  it('says how long ago a time was', () => {
    const now = new Date(2025, 5, 15, 12).getTime();
    expect(formatAgo(now - 5_000, now)).toBe('just now');
    expect(formatAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(formatAgo(now - 86_400_000, now)).toBe('1 day ago');
    expect(formatAgo(now - 3 * 86_400_000, now)).toBe('3 days ago');
    expect(formatAgo(now - 10 * 86_400_000, now)).toBe(formatDate(now - 10 * 86_400_000));
  });
});
