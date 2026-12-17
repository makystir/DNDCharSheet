/**
 * The Dungeon Master's own random tables (DMG 2024 ch.3 "Random Encounters": "Random encounters are randomly
 * determined encounters ... often presented in a table", and DMs are expected to write their own). The app ships no
 * table content: the book prints no example table to copy, and the numbers in a table are the DM's own.
 *
 * Two kinds: a `list` table picks a row by weight (every row counts once unless the DM gives it a weight), and a
 * `die` table rolls one die and picks the row whose typed range holds the result, like the printed d100 tables.
 */
import type { DmCampaign, DmData, DmNote, DmTable, DmTableRow } from '../types/dm';
import type { Breakdown } from './breakdown';
import type { RNG } from './random';

export const MAX_TABLES = 40;
export const MAX_TABLE_ROWS = 60;
export const MAX_TABLE_NAME = 60;
export const MAX_TABLE_ROW_TEXT = 200;
export const MAX_TABLE_WEIGHT = 100;
export const MAX_TABLE_SIDES = 1000;

/** The tables of a campaign (none when it has never made one). */
export function tablesOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmTable[] {
  return campaign?.ext?.tables ?? [];
}

export function blankTable(id: string, mode: 'list' | 'die' = 'list'): DmTable {
  return {
    id,
    name: 'New table',
    mode,
    ...(mode === 'die' ? { sides: 20 } : {}),
    rows: [{ text: '' }, { text: '' }],
  };
}

/** A row's weight: 1 unless the DM typed one. */
export function rowWeight(row: DmTableRow): number {
  return row.weight !== undefined && row.weight >= 1 ? row.weight : 1;
}

/** Total weight of a list table, with each row listed so the number can be explained. */
export function weightBreakdown(t: DmTable): Breakdown {
  const components = t.rows.map((r, i) => ({ label: r.text.trim() || `Row ${i + 1}`, value: rowWeight(r) }));
  return { total: components.reduce((s, c) => s + c.value, 0), components };
}

/** Die tables: give the rows the rolls 1, 2, 3, ... one each, and size the die to fit. */
export function numberRows(t: DmTable): DmTable {
  const sides = Math.min(MAX_TABLE_SIDES, Math.max(2, t.rows.length));
  return {
    ...t,
    sides,
    rows: t.rows.slice(0, sides).map((r, i) => ({ text: r.text, from: i + 1, to: i + 1 })),
  };
}

/**
 * What is wrong with a table, as sentences for the DM; an empty list means it can be rolled. A die table must give
 * every roll from 1 to its highest result to exactly one row.
 */
export function validateTable(t: DmTable): string[] {
  const problems: string[] = [];
  if (t.rows.length === 0) problems.push('Add at least one row.');
  if (t.rows.some((r) => r.text.trim() === '')) problems.push('Every row needs text.');
  if (t.mode === 'die') {
    const sides = t.sides ?? 0;
    if (!Number.isInteger(sides) || sides < 2) {
      problems.push('Choose a die with at least 2 sides.');
      return problems;
    }
    const owner = new Array<number>(sides + 1).fill(0);
    t.rows.forEach((r, i) => {
      if (r.from === undefined || r.to === undefined) {
        problems.push(`Row ${i + 1} needs a first and last roll.`);
        return;
      }
      if (r.from > r.to) {
        problems.push(`Row ${i + 1} starts at ${r.from}, after it ends at ${r.to}.`);
        return;
      }
      for (let n = r.from; n <= Math.min(r.to, sides); n++) {
        if (owner[n] !== 0) problems.push(`Roll ${n} is used by rows ${owner[n]} and ${i + 1}.`);
        owner[n] = i + 1;
      }
      if (r.to > sides) problems.push(`Row ${i + 1} goes past the highest roll, ${sides}.`);
    });
    const missing: number[] = [];
    for (let n = 1; n <= sides; n++) if (owner[n] === 0) missing.push(n);
    if (missing.length > 0) {
      const shown = missing.slice(0, 5).join(', ');
      problems.push(`No row covers ${missing.length === 1 ? 'roll' : 'rolls'} ${shown}${missing.length > 5 ? ', ...' : ''}.`);
    }
  }
  return problems;
}

export type TableRollResult =
  | { ok: true; roll: number; rowIndex: number; text: string }
  | { ok: false; errors: string[] };

/**
 * Roll a table. A list table's `roll` is the position counted along the weights (1 to the total weight); a die
 * table's is the die result. Refuses a table that `validateTable` objects to.
 */
export function rollTable(t: DmTable, rng: RNG): TableRollResult {
  const errors = validateTable(t);
  if (errors.length > 0) return { ok: false, errors };
  if (t.mode === 'die') {
    const roll = Math.floor(rng() * (t.sides ?? 2)) + 1;
    const rowIndex = t.rows.findIndex((r) => r.from !== undefined && r.to !== undefined && roll >= r.from && roll <= r.to);
    return { ok: true, roll, rowIndex, text: t.rows[rowIndex].text };
  }
  const total = weightBreakdown(t).total;
  const roll = Math.floor(rng() * total) + 1;
  let left = roll;
  for (let i = 0; i < t.rows.length; i++) {
    left -= rowWeight(t.rows[i]);
    if (left <= 0) return { ok: true, roll, rowIndex: i, text: t.rows[i].text };
  }
  // Unreachable while rng() < 1; fall back to the last row so a misbehaving rng cannot crash.
  const last = t.rows.length - 1;
  return { ok: true, roll, rowIndex: last, text: t.rows[last].text };
}

/**
 * The tables listed on a place (rumours heard at an inn): the ones its `tableIds` name, in that order, then the ones whose
 * own `placeId` names the place, in table order. Each table once; a table that no longer exists is left out.
 */
export function tablesOfPlace(tables: readonly DmTable[], place: Pick<DmNote, 'id' | 'kind' | 'tableIds'>): DmTable[] {
  if (place.kind !== 'location') return [];
  const out: DmTable[] = [];
  for (const id of place.tableIds ?? []) {
    const t = tables.find((x) => x.id === id);
    if (t && !out.includes(t)) out.push(t);
  }
  for (const t of tables) if (t.placeId === place.id && !out.includes(t)) out.push(t);
  return out;
}

/** The line added to a session note for a roll. */
export function rollLine(t: DmTable, r: Extract<TableRollResult, { ok: true }>): string {
  return `${t.name} (${t.mode === 'die' ? `d${t.sides} roll ${r.roll}` : `row ${r.rowIndex + 1}`}): ${r.text}`;
}

function mapCampaign(data: DmData, campaignId: string, now: number, fn: (tables: DmTable[]) => DmTable[]): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const tables = fn(c.ext?.tables ?? []);
      const { tables: _old, ...rest } = c.ext ?? {};
      void _old;
      const ext = tables.length > 0 ? { ...rest, tables } : rest;
      const { ext: _e, ...campaignRest } = c;
      void _e;
      return { ...campaignRest, ...(Object.keys(ext).length > 0 ? { ext } : {}), updatedAt: now };
    }),
  };
}

/** Add a table or replace the one with the same id. A new table past the cap is ignored. */
export function saveTable(data: DmData, campaignId: string, table: DmTable, now: number): DmData {
  const cleaned: DmTable = {
    ...table,
    name: table.name.slice(0, MAX_TABLE_NAME),
    rows: table.rows.slice(0, MAX_TABLE_ROWS).map((r) => ({ ...r, text: r.text.slice(0, MAX_TABLE_ROW_TEXT) })),
  };
  return mapCampaign(data, campaignId, now, (tables) =>
    tables.some((t) => t.id === cleaned.id)
      ? tables.map((t) => (t.id === cleaned.id ? cleaned : t))
      : tables.length >= MAX_TABLES
        ? tables
        : [...tables, cleaned],
  );
}

export function deleteTable(data: DmData, campaignId: string, tableId: string, now: number): DmData {
  return mapCampaign(data, campaignId, now, (tables) => tables.filter((t) => t.id !== tableId));
}

/** Put a deleted table back at its old position (the Undo for Delete). Does nothing when its id exists. */
export function restoreTable(data: DmData, campaignId: string, table: DmTable, index: number, now: number): DmData {
  const existing = data.campaigns.find((c) => c.id === campaignId)?.ext?.tables ?? [];
  if (existing.some((t) => t.id === table.id) || existing.length >= MAX_TABLES) return data;
  return mapCampaign(data, campaignId, now, (tables) => {
    const next = [...tables];
    next.splice(Math.min(Math.max(0, index), next.length), 0, table);
    return next;
  });
}