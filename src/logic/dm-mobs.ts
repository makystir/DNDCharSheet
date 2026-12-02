/**
 * Mob attack helper (optional rule, DMG 2024 "Mobs" > "Average Results", printed pp.82-83,
 * Docs/DungeonMastersGuide.md L3254-3346). Implements the printed Mob Results table and nothing else.
 *
 * Steps (DMG): Roll needed = target number - monster's bonus. Find the roll needed in the Normal column
 * (or With Advantage / With Disadvantage when ALL the monsters have it), then read across to the group
 * size: that fraction of the monsters succeeds. The table prints group sizes of 4, 5, 6, 8 and 10 only.
 *
 * The table below was transcribed from the page image (PDF page 86), not from the OCR text, which is damaged.
 */
export const MOB_GROUP_SIZES = [4, 5, 6, 8, 10] as const;
export type MobGroupSize = (typeof MOB_GROUP_SIZES)[number];
export type MobMode = 'normal' | 'advantage' | 'disadvantage';

interface MobRow {
  /** The Normal-column roll needed (1-20). */
  normal: number;
  /** The With Advantage roll needed that lines up with this row; null where the book prints a dash. */
  advantage: [number, number] | null;
  /** The With Disadvantage roll needed that lines up with this row; null where the book prints a dash. */
  disadvantage: [number, number] | null;
  /** Successes out of 4, 5, 6, 8, 10 (in that order). */
  successes: [number, number, number, number, number];
}

/** DMG 2024 p.83, "Mob Results". */
export const MOB_RESULTS: readonly MobRow[] = [
  { normal: 1, advantage: [1, 4], disadvantage: [1, 1], successes: [4, 5, 6, 8, 10] },
  { normal: 2, advantage: [5, 6], disadvantage: null, successes: [4, 5, 6, 8, 10] },
  { normal: 3, advantage: [7, 8], disadvantage: [2, 2], successes: [4, 5, 5, 7, 9] },
  { normal: 4, advantage: [9, 9], disadvantage: null, successes: [3, 4, 5, 7, 9] },
  { normal: 5, advantage: [10, 10], disadvantage: [3, 3], successes: [3, 4, 5, 6, 8] },
  { normal: 6, advantage: [11, 11], disadvantage: null, successes: [3, 4, 5, 6, 8] },
  { normal: 7, advantage: [12, 12], disadvantage: [4, 4], successes: [3, 4, 4, 6, 7] },
  { normal: 8, advantage: [13, 13], disadvantage: [5, 5], successes: [3, 3, 4, 5, 7] },
  { normal: 9, advantage: [14, 14], disadvantage: null, successes: [2, 3, 4, 5, 6] },
  { normal: 10, advantage: null, disadvantage: [6, 6], successes: [2, 3, 3, 4, 6] },
  { normal: 11, advantage: [15, 15], disadvantage: [7, 7], successes: [2, 3, 3, 4, 5] },
  { normal: 12, advantage: [16, 16], disadvantage: null, successes: [2, 2, 3, 4, 5] },
  { normal: 13, advantage: null, disadvantage: [8, 8], successes: [2, 2, 2, 3, 4] },
  { normal: 14, advantage: [17, 17], disadvantage: [9, 9], successes: [1, 2, 2, 3, 4] },
  { normal: 15, advantage: [18, 18], disadvantage: [10, 10], successes: [1, 2, 2, 2, 3] },
  { normal: 16, advantage: null, disadvantage: [11, 11], successes: [1, 1, 2, 2, 3] },
  { normal: 17, advantage: [19, 19], disadvantage: [12, 12], successes: [1, 1, 1, 2, 2] },
  { normal: 18, advantage: null, disadvantage: [13, 13], successes: [1, 1, 1, 1, 2] },
  { normal: 19, advantage: [20, 20], disadvantage: [14, 15], successes: [0, 1, 1, 1, 1] },
  { normal: 20, advantage: null, disadvantage: [16, 17], successes: [0, 0, 0, 0, 1] },
];

export interface MobResult {
  /** The row that matched. */
  row: number;
  successes: number;
  outOf: MobGroupSize;
  /** The printed fraction, e.g. "2/8". */
  fraction: string;
}

/** Step 1: roll needed = target number - monster's bonus. */
export function rollNeeded(targetNumber: number, monsterBonus: number): number {
  return targetNumber - monsterBonus;
}

/**
 * Steps 2 and 3: look the roll needed up in the printed table. A roll needed of 1 or less is the first row
 * (every roll succeeds: 4/4 ... 10/10). Undefined when the printed table has no row for the number: a roll
 * above 20 (Normal), or one the book prints no entry for in the Advantage (above 20) or Disadvantage (above
 * 17) column. In those cases the book gives no result and the DM decides.
 */
export function mobResult(needed: number, mode: MobMode, outOf: MobGroupSize): MobResult | undefined {
  if (!Number.isFinite(needed)) return undefined;
  const n = Math.trunc(needed);
  let row: MobRow | undefined;
  if (mode === 'normal') {
    if (n > 20) return undefined;
    row = MOB_RESULTS[Math.max(1, n) - 1];
  } else {
    const key = mode;
    const clamped = Math.max(1, n);
    // A dash row never owns a roll: the roll needed matches the row whose printed range holds it.
    row = MOB_RESULTS.find((r) => {
      const range = r[key];
      return range !== null && clamped >= range[0] && clamped <= range[1];
    });
  }
  if (!row) return undefined;
  const successes = row.successes[MOB_GROUP_SIZES.indexOf(outOf)];
  return { row: row.normal, successes, outOf, fraction: `${successes}/${outOf}` };
}

/**
 * How many of `count` identical monsters succeed, as the book says: "Read across the table to find a fractional
 * number of successes you can easily apply to the group". The fraction is applied to the whole group and
 * rounded down (DMG 2024 example: twelve times 1/6 is 2). Undefined when the table has no result.
 */
export function mobSuccessCount(needed: number, mode: MobMode, outOf: MobGroupSize, count: number): { result: MobResult; count: number } | undefined {
  const result = mobResult(needed, mode, outOf);
  if (!result || !Number.isInteger(count) || count < 0) return undefined;
  return { result, count: Math.floor((count * result.successes) / outOf) };
}
