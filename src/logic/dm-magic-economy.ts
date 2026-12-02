/**
 * Magic item economy helpers: values by rarity, crafting time and cost, the Magic Item Tracker and wish lists.
 * Numbers come from src/data/dmg-magic-economy.ts (DMG 2024 p.217-220). Nothing here sets a price the book does
 * not: Artifacts are priceless, Spell Scrolls are priced by the Player's Handbook and are not computed.
 */
import type { Breakdown } from './breakdown';
import type { DmCampaign, DmData, DmItemLedgerEntry, DmItemRarity, DmWishListEntry } from '../types/dm';
import {
  AWARDED_BY_LEVEL,
  AWARD_RARITIES,
  CRAFTING,
  ITEM_RARITY_LABEL,
  RARITY_VALUE_GP,
  type AwardRarity,
} from '../data/dmg-magic-economy';
import { MAGIC_ITEMS } from '../data/magic-items';
import { DMG_MAGIC_ITEMS } from '../data/dmg-magic-items';
import { memberStats } from './dm-campaign';

export const MAX_LEDGER = 500;
export const MAX_WISH_LIST = 300;
export const MAX_ITEM_NAME = 120;
export const MAX_WORKERS = 10;

/**
 * Value of an item of a rarity (DMG 2024 p.217). Halved for a consumable other than a Spell Scroll, rounded down
 * (PHB 2024 "Round Down"). Null for an Artifact (priceless).
 */
export function rarityValue(rarity: DmItemRarity, consumable: boolean): Breakdown | null {
  const base = RARITY_VALUE_GP[rarity];
  if (base === null) return null;
  const label = `${ITEM_RARITY_LABEL[rarity]} value`;
  if (!consumable) return { total: base, components: [{ label, value: base }] };
  const half = Math.floor(base / 2);
  return {
    total: half,
    components: [
      { label, value: base },
      { label: 'Consumable: halved', value: half - base },
    ],
    note: 'Spell Scrolls are not halved: their value is double the scribing cost in the Player\'s Handbook.',
  };
}

export interface CraftingEstimate {
  days: Breakdown;
  cost: Breakdown;
}

/**
 * Crafting time and cost (DMG 2024 p.220). Consumables (other than Spell Scrolls) halve both; assistants divide the
 * time by the number of characters working on it. Fractions are rounded down (PHB 2024 "Round Down").
 */
export function craftingEstimate(rarity: AwardRarity, consumable: boolean, workers: number): CraftingEstimate {
  const row = CRAFTING[rarity];
  const w = Math.min(MAX_WORKERS, Math.max(1, Math.trunc(workers) || 1));
  const label = ITEM_RARITY_LABEL[rarity];
  const daysComp = [{ label: `${label} time`, value: row.days }];
  const costComp = [{ label: `${label} cost`, value: row.costGp }];
  let days = row.days;
  let cost = row.costGp;
  if (consumable) {
    const d = Math.floor(days / 2);
    const c = Math.floor(cost / 2);
    daysComp.push({ label: 'Consumable: halved', value: d - days });
    costComp.push({ label: 'Consumable: halved', value: c - cost });
    days = d;
    cost = c;
  }
  const split = Math.floor(days / w);
  daysComp.push({ label: `Divided among ${w} ${w === 1 ? 'character' : 'characters'}`, value: split - days });
  return {
    days: { total: split, components: daysComp, note: 'Each day of crafting is 8 hours of work.' },
    cost: { total: cost, components: costComp, note: 'Add the full cost of any item the magic item incorporates, such as a weapon or armor.' },
  };
}

/** DMG 2024 p.218: an adventure can hold 25 percent more items than the table (round up). */
export function overstockCount(n: number): number {
  return Math.ceil(n * 1.25);
}

/** Tier of play for a character level (DMG 2024 p.218 table rows). */
export function tierForLevel(level: number): 1 | 2 | 3 | 4 {
  const l = Math.min(20, Math.max(1, Math.trunc(level) || 1));
  return (AWARDED_BY_LEVEL.find((r) => l >= r.minLevel && l <= r.maxLevel)?.tier ?? 1) as 1 | 2 | 3 | 4;
}

export type TrackerCell = { given: number; target: number };
export type TrackerGrid = Record<1 | 2 | 3 | 4, Record<AwardRarity, TrackerCell>>;

/**
 * Place every ledger item on the Magic Item Tracker (DMG 2024 p.218): an item checks a circle of its rarity at its
 * tier; when that tier is full it checks one from a lower tier, and when all lower tiers are full, one from a higher
 * tier. The book does not say which lower or higher tier first; the nearest one is used. Past every circle, the item
 * still counts at its own tier (shown as over the target). Artifacts and items of unknown rarity are not on the
 * tracker (the book omits Artifacts).
 */
export function trackerGrid(ledger: readonly DmItemLedgerEntry[]): TrackerGrid {
  const grid = {} as TrackerGrid;
  for (const row of AWARDED_BY_LEVEL) {
    grid[row.tier] = {} as Record<AwardRarity, TrackerCell>;
    for (const r of AWARD_RARITIES) grid[row.tier][r] = { given: 0, target: row.counts[r] };
  }
  for (const e of ledger) {
    if (!e.rarity || e.rarity === 'artifact') continue;
    const r = e.rarity;
    const order: (1 | 2 | 3 | 4)[] = [e.tier];
    for (let t = e.tier - 1; t >= 1; t--) order.push(t as 1 | 2 | 3 | 4);
    for (let t = e.tier + 1; t <= 4; t++) order.push(t as 1 | 2 | 3 | 4);
    const slot = order.find((t) => grid[t][r].given < grid[t][r].target) ?? e.tier;
    grid[slot][r].given++;
  }
  return grid;
}

/** Items given in a tier against the printed count, as a breakdown by rarity. */
export function tierGivenBreakdown(grid: TrackerGrid, tier: 1 | 2 | 3 | 4): Breakdown {
  const components = AWARD_RARITIES.map((r) => ({ label: ITEM_RARITY_LABEL[r], value: grid[tier][r].given }));
  return { total: components.reduce((a, c) => a + c.value, 0), components };
}

// ------------------------------------------------------------------ catalog browser

export interface BrowserItem {
  /** 's:<id>' (SRD 5.2.1) or 'd:<id>' (DMG 2024). */
  key: string;
  name: string;
  category: string;
  typeDetail: string | null;
  rarityText: string;
  rarities: DmItemRarity[];
  attunement: string;
  description: string;
  source: string;
}

/** Each rarity named in a printed rarity text ("Uncommon (+1), Rare (+2), or Very Rare (+3)"). Empty for "Rarity Varies". */
export function raritiesIn(text: string): DmItemRarity[] {
  const found = new Set<DmItemRarity>();
  let t = text.toLowerCase();
  if (t.includes('very rare')) found.add('veryRare');
  t = t.replace(/very rare/g, ' ');
  if (/\buncommon\b/.test(t)) found.add('uncommon');
  if (/\bcommon\b/.test(t)) found.add('common');
  if (/\brare\b/.test(t)) found.add('rare');
  if (/\blegendary\b/.test(t)) found.add('legendary');
  if (/\bartifact\b/.test(t)) found.add('artifact');
  return (['common', 'uncommon', 'rare', 'veryRare', 'legendary', 'artifact'] as const).filter((r) => found.has(r));
}

function attune(req: boolean, cond: string | null): string {
  if (!req) return 'No attunement';
  return cond ? `Requires attunement by ${cond}` : 'Requires attunement';
}

let cachedItems: BrowserItem[] | null = null;
/** The SRD and DMG catalogs as one list, sorted by name. The SRD entry wins when both have an item of the same name. */
export function browserItems(): BrowserItem[] {
  if (cachedItems) return cachedItems;
  const srdNames = new Set(MAGIC_ITEMS.map((i) => i.name.toLowerCase()));
  const srd: BrowserItem[] = MAGIC_ITEMS.map((i) => ({
    key: `s:${i.id}`,
    name: i.name,
    category: i.category,
    typeDetail: i.typeDetail,
    rarityText: i.rarity,
    rarities: raritiesIn(i.rarity),
    attunement: attune(i.requiresAttunement, i.attunementCondition),
    description: i.description,
    source: 'SRD 5.2.1, Magic Items A-Z (CC-BY-4.0)',
  }));
  const dmg: BrowserItem[] = DMG_MAGIC_ITEMS.filter((i) => !srdNames.has(i.name.toLowerCase())).map((i) => ({
    key: `d:${i.id}`,
    name: i.name,
    category: i.category,
    typeDetail: i.typeDetail,
    rarityText: i.rarity,
    rarities: raritiesIn(i.rarity),
    attunement: attune(i.requiresAttunement, i.attunementCondition),
    description: i.description,
    source: `DMG 2024 p.${i.page} (paraphrased)`,
  }));
  cachedItems = [...srd, ...dmg].sort((a, b) => a.name.localeCompare(b.name));
  return cachedItems;
}

export interface BrowserFilter {
  query: string;
  rarity: DmItemRarity | '';
  category: string;
}

export function filterBrowserItems(items: readonly BrowserItem[], f: BrowserFilter): BrowserItem[] {
  const q = f.query.trim().toLowerCase();
  return items.filter(
    (i) =>
      (f.rarity === '' || i.rarities.includes(f.rarity)) &&
      (f.category === '' || i.category === f.category) &&
      (q === '' || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)),
  );
}

export function browserItemText(i: BrowserItem): string {
  const kind = i.typeDetail ? `${i.category} (${i.typeDetail})` : i.category;
  return `${i.name}\n${kind}, ${i.rarityText}. ${i.attunement}.\n${i.description}\nSource: ${i.source}`;
}

/** A single rarity for a printed rarity text, when it names exactly one. */
export function singleRarity(text: string | null | undefined): DmItemRarity | undefined {
  if (!text) return undefined;
  const r = raritiesIn(text);
  return r.length === 1 ? r[0] : undefined;
}

// ------------------------------------------------------------------ ledger and wish list

function updateExt(data: DmData, campaignId: string, now: number, fn: (c: DmCampaign) => DmCampaign['ext']): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => (c.id === campaignId ? { ...c, updatedAt: now, ext: fn(c) } : c)),
  };
}

const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_NAME);

export function addLedgerEntry(data: DmData, campaignId: string, entry: DmItemLedgerEntry, now: number): DmData {
  const e = { ...entry, itemName: cleanName(entry.itemName) || 'Magic item' };
  return updateExt(data, campaignId, now, (c) => ({ ...c.ext, itemLedger: [...(c.ext?.itemLedger ?? []), e].slice(-MAX_LEDGER) }));
}

export function removeLedgerEntry(data: DmData, campaignId: string, id: string, now: number): DmData {
  return updateExt(data, campaignId, now, (c) => ({ ...c.ext, itemLedger: (c.ext?.itemLedger ?? []).filter((e) => e.id !== id) }));
}

/** Put a removed entry back where it was (undo). */
export function restoreLedgerEntry(data: DmData, campaignId: string, entry: DmItemLedgerEntry, index: number, now: number): DmData {
  return updateExt(data, campaignId, now, (c) => {
    const list = (c.ext?.itemLedger ?? []).filter((e) => e.id !== entry.id);
    list.splice(Math.min(Math.max(0, index), list.length), 0, entry);
    return { ...c.ext, itemLedger: list.slice(-MAX_LEDGER) };
  });
}

export function addWish(data: DmData, campaignId: string, wish: DmWishListEntry, now: number): DmData {
  const w = { ...wish, itemName: cleanName(wish.itemName) };
  if (w.itemName === '') return data;
  return updateExt(data, campaignId, now, (c) => {
    const list = c.ext?.wishList ?? [];
    if (list.length >= MAX_WISH_LIST) return c.ext;
    return { ...c.ext, wishList: [...list, w] };
  });
}

export function removeWish(data: DmData, campaignId: string, id: string, now: number): DmData {
  return updateExt(data, campaignId, now, (c) => ({ ...c.ext, wishList: (c.ext?.wishList ?? []).filter((w) => w.id !== id) }));
}

/** Mark a wish as found and record it on the ledger in one change. */
export function awardWish(data: DmData, campaignId: string, id: string, entry: DmItemLedgerEntry, now: number): DmData {
  const marked = updateExt(data, campaignId, now, (c) => ({
    ...c.ext,
    wishList: (c.ext?.wishList ?? []).map((w) => (w.id === id ? { ...w, got: true } : w)),
  }));
  return addLedgerEntry(marked, campaignId, entry, now);
}

// ------------------------------------------------------------------ recipients

type Tier = 1 | 2 | 3 | 4;

/** The party's tier of play from the average level of the members with a known level (tier 1 when none). */
export function partyTier(campaign: DmCampaign): Tier {
  const levels = campaign.party.flatMap((m) => {
    const s = memberStats(m);
    return s ? [s.level] : [];
  });
  if (levels.length === 0) return 1;
  return tierForLevel(Math.floor(levels.reduce((a, b) => a + b, 0) / levels.length));
}

/** Recipient choices: the party, then each member. */
export function recipients(campaign: DmCampaign): { id: string; name: string }[] {
  return [{ id: 'party', name: 'The party' }, ...campaign.party.map((m) => ({ id: m.id, name: m.name }))];
}

/** A ledger line for an item just handed out. */
export function ledgerEntryFor(
  campaign: DmCampaign,
  input: { itemName: string; rarity?: DmItemRarity; to: string; via: DmItemLedgerEntry['via']; tier?: Tier },
  id: string,
  now: number,
): DmItemLedgerEntry {
  const who = recipients(campaign).find((r) => r.id === input.to) ?? { id: 'party', name: 'The party' };
  const day = campaign.ext?.clock?.day;
  return {
    id,
    itemName: input.itemName,
    ...(input.rarity ? { rarity: input.rarity } : {}),
    to: who.id,
    toName: who.name,
    tier: input.tier ?? partyTier(campaign),
    via: input.via,
    at: now,
    ...(typeof day === 'number' ? { day } : {}),
  };
}


