/**
 * The one "Paste a code from your DM" check (UX report P10). A DM hands out six kinds of code and the
 * player should not have to know which box takes which: this reads the prefix, runs the matching
 * decoder and returns either a preview (an item or a handout to add, an award to apply, coins to add or gear to add) or a plain
 * message. Nothing is changed here; the caller adds the item or applies the award after the player
 * confirms. No game rules are computed.
 */
import type { InventoryItem } from '../types/character';
import { decodeItemCode, inventoryItemFromCode, previewItem } from './dm-item-codes';
import { customItemSummary, decodeCustomItemCode, inventoryItemFromCustom } from './dm-custom-codes';
import { decodeHandoutCode, inventoryItemFromHandout, type HandoutPayload } from './dm-handouts';
import { decodeCoinCode, decodeGearCode, type CoinPayload, type GearPayload } from './dm-loot-codes';
import { decodeAward, type ApplyOutcome, type AwardPayload } from './dm-awards';

export type RedeemKind = 'item' | 'citem' | 'hand' | 'award' | 'coin' | 'gear';

/** The six prefixes, as one phrase for messages. */
export const REDEEM_PREFIXES_TEXT = 'ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-';

/** Which kind of DM code the text is, judged by its prefix (case-insensitive); null when it is none of the six. */
export function redeemKind(text: string): RedeemKind | null {
  const t = text.trim().toUpperCase();
  // CITEM- is tested before ITEM- only for clarity; the two prefixes cannot both match.
  if (t.startsWith('CITEM-')) return 'citem';
  if (t.startsWith('ITEM-')) return 'item';
  if (t.startsWith('HAND-')) return 'hand';
  if (t.startsWith('AWARD-')) return 'award';
  if (t.startsWith('COIN-')) return 'coin';
  if (t.startsWith('GEAR-')) return 'gear';
  return null;
}

/** The message for text that is not a DM code, naming every prefix. */
export function wrongCodeMessage(text: string): string {
  const t = text.trim();
  if (t.includes('#view/') || t.startsWith('{')) {
    return `That is a character share link or export, not a DM code. DM codes start with ${REDEEM_PREFIXES_TEXT}.`;
  }
  return `That is not a DM code. DM codes start with ${REDEEM_PREFIXES_TEXT}.`;
}

/** What the player sees for an item or handout code, and the inventory entry it adds. */
export interface ItemRedeemPreview {
  name: string;
  summary: string;
  extra: string[];
  description: string;
  source: string;
  item: InventoryItem;
  /** Set for a HAND- code: the box then offers Add to Notes (the default) as well as Add as item. */
  handout?: HandoutPayload;
}

export type RedeemCheck =
  | { ok: true; kind: 'item'; preview: ItemRedeemPreview }
  | { ok: true; kind: 'award'; award: AwardPayload }
  | { ok: true; kind: 'coin'; coin: CoinPayload }
  | { ok: true; kind: 'gear'; gear: GearPayload }
  | { ok: false; error: string };

/** Decode a pasted code. `newId` makes the id of the inventory entry an item or handout code would add. */
export async function checkRedeemCode(text: string, newId: () => string): Promise<RedeemCheck> {
  if (text.trim() === '') return { ok: false, error: 'Paste a code from your DM.' };
  const kind = redeemKind(text);
  if (kind === null) return { ok: false, error: wrongCodeMessage(text) };

  if (kind === 'award') {
    const d = await decodeAward(text);
    return d.ok ? { ok: true, kind: 'award', award: d.award } : { ok: false, error: d.error };
  }
  if (kind === 'coin') {
    const d = await decodeCoinCode(text);
    return d.ok ? { ok: true, kind: 'coin', coin: d.coin } : { ok: false, error: d.error };
  }
  if (kind === 'gear') {
    const d = await decodeGearCode(text);
    return d.ok ? { ok: true, kind: 'gear', gear: d.gear } : { ok: false, error: d.error };
  }
  if (kind === 'citem') {
    const d = await decodeCustomItemCode(text);
    if (!d.ok) return d;
    const extra: string[] = [];
    if (d.item.charges !== undefined) extra.push(`Charges: ${d.item.charges}${d.item.recharge ? ` (${d.item.recharge})` : ''}`);
    if (d.item.weightLb !== undefined) extra.push(`Weight: ${d.item.weightLb} lb.`);
    if (d.item.valueGp !== undefined) extra.push(`Value: ${d.item.valueGp} GP`);
    return {
      ok: true,
      kind: 'item',
      preview: {
        name: d.item.name,
        summary: customItemSummary(d.item),
        extra,
        description: d.item.description,
        source: 'Custom magic item from your DM',
        item: inventoryItemFromCustom(d.item, newId()),
      },
    };
  }
  if (kind === 'hand') {
    const d = await decodeHandoutCode(text);
    if (!d.ok) return d;
    return {
      ok: true,
      kind: 'item',
      preview: {
        name: d.handout.title,
        summary: 'Handout (no weight)',
        extra: [],
        description: d.handout.text,
        source: 'Handout from your DM',
        item: inventoryItemFromHandout(d.handout, newId()),
        handout: d.handout,
      },
    };
  }
  const d = await decodeItemCode(text);
  if (!d.ok) return { ok: false, error: d.error };
  const pv = previewItem(d.payload);
  return {
    ok: true,
    kind: 'item',
    preview: {
      name: pv.name,
      summary: `${pv.typeDetail ? `${pv.category} (${pv.typeDetail})` : pv.category}, ${pv.rarity}. ${pv.attunement}.`,
      extra: [],
      description: pv.description,
      source: pv.source,
      item: inventoryItemFromCode(d.payload, newId()),
    },
  };
}

/** What the player is told after trying to apply an award, by outcome. */
export const OUTCOME_TEXT: Record<ApplyOutcome, string> = {
  applied: 'Award applied.',
  'already-applied': 'You already applied this award.',
  'no-change': 'Nothing to change: your level is already at or above that level.',
  'multiclass-unsupported': 'This sheet has more than one class. Use the Level Up page to level each class.',
  'milestone-blocked':
    'This sheet levels by milestone. Switch to XP leveling and enter your current XP on the Level Up page first, then apply this code.',
  'xp-baseline-missing':
    'This sheet uses XP leveling but has no XP recorded. Enter your current XP on the Level Up page first, then apply this code.',
  'class-required':
    'This sheet has no supported class (none chosen, or a class this app does not recognise). Choose your class on the Character page first, then apply this code.',
  'hp-unsupported':
    'This sheet has a manual Hit Point maximum or a rolled-HP total, which a level award cannot update. Level up on the Level Up page instead.',
};