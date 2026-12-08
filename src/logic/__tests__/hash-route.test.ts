import { describe, it, expect } from 'vitest';
import { parseHash, formatHash, VALID_PAGES } from '../hash-route';

describe('hash-route', () => {
  it('round-trips every valid page (no sub-tab)', () => {
    for (const page of VALID_PAGES) {
      const hash = formatHash(page);
      expect(hash).toBe(`#${page}`);
      expect(parseHash(hash)).toEqual({ page, subTab: null, anchor: null });
    }
  });

  it('falls back to character (null sub-tab) for an empty hash', () => {
    expect(parseHash('')).toEqual({ page: 'character', subTab: null, anchor: null });
    expect(parseHash('#')).toEqual({ page: 'character', subTab: null, anchor: null });
  });

  it('falls back to character (null sub-tab) for an unknown hash', () => {
    expect(parseHash('#nonsense')).toEqual({ page: 'character', subTab: null, anchor: null });
    // 'spells' and 'inventory' are now valid pages; caster-gating is the App
    // route guard's job, not the parser's. Use a genuinely unknown page here.
    expect(parseHash('#gobbledygook')).toEqual({ page: 'character', subTab: null, anchor: null });
  });

  it('is case-insensitive on the page segment', () => {
    expect(parseHash('#COMBAT')).toEqual({ page: 'combat', subTab: null, anchor: null });
    expect(parseHash('#Settings')).toEqual({ page: 'settings', subTab: null, anchor: null });
  });

  it('parses a /subtab segment into subTab', () => {
    expect(parseHash('#character/skills')).toEqual({
      page: 'character',
      subTab: 'skills',
      anchor: null,
    });
  });

  it('returns a null sub-tab when the segment is absent', () => {
    expect(parseHash('#character')).toEqual({ page: 'character', subTab: null, anchor: null });
  });

  it('coerces a trailing-slash (empty) sub-tab segment to null', () => {
    expect(parseHash('#character/')).toEqual({ page: 'character', subTab: null, anchor: null });
  });

  it('formats a page with and without a sub-tab', () => {
    expect(formatHash('character')).toBe('#character');
    expect(formatHash('character', 'skills')).toBe('#character/skills');
    expect(formatHash('character', null)).toBe('#character');
  });

  it('round-trips a page + sub-tab through format then parse', () => {
    expect(parseHash(formatHash('character', 'species'))).toEqual({
      page: 'character',
      subTab: 'species',
      anchor: null,
    });
  });

  it('parses the Companions page with a sub-tab', () => {
    expect(parseHash('#companions/mounts')).toEqual({ page: 'companions', subTab: 'mounts', anchor: null });
    expect(formatHash('companions', 'hirelings')).toBe('#companions/hirelings');
  });

  it('discards the sub-tab segment when the page is invalid', () => {
    expect(parseHash('#bogus/foo')).toEqual({ page: 'character', subTab: null, anchor: null });
  });
  it('parses an anchor as the third segment', () => {
    expect(parseHash('#character/build/class-skills')).toEqual({ page: 'character', subTab: 'build', anchor: 'class-skills' });
  });

  it('parses an anchor with an empty sub-tab', () => {
    expect(parseHash('#advancement//subclass')).toEqual({ page: 'advancement', subTab: null, anchor: 'subclass' });
  });

  it('old hashes without anchors parse unchanged', () => {
    expect(parseHash('#character/identity')).toEqual({ page: 'character', subTab: 'identity', anchor: null });
    expect(parseHash('#spells')).toEqual({ page: 'spells', subTab: null, anchor: null });
    expect(parseHash('#spells/prepared/')).toEqual({ page: 'spells', subTab: 'prepared', anchor: null });
  });

  it('formats and round-trips anchors', () => {
    expect(formatHash('advancement', null, 'subclass')).toBe('#advancement//subclass');
    expect(formatHash('character', 'build', 'mastery')).toBe('#character/build/mastery');
    expect(parseHash(formatHash('advancement', undefined, 'feat-slots'))).toEqual({ page: 'advancement', subTab: null, anchor: 'feat-slots' });
  });

  it('an invalid page discards sub-tab and anchor', () => {
    expect(parseHash('#bogus/foo/bar')).toEqual({ page: 'character', subTab: null, anchor: null });
  });
});