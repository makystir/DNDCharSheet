import { describe, expect, it } from 'vitest';
import { MAX_RECENT_CONDITIONS, pushRecentCondition, sanitizeRecentConditions } from '../recent-conditions';

describe('recent conditions', () => {
  it('puts the newest first, removes a repeat and caps the list', () => {
    expect(pushRecentCondition(['prone', 'blinded'], 'blinded')).toEqual(['blinded', 'prone']);
    const many = pushRecentCondition(['a', 'b', 'c', 'd'], 'e');
    expect(many).toHaveLength(MAX_RECENT_CONDITIONS);
    expect(many[0]).toBe('e');
  });

  it('keeps only known condition ids from untrusted storage', () => {
    expect(sanitizeRecentConditions('x')).toEqual([]);
    expect(sanitizeRecentConditions(['prone', 'not-a-condition', 'prone', 7, 'blinded'])).toEqual(['prone', 'blinded']);
  });
});
