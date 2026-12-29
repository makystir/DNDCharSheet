/**
 * DM coin and gear codes (improvement program A3): `COIN-` carries an amount of coin, `GEAR-` carries ordinary
 * (mundane) gear. Same envelope as the item, handout and award codes (share-codec.ts: gzip + base64url,
 * versioned), so the codes in use before this existed are untouched and still redeem.
 *
 * Wire forms (short keys keep a code short):
 *   COIN-: { t:'coin', i:<one-use id>, a:{ pp?, gp?, ep?, sp?, cp? }, l?:<label> }
 *   GEAR-: { t:'gear', i:<one-use id>, g:[ { k:'w'|'a'|'e', c:<catalog id>, q } | { n:<name>, w?:<lb>, q } ], l?:<label> }
 * A gear line is either a catalog item (weapon, armor or equipment id from data/weapons.ts, armor.ts,
 * equipment.ts, looked up in the player's own bundled catalog) or a custom item (a name and a weight).
 *
 * RULES: PHB 2024 "Coins" (Docs/PlayersHandbook.md, Equipment chapter): the five coin types are copper,
 * silver, electrum, gold and platinum. No mechanic is computed here; the amounts and items are whatever the DM
 * chose. The one-use id is stored on the character in the same replay list the AWARD- codes use
 * (dm-awards.ts `appliedAwardIds`), so pasting the same code twice is refused.
 */
import type { Character, InventoryItem } from '../types/character';
import { getWeapon } from '../data/weapons';
import { getArmor } from '../data/armor';
import { getEquipment } from '../data/equipment';
import { applyCurrencyDelta, ZERO_CURRENCY, type CurrencyAmount } from './currency';
import { appliedAwardIds, ID_PATTERN, recordAppliedId } from './dm-awards';
import { cleanLine, decodeTextCode, type CustomCodeErrorCode } from './dm-custom-codes';
import { isGzipSupported } from './gzip';
import { encodeSharePayload } from './share-codec';
export const COIN_PREFIX = 'COIN-';
export const GEAR_PREFIX = 'GEAR-';
export const MAX_COIN_PER_TYPE = 999_999;
export const MAX_LOOT_LABEL = 40;
export const MAX_GEAR_LINES = 20;
export const MAX_GEAR_QUANTITY = 99;
export const MAX_GEAR_NAME = 120;
export const MAX_GEAR_WEIGHT_LB = 9999;
/** Creation cap and paste guard. Twenty custom lines at their limits encode well under this. */
export const MAX_LOOT_CODE_CHARS = 3000;
const MAX_LOOT_JSON = 8000;
const COIN_KEYS = ['pp', 'gp', 'ep', 'sp', 'cp'] as const;
const COIN_NAME: Record<(typeof COIN_KEYS)[number], string> = { pp: 'PP', gp: 'GP', ep: 'EP', sp: 'SP', cp: 'CP' };
export interface CoinPayload {
  id: string;
  label: string;
  coins: CurrencyAmount;
}
export type GearLine =
  | { kind: 'weapon' | 'armor' | 'equipment'; catalogId: string; quantity: number }
  | { kind: 'custom'; name: string; weightLb: number; quantity: number };
export interface GearPayload {
  id: string;
  label: string;
  lines: GearLine[];
}
type Fail = { ok: false; error: string };
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function cleanId(v: unknown): string | null {
  return typeof v === 'string' && ID_PATTERN.test(v) ? v : null;
}
function cleanLabelOf(v: unknown): string | null {
  if (v === undefined) return '';
  if (typeof v !== 'string') return null;
  const label = cleanLine(v, MAX_LOOT_LABEL + 1);
  return label.length > MAX_LOOT_LABEL ? null : label;
}
/** The catalog entry name for a gear line, or undefined when the id is not in this app's catalogs. */
export function gearCatalogName(kind: 'weapon' | 'armor' | 'equipment', id: string): string | undefined {
  if (kind === 'weapon') return getWeapon(id)?.name;
  if (kind === 'armor') return getArmor(id)?.name;
  return getEquipment(id)?.name;
}
/** The text the player reads for one gear line, for the preview and the DM's list. */
export function gearLineText(line: GearLine): string {
  const name = line.kind === 'custom' ? line.name : (gearCatalogName(line.kind, line.catalogId) ?? line.catalogId);
  return line.quantity > 1 ? `${line.quantity} \u00d7 ${name}` : name;
}
// ------------------------------------------------------------------ coin
export function validateCoin(raw: unknown): { ok: true; coin: CoinPayload } | Fail {
  const bad = (error = 'This coin code is not valid.'): Fail => ({ ok: false, error });
  if (!isRecord(raw) || raw.t !== 'coin') return bad();
  const id = cleanId(raw.i);
  if (id === null) return bad('The coin code ID is not valid.');
  const label = cleanLabelOf(raw.l);
  if (label === null) return bad('The coin code label is not valid.');
  if (!isRecord(raw.a)) return bad();
  const coins: CurrencyAmount = { ...ZERO_CURRENCY };
  for (const key of COIN_KEYS) {
    const v = raw.a[key];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_COIN_PER_TYPE) {
      return bad(`Each coin amount must be a whole number from 0 to ${MAX_COIN_PER_TYPE.toLocaleString()}.`);
    }
    coins[key] = v;
  }
  if (COIN_KEYS.every((k) => coins[k] === 0)) return bad('This coin code holds no coins.');
  return { ok: true, coin: { id, label, coins } };
}
function coinWire(p: CoinPayload): Record<string, unknown> {
  const a: Record<string, number> = {};
  for (const k of COIN_KEYS) if (p.coins[k] > 0) a[k] = p.coins[k];
  const wire: Record<string, unknown> = { t: 'coin', i: p.id, a };
  if (p.label !== '') wire.l = p.label;
  return wire;
}
export async function encodeCoinCode(p: CoinPayload): Promise<{ ok: true; code: string } | Fail> {
  try {
    if (!isGzipSupported()) return { ok: false, error: 'This browser cannot create coin codes (compression is unavailable).' };
    const checked = validateCoin(coinWire(p));
    if (!checked.ok) return checked;
    return { ok: true, code: COIN_PREFIX + (await encodeSharePayload(JSON.stringify(coinWire(checked.coin)))) };
  } catch {
    return { ok: false, error: 'Could not create the coin code.' };
  }
}
export async function decodeCoinCode(text: string): Promise<{ ok: true; coin: CoinPayload } | (Fail & { code: CustomCodeErrorCode })> {
  const d = await decodeTextCode(text, COIN_PREFIX, MAX_LOOT_CODE_CHARS, MAX_LOOT_JSON, 'coin code');
  if (!d.ok) return d;
  const checked = validateCoin(d.raw);
  return checked.ok ? checked : { ...checked, code: 'invalid' };
}
/** "10 GP, 5 SP" for a coin amount. */
export function coinText(coins: CurrencyAmount): string {
  return COIN_KEYS.filter((k) => coins[k] > 0)
    .map((k) => `${coins[k].toLocaleString()} ${COIN_NAME[k]}`)
    .join(', ');
}
export type LootApplyOutcome = 'applied' | 'already-applied';
/** Add the coins to the purse and remember the code's id. A second paste of the same code changes nothing. */
export function applyCoinCode(character: Character, coin: CoinPayload): { character: Character; outcome: LootApplyOutcome } {
  if (appliedAwardIds(character).includes(coin.id)) return { character, outcome: 'already-applied' };
  const purse = applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, coin.coins);
  return { character: recordAppliedId({ ...character, coins: purse }, coin.id), outcome: 'applied' };
}
// ------------------------------------------------------------------ gear
const KIND_OF: Record<string, 'weapon' | 'armor' | 'equipment'> = { w: 'weapon', a: 'armor', e: 'equipment' };
const CODE_OF = { weapon: 'w', armor: 'a', equipment: 'e' } as const;
function validateLine(raw: unknown): GearLine | string {
  if (!isRecord(raw)) return 'This gear code is not valid.';
  const q = raw.q;
  if (typeof q !== 'number' || !Number.isInteger(q) || q < 1 || q > MAX_GEAR_QUANTITY) {
    return `Each gear quantity must be a whole number from 1 to ${MAX_GEAR_QUANTITY}.`;
  }
  if (typeof raw.n === 'string') {
    const name = cleanLine(raw.n, MAX_GEAR_NAME);
    if (name === '') return 'A custom gear line needs a name.';
    let weightLb = 0;
    if (raw.w !== undefined) {
      if (typeof raw.w !== 'number' || !Number.isFinite(raw.w) || raw.w < 0 || raw.w > MAX_GEAR_WEIGHT_LB) {
        return `A gear weight must be from 0 to ${MAX_GEAR_WEIGHT_LB} lb.`;
      }
      weightLb = Math.round(raw.w * 100) / 100;
    }
    return { kind: 'custom', name, weightLb, quantity: q };
  }
  const kind = typeof raw.k === 'string' ? KIND_OF[raw.k] : undefined;
  if (kind === undefined || typeof raw.c !== 'string' || raw.c === '' || raw.c.length > 100) return 'This gear code is not valid.';
  if (gearCatalogName(kind, raw.c) === undefined) return 'This gear code holds an item that is not in this version of the app.';
  return { kind, catalogId: raw.c, quantity: q };
}
export function validateGear(raw: unknown): { ok: true; gear: GearPayload } | Fail {
  const bad = (error = 'This gear code is not valid.'): Fail => ({ ok: false, error });
  if (!isRecord(raw) || raw.t !== 'gear') return bad();
  const id = cleanId(raw.i);
  if (id === null) return bad('The gear code ID is not valid.');
  const label = cleanLabelOf(raw.l);
  if (label === null) return bad('The gear code label is not valid.');
  if (!Array.isArray(raw.g) || raw.g.length === 0) return bad('This gear code holds no items.');
  if (raw.g.length > MAX_GEAR_LINES) return bad(`A gear code holds at most ${MAX_GEAR_LINES} items.`);
  const lines: GearLine[] = [];
  for (const r of raw.g as unknown[]) {
    const line = validateLine(r);
    if (typeof line === 'string') return bad(line);
    lines.push(line);
  }
  return { ok: true, gear: { id, label, lines } };
}
function gearWire(p: GearPayload): Record<string, unknown> {
  const g = p.lines.map((l) =>
    l.kind === 'custom'
      ? { n: l.name, ...(l.weightLb > 0 ? { w: l.weightLb } : {}), q: l.quantity }
      : { k: CODE_OF[l.kind], c: l.catalogId, q: l.quantity },
  );
  const wire: Record<string, unknown> = { t: 'gear', i: p.id, g };
  if (p.label !== '') wire.l = p.label;
  return wire;
}
export async function encodeGearCode(p: GearPayload): Promise<{ ok: true; code: string } | Fail> {
  try {
    if (!isGzipSupported()) return { ok: false, error: 'This browser cannot create gear codes (compression is unavailable).' };
    const checked = validateGear(gearWire(p));
    if (!checked.ok) return checked;
    const code = GEAR_PREFIX + (await encodeSharePayload(JSON.stringify(gearWire(checked.gear))));
    if (code.length > MAX_LOOT_CODE_CHARS) {
      return { ok: false, error: `The code would be ${code.length} characters, over the ${MAX_LOOT_CODE_CHARS} limit. Send fewer items.` };
    }
    return { ok: true, code };
  } catch {
    return { ok: false, error: 'Could not create the gear code.' };
  }
}
export async function decodeGearCode(text: string): Promise<{ ok: true; gear: GearPayload } | (Fail & { code: CustomCodeErrorCode })> {
  const d = await decodeTextCode(text, GEAR_PREFIX, MAX_LOOT_CODE_CHARS, MAX_LOOT_JSON, 'gear code');
  if (!d.ok) return d;
  const checked = validateGear(d.raw);
  return checked.ok ? checked : { ...checked, code: 'invalid' };
}
/** Total weight of a custom or catalog line in lb, or null when the catalog gives none (for the preview only). */
export function gearLineWeight(line: GearLine): number | null {
  if (line.kind === 'custom') return line.weightLb * line.quantity;
  const per =
    line.kind === 'weapon' ? getWeapon(line.catalogId)?.weightLb : line.kind === 'armor' ? getArmor(line.catalogId)?.weightLb : getEquipment(line.catalogId)?.weightLb;
  return typeof per === 'number' ? per * line.quantity : null;
}
/**
 * Add the gear to the inventory and remember the code's id. Catalog equipment already carried (the same entry,
 * not dose-tracked) has its quantity raised, as the Search gear picker does; everything else is a new row.
 */
export function applyGearCode(
  character: Character,
  gear: GearPayload,
  newId: () => string,
): { character: Character; outcome: LootApplyOutcome } {
  if (appliedAwardIds(character).includes(gear.id)) return { character, outcome: 'already-applied' };
  let inventory: InventoryItem[] = [...(character.inventory ?? [])];
  for (const line of gear.lines) {
    if (line.kind === 'custom') {
      inventory.push({
        id: newId(),
        kind: 'equipment',
        name: line.name,
        quantity: line.quantity,
        weightLb: line.weightLb,
        notes: 'Source: gear from your DM',
      });
    } else if (line.kind === 'equipment') {
      const at = inventory.findIndex((i) => i.kind === 'equipment' && i.catalogId === line.catalogId && i.maxDoses === undefined);
      if (at >= 0) inventory = inventory.map((i, n) => (n === at ? { ...i, quantity: i.quantity + line.quantity } : i));
      else inventory.push({ id: newId(), kind: 'equipment', catalogId: line.catalogId, quantity: line.quantity });
    } else {
      inventory.push({ id: newId(), kind: line.kind, catalogId: line.catalogId, quantity: line.quantity });
    }
  }
  return { character: recordAppliedId({ ...character, inventory }, gear.id), outcome: 'applied' };
}
