import { describe, it, expect } from 'vitest';
import {
  MAX_TABLES,
  MAX_TABLE_ROWS,
  blankTable,
  deleteTable,
  numberRows,
  restoreTable,
  rollLine,
  rollTable,
  saveTable,
  tablesOf,
  validateTable,
  weightBreakdown,
} from '../dm-tables';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';
import type { DmTable } from '../../types/dm';

const fixed = (n: number) => () => n;
const dieTable = (rows: [string, number, number][], sides = 6): DmTable => ({
  id: 't',
  name: 'Wandering',
  mode: 'die',
  sides,
  rows: rows.map(([text, from, to]) => ({ text, from, to })),
});

describe('validateTable', () => {
  it('accepts a die table whose ranges cover 1..sides exactly once', () => {
    expect(validateTable(dieTable([['a', 1, 2], ['b', 3, 3], ['c', 4, 6]]))).toEqual([]);
  });

  it('reports overlaps, gaps and ranges past the die', () => {
    const overlap = validateTable(dieTable([['a', 1, 4], ['b', 4, 6]]));
    expect(overlap.join(' ')).toMatch(/Roll 4 is used by rows 1 and 2/);
    const gap = validateTable(dieTable([['a', 1, 2], ['b', 5, 6]]));
    expect(gap.join(' ')).toMatch(/No rolls 3, 4|No row covers rolls 3, 4/);
    const past = validateTable(dieTable([['a', 1, 9]]));
    expect(past.join(' ')).toMatch(/past the highest roll, 6/);
  });

  it('reports empty text, backwards ranges, missing bounds and a bad die', () => {
    expect(validateTable({ id: 't', name: 'x', mode: 'list', rows: [] })).toContain('Add at least one row.');
    expect(validateTable({ id: 't', name: 'x', mode: 'list', rows: [{ text: ' ' }] })).toContain('Every row needs text.');
    expect(validateTable(dieTable([['a', 5, 2]])).join(' ')).toMatch(/starts at 5, after it ends at 2/);
    const open: DmTable = { id: 't', name: 'x', mode: 'die', sides: 6, rows: [{ text: 'a' }] };
    expect(validateTable(open).join(' ')).toMatch(/needs a first and last roll/);
    expect(validateTable({ ...open, sides: 1 })).toContain('Choose a die with at least 2 sides.');
  });
});

describe('rollTable', () => {
  it('reads the row whose range holds the die result', () => {
    const t = dieTable([['low', 1, 2], ['mid', 3, 4], ['high', 5, 6]]);
    expect(rollTable(t, fixed(0))).toMatchObject({ ok: true, roll: 1, text: 'low' });
    expect(rollTable(t, fixed(0.5))).toMatchObject({ ok: true, roll: 4, text: 'mid' });
    expect(rollTable(t, fixed(0.999))).toMatchObject({ ok: true, roll: 6, text: 'high' });
  });

  it('picks list rows by weight, counting unweighted rows once', () => {
    const t: DmTable = { id: 't', name: 'w', mode: 'list', rows: [{ text: 'rare' }, { text: 'common', weight: 3 }] };
    expect(weightBreakdown(t).total).toBe(4);
    expect(rollTable(t, fixed(0))).toMatchObject({ ok: true, roll: 1, rowIndex: 0, text: 'rare' });
    expect(rollTable(t, fixed(0.25))).toMatchObject({ ok: true, roll: 2, rowIndex: 1, text: 'common' });
    expect(rollTable(t, fixed(0.999))).toMatchObject({ ok: true, roll: 4, rowIndex: 1 });
  });

  it('refuses an invalid table instead of rolling it', () => {
    const r = rollTable(dieTable([['a', 1, 2]]), fixed(0));
    expect(r.ok).toBe(false);
  });

  it('describes a roll for the session note', () => {
    const t = dieTable([['all', 1, 6]]);
    const r = rollTable(t, fixed(0.5));
    if (!r.ok) throw new Error('expected a roll');
    expect(rollLine(t, r)).toBe('Wandering (d6 roll 4): all');
  });
});

describe('numberRows', () => {
  it('gives each row its own roll and sizes the die to fit', () => {
    const t = numberRows({ ...dieTable([['a', 0, 0], ['b', 0, 0], ['c', 0, 0]]), sides: 20 });
    expect(t.sides).toBe(3);
    expect(t.rows.map((r) => [r.from, r.to])).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(validateTable(t)).toEqual([]);
  });
});

describe('saving tables in a campaign', () => {
  const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
  const table = (id: string): DmTable => ({ id, name: `Table ${id}`, mode: 'list', rows: [{ text: 'x' }] });

  it('adds, replaces, deletes and restores in place', () => {
    let d = saveTable(base(), 'c', table('a'), 2);
    d = saveTable(d, 'c', table('b'), 3);
    d = saveTable(d, 'c', { ...table('a'), name: 'Renamed' }, 4);
    expect(tablesOf(d.campaigns[0]).map((t) => t.name)).toEqual(['Renamed', 'Table b']);
    const removed = tablesOf(d.campaigns[0])[0];
    d = deleteTable(d, 'c', 'a', 5);
    expect(tablesOf(d.campaigns[0]).map((t) => t.id)).toEqual(['b']);
    d = restoreTable(d, 'c', removed, 0, 6);
    expect(tablesOf(d.campaigns[0]).map((t) => t.id)).toEqual(['a', 'b']);
    expect(restoreTable(d, 'c', removed, 0, 7)).toBe(d);
  });

  it('drops the empty tables list once the last table is deleted', () => {
    const d = deleteTable(saveTable(base(), 'c', table('a'), 2), 'c', 'a', 3);
    expect(d.campaigns[0].ext).toBeUndefined();
  });

  it('caps the number of tables and rows', () => {
    let d = base();
    for (let i = 0; i < MAX_TABLES + 3; i++) d = saveTable(d, 'c', table(String(i)), 2);
    expect(tablesOf(d.campaigns[0])).toHaveLength(MAX_TABLES);
    const many: DmTable = { ...table('big'), rows: Array.from({ length: MAX_TABLE_ROWS + 10 }, () => ({ text: 'r' })) };
    const e = saveTable(base(), 'c', many, 2);
    expect(tablesOf(e.campaigns[0])[0].rows).toHaveLength(MAX_TABLE_ROWS);
  });

  it('blankTable makes a die table with a d20', () => {
    expect(blankTable('x', 'die').sides).toBe(20);
    expect(blankTable('x').mode).toBe('list');
  });
});

describe('saved data', () => {
  it('loads an older save with no tables unchanged', () => {
    const old = JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Old', now: 1 }));
    const parsed = parseDmData(old);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.campaigns[0].ext).toBeUndefined();
  });

  it('round-trips tables and cleans junk', () => {
    const d = saveTable(createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 }), 'c', dieTable([['a', 1, 6]]), 2);
    const parsed = parseDmData(JSON.stringify(d));
    expect(parsed.ok && tablesOf(parsed.data.campaigns[0])).toEqual([dieTable([['a', 1, 6]])]);

    const junk = JSON.parse(JSON.stringify(d));
    junk.campaigns[0].ext.tables = [
      { id: 'x', name: 5, mode: 'weird', rows: [{ text: 'ok', weight: 9999, from: 'a' }, 7, null] },
      { id: 'x', name: 'dup', mode: 'list', rows: [] },
      { name: 'no id' },
    ];
    const cleaned = parseDmData(JSON.stringify(junk));
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) {
      const t = tablesOf(cleaned.data.campaigns[0]);
      expect(t).toHaveLength(1);
      expect(t[0].mode).toBe('list');
      expect(t[0].name).toBe('Table');
      expect(t[0].rows).toEqual([{ text: 'ok', weight: 100 }]);
    }
  });
});