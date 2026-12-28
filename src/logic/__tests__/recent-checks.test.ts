import { describe, expect, it } from 'vitest';
import { MAX_RECENT_CHECKS, pushRecentCheck, sanitizeRecentChecks } from '../recent-checks';

describe('recent checks', () => {
  it('puts the newest first, drops the older copy and caps the list', () => {
    expect(pushRecentCheck(['skill-stealth', 'save-dex'], 'save-dex')).toEqual(['save-dex', 'skill-stealth']);
    const many = ['abil-str', 'abil-dex', 'abil-con', 'abil-int'];
    expect(pushRecentCheck(many, 'skill-arcana')).toHaveLength(MAX_RECENT_CHECKS);
    expect(pushRecentCheck(many, 'skill-arcana')[0]).toBe('skill-arcana');
  });
  it('keeps only known, unique keys when reading a stored value', () => {
    expect(sanitizeRecentChecks(['skill-perception', 'bogus', 'skill-perception', 7, 'save-wis'])).toEqual(['skill-perception', 'save-wis']);
    expect(sanitizeRecentChecks('nope')).toEqual([]);
  });
});
