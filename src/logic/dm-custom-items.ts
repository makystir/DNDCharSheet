/** The DM's own magic items (DmData.customItems), shared by every campaign. */
import type { DmCustomItem, DmData } from '../types/dm';
import { MAX_CUSTOM_ITEMS, normalizeCustomItem } from './dm-custom-codes';

export function blankCustomItem(id: string, now: number): DmCustomItem {
  return {
    id,
    name: '',
    category: 'Wondrous Item',
    typeDetail: '',
    rarity: 'uncommon',
    requiresAttunement: false,
    attunementBy: '',
    description: '',
    createdAt: now,
    updatedAt: now,
  };
}

/** Add or replace an item (by id). Returns an error when the item has no name or the list is full. */
export function saveCustomItem(data: DmData, item: DmCustomItem, now: number): { ok: true; data: DmData } | { ok: false; error: string } {
  const checked = normalizeCustomItem(item);
  if (!checked.ok) return checked;
  const list = data.customItems ?? [];
  const existing = list.find((i) => i.id === item.id);
  const next: DmCustomItem = { ...checked.item, id: item.id, createdAt: existing?.createdAt ?? item.createdAt, updatedAt: now };
  if (existing) return { ok: true, data: { ...data, customItems: list.map((i) => (i.id === item.id ? next : i)) } };
  if (list.length >= MAX_CUSTOM_ITEMS) return { ok: false, error: `You can keep up to ${MAX_CUSTOM_ITEMS} custom items. Delete one first.` };
  return { ok: true, data: { ...data, customItems: [...list, next] } };
}

export function deleteCustomItem(data: DmData, id: string): DmData {
  return { ...data, customItems: (data.customItems ?? []).filter((i) => i.id !== id) };
}

/** Put a deleted item back where it was (undo). */
export function restoreCustomItem(data: DmData, item: DmCustomItem, index: number): DmData {
  const list = (data.customItems ?? []).filter((i) => i.id !== item.id);
  list.splice(Math.min(Math.max(0, index), list.length), 0, item);
  return { ...data, customItems: list.slice(0, MAX_CUSTOM_ITEMS) };
}
