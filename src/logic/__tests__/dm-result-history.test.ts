import { describe, it, expect } from 'vitest';
import { MAX_PREVIOUS_RESULTS, pushPrevious, swapPrevious } from '../dm-result-history';

describe('dm-result-history', () => {
  it('keeps the newest three, newest first', () => {
    let list: string[] = [];
    for (const x of ['a', 'b', 'c', 'd']) list = pushPrevious(list, x);
    expect(MAX_PREVIOUS_RESULTS).toBe(3);
    expect(list).toEqual(['d', 'c', 'b']);
  });
  it('swaps a previous result with the current one so nothing is lost', () => {
    const r = swapPrevious(['b', 'a'], 'c', 1);
    expect(r.current).toBe('a');
    expect(r.list).toEqual(['b', 'c']);
  });
  it('restores into an empty current and drops the entry from the list', () => {
    const r = swapPrevious(['b', 'a'], null, 0);
    expect(r.current).toBe('b');
    expect(r.list).toEqual(['a']);
  });
  it('ignores an index outside the list', () => {
    const r = swapPrevious(['b'], 'c', 5);
    expect(r.current).toBe('c');
    expect(r.list).toEqual(['b']);
  });
});
