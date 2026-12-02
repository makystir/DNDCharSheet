import { describe, it, expect } from 'vitest';
import {
  campaignExportData,
  campaignExportFileName,
  cloneCampaign,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  emptyDmData,
  exportCampaignJson,
  importCampaignAsNew,
  removeMember,
  restoreCampaign,
  restoreMember,
  addManualMember,
  DEFAULT_MANUAL_STATS,
} from '../dm-campaign';
import { createEncounter, saveEncounter } from '../dm-encounter';
import { newNote, saveNote } from '../dm-journal';
import { blankCustomMonster, deleteCustomMonster, restoreCustomMonster, saveCustomMonster } from '../dm-library';
import { parseDmData } from '../dm-sanitize';
import { advanceClock, clockOf } from '../dm-clock';
import { setRule, rulesOf } from '../dm-rules';
import type { DmCombatant, DmData } from '../../types/dm';

function counter(): () => string {
  let n = 0;
  return () => `id${String(++n).padStart(8, '0')}`;
}

function combatant(id: string, extra: Partial<DmCombatant> = {}): DmCombatant {
  return {
    id,
    name: id,
    kind: 'monster',
    sourceLabel: 'x',
    ac: 10,
    hp: { max: 5, hp: 5, temp: 0, deathSaves: { successes: 0, failures: 0 }, stable: false, dead: false },
    initiative: null,
    initiativeMod: 0,
    surprised: false,
    resistances: '',
    vulnerabilities: '',
    immunities: '',
    conditions: [],
    concentration: { active: false, label: '' },
    concentrationDcs: [],
    diesLikeCharacter: false,
    notes: '',
    ...extra,
  };
}

/** A campaign with a member, notes, an encounter that uses a custom monster and an NPC note, a clock and a rule. */
function sample(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'camp', name: 'Ember Throne', now: 1 });
  d = addManualMember(d, 'camp', { id: 'mem', name: 'Ann', stats: DEFAULT_MANUAL_STATS, now: 2 });
  const npc = { ...newNote([], { id: 'npc1', kind: 'npc', now: 3, title: 'Mira' }) };
  d = saveNote(d, 'camp', npc, 3);
  const custom = { ...blankCustomMonster('cm1', 4), name: 'Grub' };
  d = saveCustomMonster(d, custom, 4);
  d = saveCustomMonster(d, { ...blankCustomMonster('cm2', 4), name: 'Unused' }, 4);
  let enc = createEncounter('enc1', 'Fight', 5);
  enc = {
    ...enc,
    activeId: 'k1',
    combatants: [
      combatant('k1', { libraryKey: 'custom:cm1', groupId: 'g1', npcNoteId: 'npc1' }),
      combatant('k2', { groupId: 'g1', memberId: 'mem', kind: 'pc' }),
    ],
    summaryNoteId: 'npc1',
    summaryNoteTitle: 'Mira',
    customMonsterSnapshots: { cm1: custom },
  };
  d = saveEncounter(d, 'camp', enc, 5);
  d = { ...d, campaigns: d.campaigns.map((c) => ({ ...c, activeEncounterId: 'enc1' })) };
  d = advanceClock(d, 'camp', 1500, '+1 day', 6);
  d = setRule(d, 'camp', 'bastions', true, 7);
  return d;
}

describe('per-campaign export', () => {
  it('holds one campaign and only the custom monsters it uses', () => {
    const doc = campaignExportData(sample(), 'camp');
    expect(doc?.campaigns.map((c) => c.id)).toEqual(['camp']);
    expect(doc?.customMonsters.map((m) => m.id)).toEqual(['cm1']);
  });
  it('is ordinary DM data that parses, and unknown ids give nothing', () => {
    const json = exportCampaignJson(sample(), 'camp');
    expect(json && parseDmData(json).ok).toBe(true);
    expect(exportCampaignJson(sample(), 'nope')).toBeUndefined();
  });
  it('names the file from the campaign name and date', () => {
    expect(campaignExportFileName('Curse of the Ember Throne!', new Date(2025, 2, 4))).toBe(
      'dm-campaign-curse-of-the-ember-throne-2025-03-04.json',
    );
    expect(campaignExportFileName('???', new Date(2025, 11, 31))).toBe('dm-campaign-campaign-2025-12-31.json');
  });
});

describe('cloning, duplicating and importing as new', () => {
  const ids = (d: DmData) => {
    const out: string[] = [];
    for (const c of d.campaigns) {
      out.push(c.id, ...c.party.map((m) => m.id), ...c.journal.map((n) => n.id), ...c.encounters.map((e) => e.id));
      for (const e of c.encounters) out.push(...e.combatants.map((k) => k.id));
    }
    return out;
  };

  it('gives every id in the copy a new value and remaps references', () => {
    const src = sample().campaigns[0];
    const copy = cloneCampaign(src, { newId: counter(), name: 'Copy', now: 99 });
    const srcIds = new Set(ids({ ...emptyDmData(), campaigns: [src] }));
    for (const id of ids({ ...emptyDmData(), campaigns: [copy] })) expect(srcIds.has(id)).toBe(false);
    const enc = copy.encounters[0];
    expect(copy.activeEncounterId).toBe(enc.id);
    expect(enc.combatants.some((k) => k.id === enc.activeId)).toBe(true);
    expect(enc.combatants[1].memberId).toBe(copy.party[0].id);
    expect(enc.combatants[0].npcNoteId).toBe(copy.journal[0].id);
    expect(enc.summaryNoteId).toBe(copy.journal[0].id);
    // The two combatants shared a group and still do, under a new group id.
    expect(enc.combatants[0].groupId).toBe(enc.combatants[1].groupId);
    expect(enc.combatants[0].groupId).not.toBe('g1');
    // Custom monster references are by id of a shared monster, so they stay.
    expect(enc.combatants[0].libraryKey).toBe('custom:cm1');
    expect(copy.createdAt).toBe(99);
  });
  it('copies the clock and rules and leaves the source untouched', () => {
    const d = sample();
    const dup = duplicateCampaign(d, 'camp', { newId: counter(), now: 50 });
    expect(dup.campaigns).toHaveLength(2);
    expect(dup.campaigns[0]).toBe(d.campaigns[0]);
    const copy = dup.campaigns[1];
    expect(copy.name).toBe('Ember Throne (copy)');
    expect(dup.activeCampaignId).toBe(copy.id);
    expect(clockOf(copy)).toEqual(clockOf(d.campaigns[0]));
    expect(rulesOf(copy).bastions).toBe(true);
  });
  it('cuts a long name to 80 characters', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'x'.repeat(80), now: 1 });
    d = duplicateCampaign(d, 'c', { newId: counter(), now: 2 });
    expect(d.campaigns[1].name).toHaveLength(80);
    expect(d.campaigns[1].name.endsWith(' (copy)')).toBe(true);
  });
  it('ignores a duplicate of a missing campaign', () => {
    const d = sample();
    expect(duplicateCampaign(d, 'nope', { newId: counter(), now: 1 })).toBe(d);
  });
  it('imports a campaign next to the existing one with no id collisions, merging monsters (existing wins)', () => {
    const exported = parseDmData(exportCampaignJson(sample(), 'camp') ?? '');
    if (!exported.ok) throw new Error('export did not parse');
    // The importing side already has a monster with the same id but another name.
    let target = saveCustomMonster(emptyDmData(), { ...blankCustomMonster('cm1', 1), name: 'Mine' }, 1);
    target = createCampaign(target, { id: 'camp', name: 'Existing', now: 1 });
    const result = importCampaignAsNew(target, exported.data, { newId: counter(), now: 9 });
    expect(result.added).toBe(1);
    expect(result.data.campaigns).toHaveLength(2);
    expect(result.data.campaigns[0].name).toBe('Existing');
    expect(result.data.campaigns[1].name).toBe('Ember Throne');
    expect(result.data.activeCampaignId).toBe(result.data.campaigns[1].id);
    expect(new Set(ids(result.data)).size).toBe(ids(result.data).length);
    expect(result.data.customMonsters.map((m) => m.name)).toEqual(['Mine']);
  });
  it('adds nothing for a file with no campaigns', () => {
    const d = sample();
    const result = importCampaignAsNew(d, emptyDmData(), { newId: counter(), now: 1 });
    expect(result.added).toBe(0);
    expect(result.data).toBe(d);
  });
});

describe('undo for deletes', () => {
  it('restores a deleted campaign at its position and reopens it when it was open', () => {
    let d = createCampaign(emptyDmData(), { id: 'a', name: 'A', now: 1 });
    d = createCampaign(d, { id: 'b', name: 'B', now: 2 });
    d = createCampaign(d, { id: 'c', name: 'C', now: 3 });
    const removed = d.campaigns[1];
    d = { ...d, activeCampaignId: 'b' };
    d = deleteCampaign(d, 'b');
    expect(d.campaigns.map((c) => c.id)).toEqual(['a', 'c']);
    d = restoreCampaign(d, removed, 1, true);
    expect(d.campaigns.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(d.activeCampaignId).toBe('b');
    expect(restoreCampaign(d, removed, 0, true)).toBe(d);
  });
  it('keeps another open campaign open when the restored one was not open', () => {
    let d = createCampaign(emptyDmData(), { id: 'a', name: 'A', now: 1 });
    d = createCampaign(d, { id: 'b', name: 'B', now: 2 });
    const removed = d.campaigns[0];
    d = deleteCampaign(d, 'a');
    d = restoreCampaign(d, removed, 0, false);
    expect(d.activeCampaignId).toBe('b');
  });
  it('restores a removed party member at its position, once', () => {
    let d = addManualMember(createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 }), 'c', { id: 'm1', name: 'One', stats: DEFAULT_MANUAL_STATS, now: 1 });
    d = addManualMember(d, 'c', { id: 'm2', name: 'Two', stats: DEFAULT_MANUAL_STATS, now: 2 });
    const first = d.campaigns[0].party[0];
    d = removeMember(d, 'c', 'm1', 3);
    d = restoreMember(d, 'c', first, 0, 4);
    expect(d.campaigns[0].party.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(restoreMember(d, 'c', first, 0, 5).campaigns[0].party).toHaveLength(2);
  });
  it('restores a deleted custom monster at its position, once', () => {
    let d = saveCustomMonster(emptyDmData(), blankCustomMonster('x', 1), 1);
    d = saveCustomMonster(d, blankCustomMonster('y', 1), 1);
    const x = d.customMonsters[0];
    d = deleteCustomMonster(d, 'x');
    d = restoreCustomMonster(d, x, 0);
    expect(d.customMonsters.map((m) => m.id)).toEqual(['x', 'y']);
    expect(restoreCustomMonster(d, x, 0).customMonsters).toHaveLength(2);
  });
});
