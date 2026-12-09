// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  DM_SNAPSHOTS_KEY,
  MAX_SNAPSHOTS,
  STORAGE_BUDGET_BYTES,
  estimateDmStorage,
  estimateFromEntries,
  formatBytes,
  listSnapshots,
  readSnapshot,
  rotateSnapshots,
  takeSnapshot,
} from '../dm-snapshots';
import { createCampaign, emptyDmData } from '../../logic/dm-campaign';
import { DM_DATA_KEY } from '../dm-store';

beforeEach(() => localStorage.clear());

describe('storage meter', () => {
  it('adds up only dnd-dm keys at 2 bytes per character, largest first', () => {
    const e = estimateFromEntries([
      ['dnd-dm-data', 'x'.repeat(89)],
      ['dnd-dm-snapshots', 'y'.repeat(34)],
      ['dnd-character-1', 'z'.repeat(1000)],
    ]);
    expect(e.keys).toEqual([
      { key: 'dnd-dm-data', bytes: 200 },
      { key: 'dnd-dm-snapshots', bytes: 100 },
    ]);
    expect(e.totalBytes).toBe(300);
    expect(e.totalBytes).toBe(e.keys.reduce((s, k) => s + k.bytes, 0));
    expect(e.warn).toBe(false);
  });
  it('turns amber at 80% of the budget', () => {
    const chars = Math.ceil((STORAGE_BUDGET_BYTES * 0.8) / 2);
    expect(estimateFromEntries([['dnd-dm-data', 'x'.repeat(chars)]]).warn).toBe(true);
    expect(estimateFromEntries([['dnd-dm-data', 'x'.repeat(chars - 100)]]).warn).toBe(false);
  });
  it('reads the real localStorage', () => {
    localStorage.setItem('dnd-dm-data', 'abc');
    localStorage.setItem('other', 'abcdef');
    const e = estimateDmStorage();
    expect(e.keys.map((k) => k.key)).toEqual(['dnd-dm-data']);
    expect(e.totalBytes).toBe((11 + 3) * 2);
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
  });
});

describe('snapshots', () => {
  const data = createCampaign(emptyDmData(), { id: 'c', name: 'Snap', now: 1 });

  it('rotates to the newest three', () => {
    let list: ReturnType<typeof listSnapshots> = [];
    for (let i = 0; i < 5; i++) list = rotateSnapshots(list, { at: i, label: `s${i}`, gz: 'g' });
    expect(list.map((s) => s.label)).toEqual(['s2', 's3', 's4']);
    expect(MAX_SNAPSHOTS).toBe(3);
  });
  it('keeps nothing for empty data', async () => {
    expect(await takeSnapshot(emptyDmData(), 'Empty', 1)).toBe(false);
    expect(localStorage.getItem(DM_SNAPSHOTS_KEY)).toBeNull();
  });
  it('stores a compressed copy that reads back to the same data', async () => {
    expect(await takeSnapshot(data, 'Before import', 100)).toBe(true);
    const list = listSnapshots();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ at: 100, label: 'Before import' });
    const back = await readSnapshot(0);
    expect(back?.campaigns[0].name).toBe('Snap');
    expect(await readSnapshot(5)).toBeUndefined();
  });
  it('keeps only three after several snapshots', async () => {
    for (let i = 0; i < 4; i++) await takeSnapshot(data, `s${i}`, i);
    expect(listSnapshots().map((s) => s.label)).toEqual(['s1', 's2', 's3']);
  });
  it('treats a damaged snapshot key as empty and never touches the main data key', async () => {
    localStorage.setItem(DM_SNAPSHOTS_KEY, '{not json');
    expect(listSnapshots()).toEqual([]);
    localStorage.setItem(DM_SNAPSHOTS_KEY, JSON.stringify([{ at: 'x' }, { at: 1, label: 'ok', gz: 'abc' }]));
    expect(listSnapshots()).toEqual([{ at: 1, label: 'ok', gz: 'abc' }]);
    expect(await readSnapshot(0)).toBeUndefined();
    expect(localStorage.getItem(DM_DATA_KEY)).toBeNull();
  });
});
