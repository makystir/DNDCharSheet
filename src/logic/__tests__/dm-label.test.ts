// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanDmLabel, loadDmLabel, saveDmLabel, DM_LABEL_KEY, DM_LABEL_MAX } from '../dm-label';

beforeEach(() => localStorage.clear());

describe('A4 option 1: remembered DM label', () => {
  it('starts empty, saves per character and reads back', () => {
    expect(loadDmLabel('a')).toEqual({ label: '', sentAt: null });
    saveDmLabel('a', { label: '  Saturday   group ', sentAt: 5 });
    saveDmLabel('b', { label: 'Other', sentAt: null });
    expect(loadDmLabel('a')).toEqual({ label: 'Saturday group', sentAt: 5 });
    expect(loadDmLabel('b').label).toBe('Other');
  });
  it('limits the label length and drops an empty record', () => {
    expect(cleanDmLabel('x'.repeat(200))).toHaveLength(DM_LABEL_MAX);
    saveDmLabel('a', { label: 'L', sentAt: null });
    saveDmLabel('a', { label: ' ', sentAt: null });
    expect(JSON.parse(localStorage.getItem(DM_LABEL_KEY)!)).toEqual({});
  });
  it('ignores damaged stored data', () => {
    localStorage.setItem(DM_LABEL_KEY, '[1,2');
    expect(loadDmLabel('a')).toEqual({ label: '', sentAt: null });
    localStorage.setItem(DM_LABEL_KEY, JSON.stringify({ a: { label: 7, sentAt: 'x' }, b: 'no' }));
    expect(loadDmLabel('a')).toEqual({ label: '', sentAt: null });
  });
});

