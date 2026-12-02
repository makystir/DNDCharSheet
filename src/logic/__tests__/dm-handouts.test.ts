import { describe, it, expect } from 'vitest';
import {
  HAND_PREFIX,
  MAX_HAND_CODE_CHARS,
  MAX_HANDOUT_TEXT,
  MAX_HANDOUT_TITLE,
  decodeHandoutCode,
  deleteHandout,
  encodeHandoutCode,
  handoutText,
  inventoryItemFromHandout,
  restoreHandout,
  saveHandout,
} from '../dm-handouts';
import { encodeSharePayload } from '../share-codec';
import { decodeItemCode } from '../dm-item-codes';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { parseDmData } from '../dm-sanitize';
import { tableOrder } from '../dm-order-display';
import type { DmCombatant, DmEncounter } from '../../types/dm';

function noisy(n: number, seed: number): string {
  let x = seed;
  let s = '';
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += String.fromCharCode(33 + (x % 94));
  }
  return s;
}

describe('HAND- codes', () => {
  it('round-trips, keeping line breaks', async () => {
    const enc = await encodeHandoutCode({ title: 'A letter', text: 'Dear friend,\nMeet me at dusk.' });
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.startsWith(HAND_PREFIX)).toBe(true);
    expect(await decodeHandoutCode(enc.code)).toEqual({ ok: true, handout: { title: 'A letter', text: 'Dear friend,\nMeet me at dusk.' } });
  });
  it('fits a handout at both limits in poorly compressible plain text', async () => {
    const enc = await encodeHandoutCode({ title: noisy(MAX_HANDOUT_TITLE, 1), text: noisy(MAX_HANDOUT_TEXT, 2) });
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.length).toBeLessThanOrEqual(MAX_HAND_CODE_CHARS);
    expect((await decodeHandoutCode(enc.code)).ok).toBe(true);
  });
  it('needs a title, and a paste over the cap is refused before decoding (exactly at the cap is not)', async () => {
    expect((await encodeHandoutCode({ title: ' ', text: 'x' })).ok).toBe(false);
    const over = await decodeHandoutCode(HAND_PREFIX + 'A'.repeat(MAX_HAND_CODE_CHARS - HAND_PREFIX.length + 1));
    expect(over).toMatchObject({ ok: false, code: 'too-large' });
    const at = await decodeHandoutCode(HAND_PREFIX + 'A'.repeat(MAX_HAND_CODE_CHARS - HAND_PREFIX.length));
    expect(at.ok || at.code).not.toBe('too-large');
  });
  it('reports malformed codes', async () => {
    expect(await decodeHandoutCode('HAND-%%%')).toMatchObject({ ok: false, code: 'bad-code' });
    expect(await decodeHandoutCode('CITEM-abc')).toMatchObject({ ok: false, code: 'wrong-kind' });
    const wrongType = HAND_PREFIX + (await encodeSharePayload(JSON.stringify({ t: 'citem', n: 'x' })));
    expect(await decodeHandoutCode(wrongType)).toMatchObject({ ok: false, code: 'invalid' });
    const noTitle = HAND_PREFIX + (await encodeSharePayload(JSON.stringify({ t: 'hand', n: '', d: 'x' })));
    expect(await decodeHandoutCode(noTitle)).toMatchObject({ ok: false, code: 'invalid' });
    const enc = await encodeHandoutCode({ title: 'T', text: 'x' });
    if (enc.ok) expect(await decodeItemCode(enc.code)).toMatchObject({ ok: false, code: 'looks-like-other' });
  });
  it('becomes a weightless inventory item and plain text', () => {
    expect(inventoryItemFromHandout({ title: 'Map', text: 'North.' }, 'i')).toEqual({
      id: 'i', kind: 'equipment', name: 'Map', quantity: 1, weightLb: 0, notes: 'North.\nSource: handout from your DM',
    });
    expect(handoutText({ title: 'Map', text: 'North.' })).toBe('Map\n\nNorth.');
  });
});

describe('campaign handouts', () => {
  it('saves, edits, deletes, restores and sanitizes; older saves load unchanged', () => {
    const base = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    const r = saveHandout(base, 'c', { id: 'h', title: 'Note', text: 'Hi', createdAt: 1, updatedAt: 1 }, 2);
    if (!r.ok) throw new Error();
    const r2 = saveHandout(r.data, 'c', { id: 'h', title: 'Note 2', text: 'Hi', createdAt: 9, updatedAt: 1 }, 3);
    if (!r2.ok) throw new Error();
    expect(r2.data.campaigns[0].ext?.handouts).toEqual([{ id: 'h', title: 'Note 2', text: 'Hi', createdAt: 1, updatedAt: 3 }]);
    const gone = deleteHandout(r2.data, 'c', 'h', 4);
    expect(gone.campaigns[0].ext?.handouts).toEqual([]);
    expect(restoreHandout(gone, 'c', r2.data.campaigns[0].ext!.handouts![0], 0, 5).campaigns[0].ext?.handouts).toHaveLength(1);
    const junk = JSON.stringify({ ...r2.data, campaigns: [{ ...r2.data.campaigns[0], ext: { handouts: [...r2.data.campaigns[0].ext!.handouts!, { id: 'x', title: '' }, null] } }] });
    const parsed = parseDmData(junk);
    expect(parsed.ok && parsed.data.campaigns[0].ext?.handouts?.map((h) => h.id)).toEqual(['h']);
    const old = parseDmData(JSON.stringify(base));
    expect(old.ok && old.data.campaigns[0].ext).toBeFalsy();
  });
});

describe('table order display', () => {
  const c = (id: string, extra: Partial<DmCombatant> = {}): DmCombatant =>
    ({ id, name: id.toUpperCase(), kind: 'monster', hp: { hp: 5, max: 5, temp: 0, dead: false }, ...extra }) as unknown as DmCombatant;
  const enc = (combatants: DmCombatant[], activeId: string | null, status: DmEncounter['status'] = 'running') =>
    ({ id: 'e', name: 'Fight', status, round: 2, activeId, combatants, log: [], createdAt: 0, updatedAt: 0 }) as DmEncounter;
  it('lists names in order with Now and Next, and nothing else', () => {
    const o = tableOrder(enc([c('a'), c('b'), c('d')], 'b'));
    expect(o).toEqual({
      round: 2,
      running: true,
      entries: [
        { id: 'a', name: 'A', active: false, next: false },
        { id: 'b', name: 'B', active: true, next: false },
        { id: 'd', name: 'D', active: false, next: true },
      ],
    });
  });
  it('leaves out hidden and dead combatants; wraps Next to the top', () => {
    const o = tableOrder(enc([c('a'), c('h', { hiddenFromDisplay: true }), c('x', { hp: { hp: 0, max: 5, temp: 0, dead: true } } as Partial<DmCombatant>), c('d')], 'd'));
    expect(o.entries.map((e) => e.id)).toEqual(['a', 'd']);
    expect(o.entries.find((e) => e.next)?.id).toBe('a');
  });
  it('when the active combatant is hidden, nobody is marked Now and the next shown one is Next', () => {
    const o = tableOrder(enc([c('a'), c('h', { hiddenFromDisplay: true }), c('d')], 'h'));
    expect(o.entries.some((e) => e.active)).toBe(false);
    expect(o.entries.find((e) => e.next)?.id).toBe('d');
  });
  it('before combat shows the order with no turn marks', () => {
    const o = tableOrder(enc([c('a'), c('b')], null, 'setup'));
    expect(o.running).toBe(false);
    expect(o.entries.every((e) => !e.active && !e.next)).toBe(true);
  });
});
