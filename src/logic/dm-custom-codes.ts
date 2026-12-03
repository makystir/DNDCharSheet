/**
 * Codes that carry the DM's own text to a player: custom magic items (`CITEM-`). Same envelope as the item and
 * award codes (share-codec.ts: gzip + base64url, versioned), but the payload holds the text itself, because a
 * custom item has no catalog entry for the player's app to look up. `ITEM-` codes are unchanged (dm-item-codes.ts).
 *
 * RULES: the item is whatever the DM typed (DMG 2024 ch.3 "Creating a Magic Item" is guidance for the DM, not a
 * formula). The player's app stores it as a custom inventory item with the text in its notes: no bonus, charge or
 * attunement mechanics are applied. The Attuned tick and the three-item count are on the Inventory page (logic/attunement.ts), which finds the requirement in the notes.
 */
import type { InventoryItem } from '../types/character';
import type { DmCustomItem, DmItemRarity } from '../types/dm';
import { ITEM_RARITY_LABEL } from '../data/dmg-magic-economy';
import { isGzipSupported } from './gzip';
import { decodeSharePayload, encodeSharePayload } from './share-codec';

export const CITEM_PREFIX = 'CITEM-';

export const CUSTOM_ITEM_LIMITS = {
  name: 120,
  category: 40,
  typeDetail: 80,
  attunementBy: 80,
  description: 1500,
  recharge: 80,
  charges: 99,
  weightLb: 9999,
  valueGp: 10_000_000,
} as const;
/** Most custom items the DM can keep (shared by every campaign). */
export const MAX_CUSTOM_ITEMS = 300;
/**
 * Input guard and creation cap. An item that uses every field to its limit in plain text encodes well under this; text
 * that compresses badly (for example many emoji) can go over, and the DM is asked to shorten it.
 */
export const MAX_CITEM_CODE_CHARS = 3000;
const MAX_CITEM_JSON = 6000;

/** The magic item categories (DMG 2024 ch.7 "Magic Item Categories"). */
export const CUSTOM_ITEM_CATEGORIES = ['Armor', 'Potion', 'Ring', 'Rod', 'Scroll', 'Staff', 'Wand', 'Weapon', 'Wondrous Item'] as const;

const RARITIES: readonly DmItemRarity[] = ['common', 'uncommon', 'rare', 'veryRare', 'legendary', 'artifact'];

export type CustomCodeErrorCode =
  | 'empty'
  | 'wrong-kind'
  | 'too-large'
  | 'bad-code'
  | 'bad-version'
  | 'bad-json'
  | 'invalid';

// eslint-disable-next-line no-control-regex
const CONTROL_LINE = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_ALL = /[\u0000-\u001f\u007f]/g;
/** One line of text: no control characters, single spaces. */
export const cleanLine = (s: string, max: number) => s.replace(CONTROL_ALL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Multi-line text: newlines kept (CR dropped), other control characters removed. */
export const cleanText = (s: string, max: number) => s.replace(/\r\n?/g, '\n').replace(CONTROL_LINE, '').trim().slice(0, max);

const wholeIn = (v: unknown, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.trunc(v)) : undefined;
const numIn = (v: unknown, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v * 100) / 100) : undefined;

/** The shareable part of a custom item (no id or timestamps). */
export type CustomItemPayload = Omit<DmCustomItem, 'id' | 'createdAt' | 'updatedAt'>;

/** Clean a typed item into a valid payload, or explain what is missing. */
export function normalizeCustomItem(raw: unknown): { ok: true; item: CustomItemPayload } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'This item is not valid.' };
  const r = raw as Record<string, unknown>;
  const L = CUSTOM_ITEM_LIMITS;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const name = cleanLine(str(r.name), L.name);
  if (name === '') return { ok: false, error: 'Give the item a name.' };
  const rarity = RARITIES.find((x) => x === r.rarity) ?? 'common';
  const category = cleanLine(str(r.category), L.category) || 'Wondrous Item';
  const charges = wholeIn(r.charges, L.charges);
  const recharge = cleanLine(str(r.recharge), L.recharge);
  const weightLb = numIn(r.weightLb, L.weightLb);
  const valueGp = numIn(r.valueGp, L.valueGp);
  return {
    ok: true,
    item: {
      name,
      category,
      typeDetail: cleanLine(str(r.typeDetail), L.typeDetail),
      rarity,
      requiresAttunement: r.requiresAttunement === true,
      attunementBy: r.requiresAttunement === true ? cleanLine(str(r.attunementBy), L.attunementBy) : '',
      description: cleanText(str(r.description), L.description),
      ...(charges !== undefined && charges > 0 ? { charges } : {}),
      ...(charges !== undefined && charges > 0 && recharge !== '' ? { recharge } : {}),
      ...(weightLb !== undefined ? { weightLb } : {}),
      ...(valueGp !== undefined ? { valueGp } : {}),
    },
  };
}

/** Compact wire keys keep the code short. */
function toWire(i: CustomItemPayload): Record<string, unknown> {
  const w: Record<string, unknown> = { t: 'citem', n: i.name, k: i.category, r: i.rarity, d: i.description };
  if (i.typeDetail) w.x = i.typeDetail;
  if (i.requiresAttunement) w.a = i.attunementBy || 1;
  if (i.charges !== undefined) w.c = i.charges;
  if (i.recharge) w.g = i.recharge;
  if (i.weightLb !== undefined) w.w = i.weightLb;
  if (i.valueGp !== undefined) w.v = i.valueGp;
  return w;
}

function fromWire(raw: unknown): { ok: true; item: CustomItemPayload } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'This custom item code is not valid.' };
  const r = raw as Record<string, unknown>;
  if (r.t !== 'citem') return { ok: false, error: 'This custom item code is not valid.' };
  if (r.r !== undefined && !RARITIES.some((x) => x === r.r)) return { ok: false, error: 'This custom item code is for a newer version of the app.' };
  const checked = normalizeCustomItem({
    name: r.n,
    category: r.k,
    typeDetail: r.x,
    rarity: r.r,
    requiresAttunement: r.a !== undefined && r.a !== 0 && r.a !== false,
    attunementBy: typeof r.a === 'string' ? r.a : '',
    description: r.d,
    charges: r.c,
    recharge: r.g,
    weightLb: r.w,
    valueGp: r.v,
  });
  return checked.ok ? checked : { ok: false, error: 'This custom item code is not valid.' };
}

export async function encodeCustomItemCode(item: unknown): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  try {
    if (!isGzipSupported()) return { ok: false, error: 'This browser cannot create item codes (compression is unavailable).' };
    const checked = normalizeCustomItem(item);
    if (!checked.ok) return checked;
    const code = CITEM_PREFIX + (await encodeSharePayload(JSON.stringify(toWire(checked.item))));
    if (code.length > MAX_CITEM_CODE_CHARS) {
      return {
        ok: false,
        error: `The code would be ${code.length} characters, over the ${MAX_CITEM_CODE_CHARS} limit. Shorten the description.`,
      };
    }
    return { ok: true, code };
  } catch {
    return { ok: false, error: 'Could not create the item code.' };
  }
}

/** Which kind of DM code a pasted text is, by its prefix (case is ignored). */
export function codeKind(text: string): 'item' | 'citem' | 'hand' | null {
  const t = text.trim().toUpperCase();
  if (t.startsWith(CITEM_PREFIX)) return 'citem';
  if (t.startsWith('HAND-')) return 'hand';
  if (t.startsWith('ITEM-')) return 'item';
  return null;
}

/** Shared decode steps for the text-carrying codes. */
export async function decodeTextCode(
  text: string,
  prefix: string,
  maxChars: number,
  maxJson: number,
  noun: string,
): Promise<{ ok: true; raw: unknown } | { ok: false; error: string; code: CustomCodeErrorCode }> {
  const fail = (error: string, code: CustomCodeErrorCode) => ({ ok: false as const, error, code });
  try {
    const trimmed = text.trim();
    if (trimmed === '') return fail(`Paste a ${noun}.`, 'empty');
    if (trimmed.slice(0, prefix.length).toUpperCase() !== prefix) return fail(`This is not a ${noun}. It starts with ${prefix}.`, 'wrong-kind');
    if (!isGzipSupported()) return fail(`This browser cannot read ${noun}s (compression is unavailable).`, 'bad-code');
    const compact = trimmed.replace(/\s+/g, '');
    if (compact.length > maxChars) return fail(`This ${noun} is too long.`, 'too-large');
    const decoded = await decodeSharePayload(compact.slice(prefix.length));
    if (!decoded.ok) {
      if (decoded.code === 'bad-version') return fail(`This ${noun} is for a different version of the app.`, 'bad-version');
      if (decoded.code === 'too-large') return fail(`This ${noun} is too long.`, 'too-large');
      return fail(`This ${noun} is damaged. Ask the DM to send it again.`, 'bad-code');
    }
    if (decoded.json.length > maxJson) return fail(`This ${noun} is too long.`, 'too-large');
    try {
      return { ok: true, raw: JSON.parse(decoded.json) as unknown };
    } catch {
      return fail(`This ${noun} is not valid.`, 'bad-json');
    }
  } catch {
    return fail(`This ${noun} is not valid.`, 'bad-code');
  }
}

export async function decodeCustomItemCode(
  text: string,
): Promise<{ ok: true; item: CustomItemPayload } | { ok: false; error: string; code: CustomCodeErrorCode }> {
  const d = await decodeTextCode(text, CITEM_PREFIX, MAX_CITEM_CODE_CHARS, MAX_CITEM_JSON, 'custom item code');
  if (!d.ok) return d;
  const checked = fromWire(d.raw);
  return checked.ok ? checked : { ok: false, error: checked.error, code: 'invalid' };
}

/** The category line shown to the player, e.g. "Weapon (Longsword), Rare. Requires attunement by a Paladin." */
export function customItemSummary(i: CustomItemPayload): string {
  const kind = i.typeDetail ? `${i.category} (${i.typeDetail})` : i.category;
  const att = i.requiresAttunement ? (i.attunementBy ? `Requires attunement by ${i.attunementBy}` : 'Requires attunement') : 'No attunement';
  return `${kind}, ${ITEM_RARITY_LABEL[i.rarity]}. ${att}.`;
}

/** The notes the player's inventory entry gets: everything the DM wrote, as text. */
export function customItemNotes(i: CustomItemPayload): string {
  const lines = [customItemSummary(i)];
  if (i.charges !== undefined) lines.push(`Charges: ${i.charges}${i.recharge ? ` (${i.recharge})` : ''}`);
  if (i.valueGp !== undefined) lines.push(`Value: ${i.valueGp} GP`);
  if (i.description) lines.push(i.description);
  lines.push('Source: custom magic item from your DM');
  return lines.join('\n');
}

/**
 * The inventory entry: armor and weapons become custom armor and weapons (as an `ITEM-` code does), anything else
 * custom gear. Only name, weight and notes are set; the player can edit them like any custom item.
 */
export function inventoryItemFromCustom(i: CustomItemPayload, id: string): InventoryItem {
  const kind: InventoryItem['kind'] = i.category === 'Armor' ? 'armor' : i.category === 'Weapon' ? 'weapon' : 'equipment';
  return { id, kind, name: i.name, quantity: 1, notes: customItemNotes(i), ...(i.weightLb !== undefined ? { weightLb: i.weightLb } : {}) };
}

/** True when the inventory already holds an item with this name and notes (a code pasted twice). */
export function hasSameItem(inventory: readonly InventoryItem[] | undefined, item: InventoryItem): boolean {
  return (inventory ?? []).some((x) => x.name === item.name && x.notes === item.notes);
}
