import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DmCampaign, DmCustomMonster, DmData, DmNote } from '../../types/dm';
import { campaignPackFileName, createCampaign, emptyDmData, exportCampaignJson } from '../dm-campaign';
import { blankCustomMonster, builtInMonsters, libraryCombatants } from '../dm-library';
import { createEncounter, addCombatants } from '../dm-encounter';
import { PACK_LIMITS, readPack } from '../dm-pack';
import { applyPackPlan, planPackImport, setAllDuplicates, duplicatesOf, type PackPlan } from '../dm-pack-import';
import { exportCampaignPack, slugifyId } from '../dm-pack-export';
import { customIdOfKey } from '../dm-encounter';

const NOW = 1_700_000_000_000;

const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${++n}`;
};

const samplePack = () => {
  const text = readFileSync(join(process.cwd(), 'src', 'data', 'sample-campaign-pack.json'), 'utf8');
  const r = readPack(text);
  if (!r.ok) throw new Error(r.error);
  return r;
};

function importInto(data: DmData, campaignId: string | null, pack: ReturnType<typeof samplePack>['pack'], prefix: string): DmData {
  const plan = planPackImport(data, campaignId, pack, { newId: ids(`${prefix}p`), now: NOW });
  const r = applyPackPlan(data, plan, { newId: ids(`${prefix}a`), now: NOW });
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

function emptyWithCampaign(id: string, name = 'Tides of Saltmarsh'): DmData {
  return createCampaign(emptyDmData(), { id, name, now: NOW });
}

/** The content of a campaign without ids, timestamps and import marks, so two imports can be compared. */
function content(data: DmData, campaignId: string) {
  const c = data.campaigns.find((x) => x.id === campaignId) as DmCampaign;
  const titleOf = (id: string | undefined) => (id === undefined ? undefined : c.journal.find((n) => n.id === id)?.title);
  const customName = (key: string | undefined) => {
    const id = customIdOfKey(key);
    return id === undefined ? key : `custom:${data.customMonsters.find((m) => m.id === id)?.name}`;
  };
  const monsterOf = (m: DmCustomMonster) => ({ name: m.name, ac: m.ac, hpMax: m.hpMax, cr: m.cr, actions: m.actions, abilities: m.abilities });
  return {
    journal: c.journal
      .map((n) => ({
        kind: n.kind,
        title: n.title,
        body: n.body,
        role: n.role,
        placeKind: n.placeKind,
        tags: n.tags,
        aliases: n.aliases,
        mobile: n.mobile,
        availability: n.availability,
        roomTemplate: n.roomTemplate,
        memberships: n.memberships?.map((m) => ({ ...m, placeId: titleOf(m.placeId) })),
        parent: titleOf(n.parentId),
        place: titleOf(n.placeId),
        giver: titleOf(n.giverId),
        leader: titleOf(n.leaderId),
        status: n.kind === 'quest' ? n.status : undefined,
        sessionNumber: n.sessionNumber,
        statBlock: customName(n.statBlockKey),
      }))
      .sort((a, b) => `${a.kind}${a.title}`.localeCompare(`${b.kind}${b.title}`)),
    encounters: c.encounters.map((e) => {
      const counts = new Map<string, number>();
      for (const x of e.combatants) {
        const base = x.groupId !== undefined ? x.name.replace(/\s\d+$/, '') : x.name;
        const k = `${customName(x.libraryKey)}|${base}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      return { name: e.name, notes: e.notes, place: titleOf(e.placeId), status: e.status, combatants: [...counts.entries()].sort() };
    }),
    monsters: data.customMonsters.map(monsterOf).sort((a, b) => a.name.localeCompare(b.name)),
    tables: (c.ext?.tables ?? []).map((t) => ({ name: t.name, mode: t.mode, sides: t.sides, rows: t.rows })),
  };
}

function exportOf(data: DmData, id: string) {
  const r = exportCampaignPack(data, id, { now: NOW });
  if (!r) throw new Error('no campaign');
  return r;
}

describe('exportCampaignPack round trip', () => {
  const first = importInto(emptyWithCampaign('c1'), 'c1', samplePack().pack, 'one');

  it('exports a pack that validates with no errors', () => {
    const { json } = exportOf(first, 'c1');
    const read = readPack(json);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(read.pack.title).toBe('Tides of Saltmarsh');
    expect(read.pack.generator).toBe('Exported from DNDCharSheet');
    expect(read.pack.places).toHaveLength(7);
    expect(read.pack.version).toBe(1.1);
    expect(read.pack.npcs).toHaveLength(3);
    expect(read.pack.encounters).toHaveLength(1);
  });

  it('turns titles into [[id:..]] links and keeps the pack ids', () => {
    const { pack } = exportOf(first, 'c1');
    expect(pack.places.map((p) => p.id)).toContain('rusty-anchor');
    expect(pack.places.find((p) => p.id === 'saltmarsh')?.description).toContain('[[id:rusty-anchor]]');
    expect(pack.npcs.find((n) => n.id === 'captain-brell')?.description).toContain('[[id:harbour-watch]]');
    expect(pack.quests[0].giverNpcId).toBe('marta-voss');
    expect(pack.factions[0].leaderNpcId).toBe('captain-brell');
  });

  it('imports into a fresh campaign with the same content', () => {
    const { json } = exportOf(first, 'c1');
    const read = readPack(json);
    if (!read.ok) throw new Error(read.error);
    const second = importInto(emptyWithCampaign('c2'), 'c2', read.pack, 'two');
    expect(content(second, 'c2')).toEqual(content(first, 'c1'));
    // Quest status, factions, encounter counts and library keys survive.
    const c = content(second, 'c2');
    expect(c.journal.find((n) => n.kind === 'quest')?.status).toBe('open');
    expect(c.encounters[0].combatants.length).toBeGreaterThan(0);
    expect(c.tables).toHaveLength(2);
    expect(c.monsters.map((m) => m.name)).toContain('Snik the Boss');
  });

  it('exports the re-imported campaign to the same pack ids (stable)', () => {
    const a = exportOf(first, 'c1').pack;
    const read = readPack(exportOf(first, 'c1').json);
    if (!read.ok) throw new Error(read.error);
    const second = importInto(emptyWithCampaign('c2'), 'c2', read.pack, 'two');
    const b = exportOf(second, 'c2').pack;
    const idsOf = (p: typeof a) => [...p.places, ...p.npcs, ...p.quests, ...p.factions, ...p.sessions, ...p.notes, ...p.monsters, ...p.tables, ...p.encounters].map((e) => e.id).sort();
    expect(idsOf(b)).toEqual(idsOf(a));
  });

  it('reports every entity as a duplicate when imported into the same campaign, and skip all changes nothing', () => {
    const read = readPack(exportOf(first, 'c1').json);
    if (!read.ok) throw new Error(read.error);
    const plan: PackPlan = planPackImport(first, 'c1', read.pack, { newId: ids('x'), now: NOW });
    expect(duplicatesOf(plan)).toHaveLength(plan.entities.length);
    const skipped = setAllDuplicates(plan, 'skip');
    const r = applyPackPlan(first, skipped, { newId: ids('y'), now: NOW });
    if (!r.ok) throw new Error(r.error);
    expect(r.data).toEqual(first);
  });
});

function note(id: string, kind: DmNote['kind'], title: string, body = '', extra: Partial<DmNote> = {}): DmNote {
  return { id, kind, title, body, status: 'open', sessionNumber: null, createdAt: NOW, updatedAt: NOW, ...extra };
}

function handBuilt(): { data: DmData; id: string } {
  const goblin = builtInMonsters().find((m) => m.key === 'monster-manual:Goblin Warrior') ?? builtInMonsters().find((m) => m.name === 'Goblin Warrior');
  if (!goblin) throw new Error('no goblin');
  const custom: DmCustomMonster = { ...blankCustomMonster('m1', NOW), name: 'Cave Horror', ac: 14, hpMax: 40, cr: '3' };
  let data = emptyWithCampaign('hb', 'Hand built');
  const copies = libraryCombatants(goblin, 3, true, ids('g')) ?? [];
  let e1 = createEncounter('e1', 'Ambush', NOW);
  e1 = addCombatants(e1, copies, []);
  const e2 = createEncounter('e2', 'Ambush', NOW);
  const horror = libraryCombatants({ ...builtInMonsters()[0], key: 'custom:m1', origin: 'custom', name: 'Cave Horror', ac: 14, hpAverage: 40 }, 1, false, ids('h'));
  const e2b = addCombatants(e2, horror ?? [], [custom]);
  const c = data.campaigns[0];
  const journal: DmNote[] = [
    note('n1', 'location', 'Bramble', 'A village near [[Mira Vale]] and [[Nowhere]].', { placeKind: 'village' }),
    note('n2', 'npc', 'Mira Vale', 'Lives in [[Bramble]].', { placeId: 'n1', role: 'Smith', statBlockKey: 'npc:commoner' }),
    note('n3', 'npc', 'Mira Vale the Younger', '', { statBlockKey: 'custom:m1' }),
    note('n4', 'npc', 'Mira', 'Same title ignoring case as another entry.'),
    note('n5', 'note', 'mira vale', 'Duplicate of the NPC title ignoring case.'),
    note('n6', 'quest', 'Find the key', '', { status: 'done', giverId: 'n2', placeId: 'n1' }),
    note('n7', 'session', 'Session 4', '[[Bramble]]', { sessionNumber: 4 }),
  ];
  data = {
    ...data,
    customMonsters: [custom],
    campaigns: [{ ...c, journal, encounters: [e1, e2b] }],
  };
  return { data, id: 'hb' };
}

describe('exportCampaignPack ids and limits', () => {
  it('makes unique stable slug ids, never random, identical on a second run', () => {
    const { data, id } = handBuilt();
    const a = exportOf(data, id);
    const b = exportOf(data, id);
    expect(b.json).toBe(a.json);
    const all = [...a.pack.places, ...a.pack.npcs, ...a.pack.quests, ...a.pack.factions, ...a.pack.sessions, ...a.pack.notes, ...a.pack.monsters, ...a.pack.tables, ...a.pack.encounters].map((e) => e.id);
    expect(new Set(all).size).toBe(all.length);
    for (const x of all) expect(x).toMatch(/^[a-z0-9][a-z0-9_-]{0,63}$/);
    expect(a.pack.places[0].id).toBe('place-bramble');
    expect(a.pack.encounters.map((e) => e.id)).toEqual(['encounter-ambush', 'encounter-ambush-2']);
  });

  it('writes links only when the title matches exactly one entry', () => {
    const { data, id } = handBuilt();
    const { pack } = exportOf(data, id);
    // "Mira Vale" is unique; "mira vale" (the note) matches it too, so the title is ambiguous.
    expect(pack.places[0].description).toBe('A village near [[Mira Vale]] and [[Nowhere]].');
    expect(pack.npcs.find((n) => n.name === 'Mira Vale')?.description).toBe('Lives in [[id:place-bramble]].');
    expect(pack.sessions[0].description).toBe('[[id:place-bramble]]');
    expect(pack.sessions[0].sessionNumber).toBe(4);
  });

  it('exports stat blocks, groups combatants and validates', () => {
    const { data, id } = handBuilt();
    const { pack, json, tooLarge, truncated } = exportOf(data, id);
    expect(tooLarge).toBe(false);
    expect(truncated).toBe(false);
    expect(pack.npcs.find((n) => n.name === 'Mira Vale')?.statBlockRef).toEqual({ key: 'npc:commoner' });
    expect(pack.npcs.find((n) => n.name === 'Mira Vale the Younger')?.statBlock?.name).toBe('Cave Horror');
    expect(pack.encounters[0].combatants).toEqual([{ ref: { key: expect.stringMatching(/^monster-manual:/) }, count: 3 }]);
    expect(pack.encounters[1].combatants).toEqual([{ monsterId: pack.monsters[0].id, count: 1 }]);
    const read = readPack(json);
    expect(read.ok).toBe(true);
    if (read.ok) expect(read.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(json.length).toBeLessThan(PACK_LIMITS.maxChars);
  });

  it('returns undefined for an unknown campaign and builds file names', () => {
    expect(exportCampaignPack(emptyDmData(), 'nope', { now: NOW })).toBeUndefined();
    expect(campaignPackFileName('Curse of the Ember Throne!')).toBe('curse-of-the-ember-throne.campaign-pack.json');
    expect(slugifyId('npc', 'Ünïcode  Name')).toBe('npc-unicode-name');
    expect(slugifyId('npc', 'x'.repeat(200))).toHaveLength(64);
  });
});

describe('the full DM export', () => {
  it('is byte-identical to before', () => {
    const { data, id } = handBuilt();
    expect(exportCampaignJson(data, id)).toMatchSnapshot();
  });
});
