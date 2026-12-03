import { describe, it, expect } from 'vitest';
import { formatCoinDelta, pushRecentCoinDelta, sanitizeRecentCoinDeltas, MAX_RECENT_COIN_DELTAS } from '../recent-coin-deltas';
import { ZERO_CURRENCY } from '../currency';

const d = (o: Partial<typeof ZERO_CURRENCY>) => ({ ...ZERO_CURRENCY, ...o });

describe('formatCoinDelta', () => {
  it('lists the non-zero denominations with signs, in coin order', () => {
    expect(formatCoinDelta(d({ gp: 25 }))).toBe('+25 GP');
    expect(formatCoinDelta(d({ cp: 10, sp: -5 }))).toBe('-5 SP +10 CP');
  });
});

describe('pushRecentCoinDelta', () => {
  it('puts the newest first, drops an identical older entry and caps the list', () => {
    let list = [] as ReturnType<typeof d>[];
    list = pushRecentCoinDelta(list, d({ gp: 1 }));
    list = pushRecentCoinDelta(list, d({ gp: 2 }));
    list = pushRecentCoinDelta(list, d({ gp: 1 }));
    expect(list.map((x) => x.gp)).toEqual([1, 2]);
    for (let i = 10; i < 20; i++) list = pushRecentCoinDelta(list, d({ gp: i }));
    expect(list).toHaveLength(MAX_RECENT_COIN_DELTAS);
  });
  it('does not remember a change that changes nothing', () => {
    expect(pushRecentCoinDelta([], ZERO_CURRENCY)).toEqual([]);
  });
});

describe('sanitizeRecentCoinDeltas', () => {
  it('keeps whole-number deltas and drops everything else', () => {
    const out = sanitizeRecentCoinDeltas([
      { gp: 5 },
      { gp: 5 },
      { gp: 1.5 },
      { gp: 'x' },
      { gp: 9999999 },
      { gp: 0 },
      null,
      'text',
      { sp: -3, cp: 2 },
    ]);
    expect(out).toEqual([d({ gp: 5 }), d({ sp: -3, cp: 2 })]);
  });
  it('is empty for a value that is not a list', () => {
    expect(sanitizeRecentCoinDeltas('nope')).toEqual([]);
    expect(sanitizeRecentCoinDeltas(undefined)).toEqual([]);
  });
});
