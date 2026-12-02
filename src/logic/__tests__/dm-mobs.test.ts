import { describe, it, expect } from 'vitest';
import { MOB_GROUP_SIZES, MOB_RESULTS, mobResult, mobSuccessCount, rollNeeded } from '../dm-mobs';

// Spot checks copied from the DMG 2024 page image (printed p.83) and the worked examples on p.82.
describe('Mob Results table', () => {
  it('has the 20 printed rows, each with a result for every printed group size', () => {
    expect(MOB_RESULTS).toHaveLength(20);
    expect(MOB_RESULTS.map((r) => r.normal)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const r of MOB_RESULTS) expect(r.successes).toHaveLength(MOB_GROUP_SIZES.length);
  });

  it('never increases as the roll needed rises', () => {
    for (let col = 0; col < MOB_GROUP_SIZES.length; col++) {
      for (let i = 1; i < MOB_RESULTS.length; i++) {
        expect(MOB_RESULTS[i].successes[col]).toBeLessThanOrEqual(MOB_RESULTS[i - 1].successes[col]);
      }
    }
  });

  it('matches the book examples', () => {
    expect(rollNeeded(18, 3)).toBe(15);
    expect(mobResult(15, 'normal', 8)?.fraction).toBe('2/8'); // zombies hit the Fighter
    expect(mobResult(rollNeeded(16, 3), 'normal', 8)?.fraction).toBe('3/8'); // Shatter, roll needed 13
    expect(mobResult(rollNeeded(16, -2), 'normal', 6)?.fraction).toBe('1/6'); // Fireball, roll needed 18
    expect(mobSuccessCount(18, 'normal', 6, 12)?.count).toBe(2); // twelve times 1/6 is 2
  });

  it('reads printed cells', () => {
    expect(mobResult(1, 'normal', 4)?.fraction).toBe('4/4');
    expect(mobResult(3, 'normal', 6)?.fraction).toBe('5/6');
    expect(mobResult(7, 'normal', 10)?.fraction).toBe('7/10');
    expect(mobResult(19, 'normal', 4)?.fraction).toBe('0/4');
    expect(mobResult(20, 'normal', 10)?.fraction).toBe('1/10');
  });

  it('uses the Advantage and Disadvantage columns as printed', () => {
    expect(mobResult(1, 'advantage', 8)?.row).toBe(1);
    expect(mobResult(4, 'advantage', 8)?.row).toBe(1);
    expect(mobResult(5, 'advantage', 8)?.row).toBe(2);
    expect(mobResult(13, 'advantage', 8)?.row).toBe(8);
    expect(mobResult(20, 'advantage', 10)?.fraction).toBe('1/10');
    expect(mobResult(15, 'advantage', 5)?.row).toBe(11);
    expect(mobResult(1, 'disadvantage', 4)?.row).toBe(1);
    expect(mobResult(14, 'disadvantage', 10)?.row).toBe(19);
    expect(mobResult(15, 'disadvantage', 10)?.row).toBe(19);
    expect(mobResult(17, 'disadvantage', 10)?.fraction).toBe('1/10');
  });

  it('treats a roll needed of 1 or less as the first row', () => {
    expect(mobResult(-3, 'normal', 8)?.fraction).toBe('8/8');
    expect(mobResult(0, 'advantage', 8)?.fraction).toBe('8/8');
  });

  it('gives no result where the book prints none', () => {
    expect(mobResult(21, 'normal', 8)).toBeUndefined();
    expect(mobResult(21, 'advantage', 8)).toBeUndefined();
    expect(mobResult(18, 'disadvantage', 8)).toBeUndefined();
    expect(mobResult(Number.NaN, 'normal', 8)).toBeUndefined();
  });

  it('every roll needed from 1 to 20 lands on exactly one Advantage row, and 1 to 17 on one Disadvantage row', () => {
    for (let n = 1; n <= 20; n++) expect(mobResult(n, 'advantage', 4), `adv ${n}`).toBeDefined();
    for (let n = 1; n <= 17; n++) expect(mobResult(n, 'disadvantage', 4), `dis ${n}`).toBeDefined();
  });
});
