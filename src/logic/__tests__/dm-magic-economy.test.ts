import { describe, it, expect } from 'vitest';
import {
  AWARDED_BY_LEVEL,
  AWARDED_TOTALS,
  AWARD_RARITIES,
  CRAFTING,
  RARITY_VALUE_GP,
} from '../../data/dmg-magic-economy';
import {
  addLedgerEntry,
  addWish,
  awardWish,
  browserItems,
  craftingEstimate,
  filterBrowserItems,
  overstockCount,
  raritiesIn,
  rarityValue,
  removeLedgerEntry,
  restoreLedgerEntry,
  singleRarity,
  tierForLevel,
  tierGivenBreakdown,
  trackerGrid,
} from '../dm-magic-economy';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';
import type { DmItemLedgerEntry } from '../../types/dm';

const sum = (b: { components: { value: number }[] }) => b.components.reduce((a, c) => a + c.value, 0);

describe('DMG 2024 magic item tables (values from the page images)', () => {
  it('values by rarity, p.217', () => {
    expect(RARITY_VALUE_GP).toEqual({ common: 100, uncommon: 400, rare: 4000, veryRare: 40000, legendary: 200000, artifact: null });
  });
  it('crafting time and cost, p.220', () => {
    expect(CRAFTING).toEqual({
      common: { days: 5, costGp: 50 },
      uncommon: { days: 10, costGp: 200 },
      rare: { days: 50, costGp: 2000 },
      veryRare: { days: 125, costGp: 20000 },
      legendary: { days: 250, costGp: 100000 },
    });
  });
  it('awarded by level, p.218: rows add up to the printed All Items and Total figures', () => {
    for (const row of AWARDED_BY_LEVEL) expect(AWARD_RARITIES.reduce((a, r) => a + row.counts[r], 0)).toBe(row.all);
    for (const r of AWARD_RARITIES) expect(AWARDED_BY_LEVEL.reduce((a, row) => a + row.counts[r], 0)).toBe(AWARDED_TOTALS[r]);
    expect(AWARDED_BY_LEVEL.map((r) => r.all)).toEqual([11, 34, 30, 25]);
    expect(AWARDED_TOTALS.all).toBe(100);
  });
});

describe('rarityValue', () => {
  it('gives the table value, halves consumables, and is null for an Artifact', () => {
    expect(rarityValue('rare', false)?.total).toBe(4000);
    const half = rarityValue('common', true);
    expect(half?.total).toBe(50);
    expect(sum(half!)).toBe(50);
    expect(rarityValue('artifact', false)).toBeNull();
  });
});

describe('craftingEstimate', () => {
  it('uses the table', () => {
    const e = craftingEstimate('rare', false, 1);
    expect(e.days.total).toBe(50);
    expect(e.cost.total).toBe(2000);
  });
  it('halves for a consumable, rounding down, and the breakdown sums to the total', () => {
    const e = craftingEstimate('common', true, 1);
    expect(e.days.total).toBe(2);
    expect(e.cost.total).toBe(25);
    expect(sum(e.days)).toBe(2);
    expect(sum(e.cost)).toBe(25);
  });
  it('divides the time by the characters working on it', () => {
    const e = craftingEstimate('veryRare', false, 2);
    expect(e.days.total).toBe(62);
    expect(sum(e.days)).toBe(62);
    expect(e.cost.total).toBe(20000);
    expect(craftingEstimate('rare', false, 0).days.total).toBe(50);
  });
});

describe('tiers and the tracker', () => {
  it('maps levels to tiers', () => {
    expect([1, 4, 5, 10, 11, 16, 17, 20].map(tierForLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('overstocks by 25 percent, rounded up (the book: 11 becomes 14)', () => {
    expect(overstockCount(11)).toBe(14);
  });
  const entry = (id: string, rarity: DmItemLedgerEntry['rarity'], tier: 1 | 2 | 3 | 4): DmItemLedgerEntry => ({
    id, itemName: id, rarity, to: 'party', toName: '', tier, via: 'manual', at: 0,
  });
  it('fills the tier first, then a lower tier, then a higher one', () => {
    // Tier 2 has 1 Very Rare circle, tier 1 none, tier 3 seven.
    const g = trackerGrid([entry('a', 'veryRare', 2), entry('b', 'veryRare', 2)]);
    expect(g[2].veryRare.given).toBe(1);
    expect(g[3].veryRare.given).toBe(1);
    // Tier 1 has one Rare circle; a second tier-1 Rare has no lower tier, so it moves to tier 2.
    const h = trackerGrid([entry('c', 'rare', 1), entry('d', 'rare', 1)]);
    expect(h[1].rare.given).toBe(1);
    expect(h[2].rare.given).toBe(1);
    // Tier 2 common full (10) sends the 11th to tier 1.
    const many = Array.from({ length: 11 }, (_, i) => entry(`e${i}`, 'common', 2));
    const k = trackerGrid(many);
    expect(k[2].common.given).toBe(10);
    expect(k[1].common.given).toBe(1);
  });
  it('skips Artifacts and unknown rarities, and the tier breakdown sums', () => {
    const g = trackerGrid([entry('a', 'artifact', 1), entry('b', undefined, 1), entry('c', 'common', 1)]);
    const b = tierGivenBreakdown(g, 1);
    expect(b.total).toBe(1);
    expect(sum(b)).toBe(1);
  });
});

describe('catalog browser', () => {
  it('reads rarities from printed text', () => {
    expect(raritiesIn('Uncommon (+1), Rare (+2), or Very Rare (+3)')).toEqual(['uncommon', 'rare', 'veryRare']);
    expect(raritiesIn('Very Rare')).toEqual(['veryRare']);
    expect(raritiesIn('Common')).toEqual(['common']);
    expect(raritiesIn('Rarity Varies')).toEqual([]);
    expect(singleRarity('Legendary')).toBe('legendary');
    expect(singleRarity('Rare or Very Rare')).toBeUndefined();
  });
  it('merges both catalogs with unique keys and filters', () => {
    const all = browserItems();
    expect(new Set(all.map((i) => i.key)).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(257);
    const legendary = filterBrowserItems(all, { query: '', rarity: 'legendary', category: '' });
    expect(legendary.length).toBeGreaterThan(0);
    expect(legendary.every((i) => i.rarities.includes('legendary'))).toBe(true);
    expect(filterBrowserItems(all, { query: 'bag of holding', rarity: '', category: '' }).map((i) => i.name)).toContain('Bag of Holding');
  });
});

describe('ledger and wish list', () => {
  const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
  const e: DmItemLedgerEntry = { id: 'l1', itemName: '  Ring  of Mending ', rarity: 'common', to: 'party', toName: 'The party', tier: 1, via: 'code', at: 5 };
  it('adds, removes and restores at the same position', () => {
    let d = addLedgerEntry(base(), 'c', e, 2);
    d = addLedgerEntry(d, 'c', { ...e, id: 'l2' }, 2);
    expect(d.campaigns[0].ext?.itemLedger?.[0].itemName).toBe('Ring of Mending');
    const removed = removeLedgerEntry(d, 'c', 'l1', 3);
    expect(removed.campaigns[0].ext?.itemLedger?.map((x) => x.id)).toEqual(['l2']);
    const back = restoreLedgerEntry(removed, 'c', d.campaigns[0].ext!.itemLedger![0], 0, 4);
    expect(back.campaigns[0].ext?.itemLedger?.map((x) => x.id)).toEqual(['l1', 'l2']);
  });
  it('awarding a wish marks it found and records it', () => {
    let d = addWish(base(), 'c', { id: 'w', who: 'party', whoName: 'The party', itemName: 'Cloak of Protection', createdAt: 1 }, 1);
    expect(addWish(d, 'c', { id: 'x', who: 'party', whoName: '', itemName: '   ', createdAt: 1 }, 1)).toBe(d);
    d = awardWish(d, 'c', 'w', { ...e, id: 'l9', itemName: 'Cloak of Protection' }, 2);
    expect(d.campaigns[0].ext?.wishList?.[0].got).toBe(true);
    expect(d.campaigns[0].ext?.itemLedger?.[0].itemName).toBe('Cloak of Protection');
  });
  it('survives a save round trip, and junk entries are dropped', () => {
    const d = addLedgerEntry(base(), 'c', e, 2);
    const json = JSON.stringify({
      ...d,
      campaigns: [{ ...d.campaigns[0], ext: { ...d.campaigns[0].ext, itemLedger: [...d.campaigns[0].ext!.itemLedger!, { id: '' }, 7, { id: 'z', itemName: 'X', rarity: 'mythic', tier: 9 }], wishList: 'nope' } }],
    });
    const parsed = parseDmData(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const ledger = parsed.data.campaigns[0].ext?.itemLedger ?? [];
    expect(ledger.map((x) => x.id)).toEqual(['l1', 'z']);
    expect(ledger[1].rarity).toBeUndefined();
    expect(ledger[1].tier).toBe(4);
    expect(parsed.data.campaigns[0].ext?.wishList).toBeUndefined();
  });
  it('an older save without the fields loads unchanged', () => {
    const d = base();
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && parsed.data.campaigns[0].ext).toBeFalsy();
  });
});
