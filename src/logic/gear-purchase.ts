/**
 * Buying catalog gear with coins (player gap analysis O15).
 *
 * PHB 2024 "Coins" (Docs/PlayersHandbook.md, Chapter 6 Equipment, L9247-9272, Coin Values table): CP = 1/100
 * GP, SP = 1/10 GP, EP = 1/2 GP, GP = 1, PP = 10 GP. Catalog prices are stored in GP (`costGp`); the printed
 * price is shown back in the coin it is quoted in. The book quotes whole GP, else SP, else CP; no entry is
 * printed in EP or PP. Like the rest of the purse, a purchase NEVER converts coins: the player chooses which
 * coins pay, and only those coins leave the purse. The listed price is a guide; the DM decides what a shop
 * actually charges, so the amount paid is the player's entry (no minimum is enforced and no change is made).
 */
import type { Character, InventoryItem } from '../types/character';
import type { EquipmentData } from '../data/equipment';
import { applyCurrencyDelta, validateDelta, ZERO_CURRENCY, type CurrencyAmount } from './currency';
import { characterCoins } from './encumbrance';
import { withItemQuantity } from './ammunition';

/** The five PHB coins, highest first, with their short labels (same order as the Loot card). */
export const COIN_LABELS: { key: keyof CurrencyAmount; label: string; short: string }[] = [
  { key: 'pp', label: 'Platinum (PP)', short: 'PP' },
  { key: 'gp', label: 'Gold (GP)', short: 'GP' },
  { key: 'ep', label: 'Electrum (EP)', short: 'EP' },
  { key: 'sp', label: 'Silver (SP)', short: 'SP' },
  { key: 'cp', label: 'Copper (CP)', short: 'CP' },
];

/** A printed price: a whole number of one coin. */
export interface CoinPrice {
  coin: keyof CurrencyAmount;
  amount: number;
}

/**
 * The printed price of an entry whose cost is `costGp`, in the coin the book quotes it in: whole GP as GP,
 * otherwise whole SP (1/10 GP) as SP, otherwise CP (1/100 GP). Returns null when the entry has no price.
 */
export function priceInCoins(costGp: number | undefined): CoinPrice | null {
  if (costGp === undefined || !Number.isFinite(costGp) || costGp <= 0) return null;
  const copper = Math.round(costGp * 100);
  if (copper % 100 === 0) return { coin: 'gp', amount: copper / 100 };
  if (copper % 10 === 0) return { coin: 'sp', amount: copper / 10 };
  return { coin: 'cp', amount: copper };
}

/** True when the catalog entry can be bought: it has a printed, positive price. */
export function isBuyable(item: EquipmentData): boolean {
  return item.unpriced !== true && priceInCoins(item.costGp) !== null;
}

/** The price as a coin amount (zero coins elsewhere), used to pre-fill the payment. */
export function priceAsPayment(costGp: number | undefined): CurrencyAmount {
  const price = priceInCoins(costGp);
  return price ? { ...ZERO_CURRENCY, [price.coin]: price.amount } : { ...ZERO_CURRENCY };
}

/** What a purchase changed, so Undo can put exactly that back. */
export interface PurchaseReceipt {
  payment: CurrencyAmount;
  /** The inventory row that received the item. */
  itemId: string;
  /** How many pieces were added to it. */
  quantity: number;
  /** True when the purchase created the row (Undo removes it); false when it raised an existing stack. */
  createdRow: boolean;
}

export type PurchaseResult =
  | { ok: true; character: Character; receipt: PurchaseReceipt }
  | { ok: false; reason: 'nothing-paid' | 'insufficient'; short?: keyof CurrencyAmount };

/**
 * Pay `payment` (positive coin counts) from the purse and add the item, in one step. Pieces added: one, or a
 * whole bundle for ammunition (PHB "Ammunition" table lists the price per bundle of `packageSize`). An item
 * already carried (same catalog entry, not dose-tracked) has its quantity raised, as the picker's Add does.
 * Nothing changes when the purse cannot cover the payment.
 */
export function purchaseGear(character: Character, item: EquipmentData, payment: CurrencyAmount, newId: string): PurchaseResult {
  const paid = COIN_LABELS.reduce((sum, c) => sum + Math.max(0, payment[c.key]), 0);
  if (paid <= 0) return { ok: false, reason: 'nothing-paid' };
  const coins = characterCoins(character);
  const delta: CurrencyAmount = {
    pp: -Math.max(0, payment.pp),
    gp: -Math.max(0, payment.gp),
    ep: -Math.max(0, payment.ep),
    sp: -Math.max(0, payment.sp),
    cp: -Math.max(0, payment.cp),
  };
  if (!validateDelta(coins, delta)) {
    const short = COIN_LABELS.find((c) => coins[c.key] + delta[c.key] < 0);
    return { ok: false, reason: 'insufficient', short: short?.key };
  }
  const quantity = item.packageSize ?? 1;
  const inventory = character.inventory ?? [];
  const existing = inventory.find((i) => i.kind === 'equipment' && i.catalogId === item.id && i.maxDoses === undefined);
  const next: InventoryItem[] = existing
    ? withItemQuantity(inventory, existing.id, existing.quantity + quantity, 1)
    : [...inventory, { id: newId, kind: 'equipment', catalogId: item.id, quantity }];
  return {
    ok: true,
    character: { ...character, coins: applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, delta), inventory: next },
    receipt: { payment: { ...payment }, itemId: existing ? existing.id : newId, quantity, createdRow: !existing },
  };
}

/**
 * Take a purchase back: return the coins and remove the pieces (the whole row when the purchase created it).
 * Works on the latest character, so edits made since are kept. Does nothing to the inventory if the row is gone.
 */
export function undoPurchase(character: Character, receipt: PurchaseReceipt): Character {
  const coins = applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, receipt.payment);
  const inventory = character.inventory ?? [];
  const row = inventory.find((i) => i.id === receipt.itemId);
  let next = inventory;
  if (row) {
    next = receipt.createdRow || row.quantity <= receipt.quantity
      ? inventory.filter((i) => i.id !== receipt.itemId)
      : withItemQuantity(inventory, row.id, row.quantity - receipt.quantity, 1);
  }
  return { ...character, coins, inventory: next };
}
