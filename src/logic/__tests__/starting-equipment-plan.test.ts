import { describe, it, expect } from 'vitest';
import type { InventoryItem } from '../../types/character';
import { getBackground } from '../../data/backgrounds';
import { BACKGROUND_PICK_PREFIX } from '../backgrounds';
import { resolveEquipment } from '../equipment-resolver';
import { entryChoiceOptions } from '../starting-equipment';
import {
  DEFAULT_STARTING_RULES,
  buildStartingPlan,
  catalogValueCopper,
  normalizeStartingState,
  planStartingEquipment,
  purseBreakdown,
  refundsBreakdown,
  sellMore,
  soldBreakdown,
  startingRulesFrom,
  undoSell,
} from '../starting-equipment-plan';
import type { StartingInput, StartingItems, StartingRules } from '../starting-equipment-plan';

const eq = (catalogId: string, quantity = 1): InventoryItem => ({ id: `i-${catalogId}-${quantity}`, kind: 'equipment', catalogId, quantity });
const wp = (catalogId: string, quantity = 1): InventoryItem => ({ id: `w-${catalogId}-${quantity}`, kind: 'weapon', catalogId, quantity });
const items = (classItems: InventoryItem[], backgroundItems: InventoryItem[], classGoldGp = 0, backgroundGoldGp = 0): StartingItems => ({
  classItems,
  backgroundItems,
  classGoldGp,
  backgroundGoldGp,
});
const ON: StartingRules = { mergeDuplicates: true, sellBack: false };
const SELL: StartingRules = { mergeDuplicates: true, sellBack: true };

const input = (over: Partial<StartingInput>): StartingInput => ({
  classId: 'wizard',
  classOption: 'A',
  classPicks: {},
  background: getBackground('acolyte'),
  backgroundChoice: 'A',
  rules: DEFAULT_STARTING_RULES,
  sellBack: {},
  cart: {},
  ...over,
});

describe('catalogValueCopper (PHB 2024 chapter 6 prices)', () => {
  it('converts gp, sp and cp correctly', () => {
    expect(catalogValueCopper('weapon', 'dagger', 2)).toBe(400); // 2 GP each
    expect(catalogValueCopper('weapon', 'quarterstaff', 1)).toBe(20); // 2 SP
    expect(catalogValueCopper('equipment', 'quiver', 1)).toBe(100); // 1 GP
    expect(catalogValueCopper('equipment', 'arrows', 20)).toBe(100); // 20 arrows 1 GP
    expect(catalogValueCopper('equipment', 'book', 1)).toBe(2500); // 25 GP
    expect(catalogValueCopper('equipment', 'parchment', 10)).toBe(100); // 1 SP each
  });
  it('is undefined for the unpriced Spellbook and unknown ids', () => {
    expect(catalogValueCopper('equipment', 'spellbook', 1)).toBeUndefined();
    expect(catalogValueCopper('equipment', 'no-such-item', 1)).toBeUndefined();
  });
});

describe('merge duplicates', () => {
  it('drops the background copy and refunds its cost when both sets have the item', () => {
    const plan = planStartingEquipment(items([wp('dagger', 2)], [wp('dagger', 2), eq('rope')]), ON, {}, {});
    expect(plan.dropped).toHaveLength(1);
    expect(plan.dropped[0]).toMatchObject({ name: 'Dagger', quantity: 2, refundCopper: 400 });
    expect(plan.backgroundItems.map((i) => i.catalogId)).toEqual(['rope']);
    expect(plan.classItems.map((i) => i.catalogId)).toEqual(['dagger']);
    expect(plan.purse.refundCopper).toBe(400);
    expect(plan.dropped[0].breakdown.total).toBe(4);
    expect(plan.dropped[0].breakdown.components[0].label).toContain('Dagger');
  });

  it('drops the background quantity when quantities differ', () => {
    const plan = planStartingEquipment(items([eq('arrows', 20)], [eq('arrows', 40)]), ON, {}, {});
    expect(plan.dropped[0]).toMatchObject({ quantity: 40, refundCopper: 200 });
    expect(plan.backgroundItems).toHaveLength(0);
    expect(plan.classItems[0].quantity).toBe(20);
  });

  it('keeps both copies when the rule is off', () => {
    const plan = planStartingEquipment(items([eq('quiver')], [eq('quiver')]), { mergeDuplicates: false, sellBack: false }, {}, {});
    expect(plan.dropped).toHaveLength(0);
    expect(plan.backgroundItems).toHaveLength(1);
    expect(plan.purse.refundCopper).toBe(0);
  });

  it('keeps an unpriced duplicate and says why', () => {
    const plan = planStartingEquipment(items([eq('spellbook')], [eq('spellbook')]), ON, {}, {});
    expect(plan.dropped).toHaveLength(0);
    expect(plan.backgroundItems).toHaveLength(1);
    expect(plan.keptDuplicates[0].note).toMatch(/prints no price/);
  });

  it('compares packs only with the same pack, never their contents', () => {
    const pack = (name: string) => resolveEquipment(name).flatMap((r) => (r.kind === 'choice' ? [] : [r.item]))[0];
    const different = planStartingEquipment(items([pack("Explorer's Pack")], [pack("Scholar's Pack"), eq('rope')]), ON, {}, {});
    expect(different.dropped).toHaveLength(0);
    const same = planStartingEquipment(items([pack("Explorer's Pack")], [pack("Explorer's Pack")]), ON, {}, {});
    expect(same.dropped[0]).toMatchObject({ name: "Explorer's Pack", refundCopper: 1000 });
  });

  it('does not match custom items or different catalog items', () => {
    const custom = { id: 'c', kind: 'equipment' as const, name: 'Odd thing', quantity: 1 };
    const plan = planStartingEquipment(items([custom, wp('dagger')], [{ ...custom, id: 'c2' }, wp('shortsword')]), ON, {}, {});
    expect(plan.dropped).toHaveLength(0);
    expect(plan.backgroundItems).toHaveLength(2);
  });

  it('treats a resolved pick-one item by its resolved id (Cleric and Acolyte Holy Symbol)', () => {
    const options = entryChoiceOptions('Holy Symbol') ?? [];
    expect(options.length).toBeGreaterThan(1);
    const [first, second] = options;
    const bg = getBackground('acolyte');
    const same = buildStartingPlan(input({ classId: 'cleric', background: bg, classPicks: { 'Holy Symbol': first, [BACKGROUND_PICK_PREFIX + 'Holy Symbol']: first } }));
    expect(same.dropped.map((d) => d.name)).toContain(first);
    const other = buildStartingPlan(input({ classId: 'cleric', background: bg, classPicks: { 'Holy Symbol': first, [BACKGROUND_PICK_PREFIX + 'Holy Symbol']: second } }));
    expect(other.dropped.map((d) => d.name)).not.toContain(second);
  });

  it('no refund breakdown component is missing: refunds sum to the total', () => {
    const plan = planStartingEquipment(items([wp('dagger', 2), eq('quiver')], [wp('dagger', 2), eq('quiver')]), ON, {}, {});
    const b = refundsBreakdown(plan);
    expect(b.total).toBe(5);
    expect(b.components.reduce((s, c) => s + c.value, 0)).toBe(b.total);
  });
});

describe('sell back', () => {
  const base = items([wp('dagger', 2), eq('arrows', 20)], [eq('rope')], 5, 8);

  it('does nothing while the rule is off', () => {
    const plan = planStartingEquipment(base, ON, { 'class|weapon:dagger': 2 }, {});
    expect(plan.purse.soldCopper).toBe(0);
    expect(plan.classItems).toHaveLength(2);
    expect(plan.customized).toBe(false);
  });

  it('removes the sold pieces, credits their PHB cost and marks the inventory customized', () => {
    const plan = planStartingEquipment(base, SELL, { 'class|weapon:dagger': 1, 'class|equipment:arrows': 20 }, {});
    expect(plan.classItems.find((i) => i.catalogId === 'dagger')?.quantity).toBe(1);
    expect(plan.classItems.some((i) => i.catalogId === 'arrows')).toBe(false);
    expect(plan.purse.soldCopper).toBe(200 + 100);
    expect(plan.customized).toBe(true);
    expect(soldBreakdown(plan).total).toBe(3);
  });

  it('refuses an unpriced item with a reason', () => {
    const plan = planStartingEquipment(items([eq('spellbook')], []), SELL, { 'class|equipment:spellbook': 1 }, {});
    expect(plan.lines[0].unsellableReason).toMatch(/cannot be sold back/);
    expect(plan.purse.soldCopper).toBe(0);
    expect(plan.classItems).toHaveLength(1);
  });

  it('clamps to the quantity owned and sells ammunition by the bundle', () => {
    const plan = planStartingEquipment(base, SELL, { 'class|weapon:dagger': 9 }, {});
    expect(plan.lines.find((l) => l.catalogId === 'dagger')?.sold).toBe(2);
    const arrows = plan.lines.find((l) => l.catalogId === 'arrows');
    expect(arrows?.step).toBe(20);
    expect(sellMore(arrows!, {})).toEqual({ 'class|equipment:arrows': 20 });
  });

  it('adds sold gold to the purse so it can be spent, and undo deducts it again', () => {
    const sold = { 'class|weapon:dagger': 2 };
    const cart = { 'weapon:dagger': 2 }; // 4 GP, paid for with the 4 GP from selling
    const plan = planStartingEquipment(base, SELL, sold, cart);
    expect(plan.purse.budgetCopper).toBe(500 + 800 + 400);
    expect(plan.purse.remainingCopper).toBe(500 + 800 + 400 - 400);
    const line = plan.lines.find((l) => l.catalogId === 'dagger')!;
    expect(undoSell(plan, line, sold)).toEqual({ 'class|weapon:dagger': 1 });
    // Spend everything, then the sale can no longer be undone.
    const broke = planStartingEquipment(base, SELL, sold, { 'weapon:dagger': 8 });
    expect(broke.purse.remainingCopper).toBe(100); // 1 GP left, but undoing a 2 GP sale needs 2 GP
    expect(undoSell(broke, broke.lines.find((l) => l.catalogId === 'dagger')!, sold)).toBeUndefined();
  });

  it('normalizeStartingState drops stale sell-backs and trims purchases so the purse is never negative', () => {
    const inp = input({ classId: 'wizard', rules: SELL, sellBack: { 'class|weapon:dagger': 2, 'class|weapon:gone': 3 }, cart: { 'weapon:dagger': 99 } });
    const normalized = normalizeStartingState(inp);
    expect(normalized.sellBack).toEqual({ 'class|weapon:dagger': 2 });
    const plan = buildStartingPlan({ ...inp, ...normalized });
    expect(plan.purse.remainingCopper).toBeGreaterThanOrEqual(0);
    const off = normalizeStartingState({ ...inp, rules: ON });
    expect(off.sellBack).toEqual({});
  });
});

describe('purse breakdown', () => {
  it('lists gold, refunds, sell-backs and purchases and sums to the remaining gold', () => {
    const plan = planStartingEquipment(items([wp('dagger', 2)], [wp('dagger', 2)], 5, 8), SELL, { 'class|weapon:dagger': 1 }, { 'equipment:rope': 1 });
    const b = purseBreakdown(plan);
    expect(b.components.map((c) => c.label)).toEqual([
      'Class starting gold (GP)',
      'Background gold (GP)',
      'Duplicate refunds (GP)',
      'Sold back (GP)',
      'Spent on purchases (GP)',
    ]);
    // 5 + 8 + 4 (refund) + 2 (sold) - 1 (Rope) = 18
    expect(b.total).toBe(18);
    expect(b.components.reduce((s, c) => s + c.value, 0)).toBe(18);
  });
  it('is the plain gold-minus-purchases breakdown with nothing merged or sold', () => {
    const plan = planStartingEquipment(items([wp('dagger')], [eq('rope')], 5, 8), { mergeDuplicates: false, sellBack: false }, {}, {});
    expect(purseBreakdown(plan).components.map((c) => c.label)).toEqual([
      'Class starting gold (GP)',
      'Background gold (GP)',
      'Spent on purchases (GP)',
    ]);
  });
});

describe('startingRulesFrom', () => {
  it('merges unless false and sells back only when true', () => {
    expect(startingRulesFrom(undefined)).toEqual({ mergeDuplicates: true, sellBack: false });
    expect(startingRulesFrom({ mergeDuplicates: false, sellBack: true })).toEqual({ mergeDuplicates: false, sellBack: true });
  });
});

describe('golden overlaps in the real class and background data (PHB 2024 chapter 6 prices)', () => {
  const refunds = (classId: string, classOption: string, bgId: string, classPicks: Record<string, string> = {}) => {
    const plan = buildStartingPlan(input({ classId, classOption, background: getBackground(bgId), classPicks }));
    return Object.fromEntries(plan.dropped.map((d) => [d.name, d.refundCopper]));
  };
  it.each([
    ['rogue', 'A', 'criminal', { Dagger: 400, "Thieves' Tools": 2500 }],
    ['wizard', 'A', 'acolyte', { Robe: 100 }],
    ['warlock', 'A', 'acolyte', { Book: 2500 }],
    ['druid', 'A', 'sage', { Quarterstaff: 20 }],
    ['druid', 'A', 'farmer', { Sickle: 100 }],
    ['druid', 'A', 'hermit', { Quarterstaff: 20, 'Herbalism Kit': 500 }],
    ['ranger', 'A', 'soldier', { Arrows: 100, Quiver: 100 }],
    ['fighter', 'B', 'guide', { Arrows: 100, Quiver: 100 }],
    ['rogue', 'A', 'guide', { Shortbow: 2500 }],
    ['monk', 'A', 'guard', { Spear: 100 }],
    ['bard', 'A', 'sailor', { Dagger: 200 }],
  ] as const)('%s %s + %s', (cls, opt, bg, expected) => {
    expect(refunds(cls, opt, bg)).toMatchObject(expected);
  });
  it('a gold-only class option has nothing to merge', () => {
    expect(refunds('wizard', 'B', 'acolyte')).toEqual({});
  });
});
