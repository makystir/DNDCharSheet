/**
 * Text handouts and `HAND-` codes. A handout is the DM's own text (a letter, a rumour, a description) sent to a
 * player as a code in the share-codec envelope (gzip + base64url). The player pastes it in Redeem code on the Inventory page and it
 * is added to their Notes (improvement program A7), or, if they choose, kept as a weightless custom item whose notes hold the text. Text only: images would not fit a code.
 * No rules are involved.
 */
import type { InventoryItem } from '../types/character';
import type { DmData, DmHandout } from '../types/dm';
import { isGzipSupported } from './gzip';
import { encodeSharePayload } from './share-codec';
import { cleanLine, cleanText, decodeTextCode, type CustomCodeErrorCode } from './dm-custom-codes';

export const HAND_PREFIX = 'HAND-';
export const MAX_HANDOUT_TITLE = 80;
export const MAX_HANDOUT_TEXT = 3000;
export const MAX_HANDOUTS = 100;
/** Creation cap and paste guard. A handout at both limits in plain text encodes under this. */
export const MAX_HAND_CODE_CHARS = 5000;
const MAX_HAND_JSON = 12000;

export interface HandoutPayload {
  title: string;
  text: string;
}

export function normalizeHandout(raw: unknown): { ok: true; handout: HandoutPayload } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'This handout is not valid.' };
  const r = raw as Record<string, unknown>;
  const title = cleanLine(typeof r.title === 'string' ? r.title : '', MAX_HANDOUT_TITLE);
  const text = cleanText(typeof r.text === 'string' ? r.text : '', MAX_HANDOUT_TEXT);
  if (title === '') return { ok: false, error: 'Give the handout a title.' };
  return { ok: true, handout: { title, text } };
}

export async function encodeHandoutCode(h: unknown): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  try {
    if (!isGzipSupported()) return { ok: false, error: 'This browser cannot create handout codes (compression is unavailable).' };
    const checked = normalizeHandout(h);
    if (!checked.ok) return checked;
    const code = HAND_PREFIX + (await encodeSharePayload(JSON.stringify({ t: 'hand', n: checked.handout.title, d: checked.handout.text })));
    if (code.length > MAX_HAND_CODE_CHARS) {
      return { ok: false, error: `The code would be ${code.length} characters, over the ${MAX_HAND_CODE_CHARS} limit. Shorten the text.` };
    }
    return { ok: true, code };
  } catch {
    return { ok: false, error: 'Could not create the handout code.' };
  }
}

export async function decodeHandoutCode(
  text: string,
): Promise<{ ok: true; handout: HandoutPayload } | { ok: false; error: string; code: CustomCodeErrorCode }> {
  const d = await decodeTextCode(text, HAND_PREFIX, MAX_HAND_CODE_CHARS, MAX_HAND_JSON, 'handout code');
  if (!d.ok) return d;
  const r = d.raw as Record<string, unknown> | null;
  if (typeof r !== 'object' || r === null || Array.isArray(r) || r.t !== 'hand') {
    return { ok: false, error: 'This handout code is not valid.', code: 'invalid' };
  }
  const checked = normalizeHandout({ title: r.n, text: r.d });
  return checked.ok ? checked : { ok: false, error: 'This handout code is not valid.', code: 'invalid' };
}

/** Plain text for "Copy as text". */
export function handoutText(h: HandoutPayload): string {
  return h.text ? `${h.title}\n\n${h.text}` : h.title;
}

/** The inventory entry for a redeemed handout: weightless custom gear with the text in its notes. */
export function inventoryItemFromHandout(h: HandoutPayload, id: string): InventoryItem {
  return { id, kind: 'equipment', name: h.title, quantity: 1, weightLb: 0, notes: `${h.text}\nSource: handout from your DM`.trim() };
}

// ------------------------------------------------------------------ campaign list

function mapHandouts(data: DmData, campaignId: string, now: number, fn: (list: DmHandout[]) => DmHandout[]): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => (c.id === campaignId ? { ...c, updatedAt: now, ext: { ...c.ext, handouts: fn(c.ext?.handouts ?? []) } } : c)),
  };
}

export function saveHandout(data: DmData, campaignId: string, h: DmHandout, now: number): { ok: true; data: DmData } | { ok: false; error: string } {
  const checked = normalizeHandout(h);
  if (!checked.ok) return checked;
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  const list = campaign?.ext?.handouts ?? [];
  const existing = list.find((x) => x.id === h.id);
  if (!existing && list.length >= MAX_HANDOUTS) return { ok: false, error: `A campaign can keep up to ${MAX_HANDOUTS} handouts. Delete one first.` };
  const next: DmHandout = { id: h.id, ...checked.handout, createdAt: existing?.createdAt ?? h.createdAt, updatedAt: now };
  return { ok: true, data: mapHandouts(data, campaignId, now, (l) => (existing ? l.map((x) => (x.id === h.id ? next : x)) : [...l, next])) };
}

export function deleteHandout(data: DmData, campaignId: string, id: string, now: number): DmData {
  return mapHandouts(data, campaignId, now, (l) => l.filter((x) => x.id !== id));
}

export function restoreHandout(data: DmData, campaignId: string, h: DmHandout, index: number, now: number): DmData {
  return mapHandouts(data, campaignId, now, (l) => {
    const list = l.filter((x) => x.id !== h.id);
    list.splice(Math.min(Math.max(0, index), list.length), 0, h);
    return list.slice(0, MAX_HANDOUTS);
  });
}
