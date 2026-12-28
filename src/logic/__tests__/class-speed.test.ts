/**
 * Regression: class Speed bonuses reach the Speed total and its tooltip breakdown.
 * PHB 2024 Barbarian "Fast Movement" (L5), Ranger "Roving" (L6), Monk "Unarmored Movement"
 * (L2, Monk Features table: +10 / +15 / +20 / +25 / +30 ft at levels 2 / 6 / 10 / 14 / 18).
 */
import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character } from '../../types/character';
import { speedBreakdown } from '../species';
import { monkUnarmoredMovementFt } from '../class-speed';

function build(id: string, level: number, worn?: string, shield?: boolean): Character {
  const inventory = [
    ...(worn ? [{ id: 'a1', kind: 'armor' as const, catalogId: worn, quantity: 1 }] : []),
    ...(shield ? [{ id: 's1', kind: 'armor' as const, catalogId: 'shield', quantity: 1 }] : []),
  ];
  return {
    ...BLANK_CHARACTER,
    level,
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 14, cha: 10 },
    classes: [{ id, level, skillChoices: [] } as never],
    inventory,
    equipped: { armorItemId: worn ? 'a1' : undefined, shieldItemId: shield ? 's1' : undefined },
  } as Character;
}
const sum = (b: { components: { value: number }[] }) => b.components.reduce((s, c) => s + c.value, 0);

describe('class speed bonuses', () => {
  it('Monk Unarmored Movement follows the Features table', () => {
    const table: Array<[number, number]> = [[1, 0], [2, 10], [5, 10], [6, 15], [9, 15], [10, 20], [13, 20], [14, 25], [17, 25], [18, 30], [20, 30]];
    for (const [level, ft] of table) expect(monkUnarmoredMovementFt(level)).toBe(ft);
    const bd = speedBreakdown(build('monk', 10));
    expect(bd.total).toBe(50);
    expect(sum(bd)).toBe(bd.total);
  });
  it('Monk loses it while wearing armor or wielding a Shield, and the zero row stays listed', () => {
    for (const c of [build('monk', 6, 'leather-armor'), build('monk', 6, undefined, true)]) {
      const bd = speedBreakdown(c);
      expect(bd.total).toBe(30);
      expect(bd.components.some((x) => x.label.startsWith('Monk Unarmored Movement') && x.value === 0)).toBe(true);
    }
  });
  it('Barbarian Fast Movement is +10 from level 5, lost only in Heavy armor', () => {
    expect(speedBreakdown(build('barbarian', 4)).total).toBe(30);
    expect(speedBreakdown(build('barbarian', 5)).total).toBe(40);
    expect(speedBreakdown(build('barbarian', 5, 'chain-shirt', true)).total).toBe(40);
    expect(speedBreakdown(build('barbarian', 5, 'plate-armor')).total).toBe(30);
  });
  it('Ranger Roving is +10 from level 6, lost only in Heavy armor', () => {
    expect(speedBreakdown(build('ranger', 5)).total).toBe(30);
    expect(speedBreakdown(build('ranger', 6)).total).toBe(40);
    expect(speedBreakdown(build('ranger', 6, 'chain-mail')).total).toBe(30);
  });
  it('other classes are unchanged', () => {
    expect(speedBreakdown(build('fighter', 20)).total).toBe(30);
  });
});
