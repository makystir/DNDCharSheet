import { describe, expect, it } from 'vitest';
import { describeRoll, oneTapRoll } from '../one-tap-roll';

/** An RNG that returns the given values in order (each in [0, 1)). */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe('oneTapRoll', () => {
  it('rolls one die and totals it with the modifiers and the Exhaustion line', () => {
    const r = oneTapRoll(seq(0.5), 'normal', 1, [{ label: 'Dexterity modifier', value: 3 }]);
    expect(r.rolls).toEqual([11]);
    expect(r.natural).toBe(11);
    expect(r.total).toBe(11 + 3 - 2);
    expect(r.breakdown.components.map((c) => c.label)).toContain('Dexterity modifier');
  });

  it('keeps the higher die with Advantage and the lower with Disadvantage', () => {
    const adv = oneTapRoll(seq(0.05, 0.95), 'advantage', 0);
    expect(adv.rolls).toEqual([2, 20]);
    expect(adv.natural).toBe(20);
    const dis = oneTapRoll(seq(0.05, 0.95), 'disadvantage', 0);
    expect(dis.natural).toBe(2);
    expect(dis.mode).toBe('disadvantage');
  });

  it('judges the natural die, not the total', () => {
    expect(oneTapRoll(seq(0.99), 'normal', 3).natural).toBe(20);
  });
});

describe('describeRoll', () => {
  it('names the total, the kept die and the mode', () => {
    expect(describeRoll({ total: 17, natural: 12, mode: 'normal', rolls: [12] })).toBe('17 (rolled 12)');
    expect(describeRoll({ total: 9, natural: 4, mode: 'disadvantage', rolls: [4, 15] })).toBe(
      '9 (rolled 4 of 4 and 15, Disadvantage)',
    );
  });
});
