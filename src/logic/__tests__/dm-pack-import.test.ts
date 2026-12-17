import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DmData } from '../../types/dm';
import { NPC_TEMPLATE_LIST } from '../../data/npc-templates';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { backlinks, resolveLink } from '../dm-journal';
import { readPack, type PackFile } from '../dm-pack';
import {
  applyPackPlan,
  checkQuota,
  foldName,
  packKeyOf,
  planIssues,
  planPackImport,
  planTotals,
  setAllDuplicates,
  setDuplicateAction,
  type PackPlan,
} from '../dm-pack-import';
import { sanitizeDmData } from '../dm-sanitize';
import { saveNote, newNote } from '../dm-journal';
import { estimateFromEntries, STORAGE_BUDGET_BYTES } from '../../storage/dm-snapshots';
import { DM_DATA_KEY } from '../../storage/dm-store';

const samplePack = (): PackFile => {
  const text = readFileSync(join(process.cwd(), 'src', 'data', 'sample-campaign-pack.json'), 'utf8');
  const r = readPack(text);
  if (!r.ok) throw new Error(r.error);
  return r.pack;
};

function ids(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

const NOW = 1_700_000_000_000;

function plan(data: DmData, campaignId: string | null, pack: PackFile, prefix = 'p'): PackPlan {
  return planPackImport(data, campaignId, pack, { newId: ids(prefix), now: NOW });
}

function apply(data: DmData, p: PackPlan, prefix = 'a') {
  const r = applyPackPlan(data, p, { newId: ids(prefix), now: NOW });
  if (!r.ok) throw new Error(r.error);
  return r;
}

function withCampaign(): { data: DmData; id: string } {
  return { data: createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW }), id: 'c1' };
}

/** A small pack written inline so each test controls exactly what exists. */
function miniPack(extra: Partial<PackFile> = {}): PackFile {
  return {
    format: 'dnd-campaign-pack',
    version: 1,
    title: 'Mini',
    places: [],
    npcs: [],
    encounters: [],
    quests: [],
    factions: [],
    sessions: [],
    notes: [],
    monsters: [],
    tables: [],
    threads: [],
    routes: [],
    ...extra,
  };
}

describe('planPackImport', () => {
  it('lists every entity of the sample pack and writes nothing', () => {
    const { data, id } = withCampaign();
    const before = structuredClone(data);
    const pack = samplePack();
    const p = plan(data, id, pack);
    expect(data).toEqual(before);
    expect(p.entities).toHaveLength(7 + 3 + 1 + 1 + 1 + 1 + 1 + 2 + 1 + 2 + 1);
    expect(p.counts).toMatchObject({ place: 7, npc: 3, quest: 1, faction: 1, session: 1, note: 1, monster: 1, table: 2, encounter: 1, thread: 2, route: 1 });
    expect(planTotals(p)).toEqual({ create: 21, overwrite: 0, skip: 0, keepBoth: 0 });
    expect(p.packKey).toBe(packKeyOf(pack));
  });

  it('suggests an existing NPC block for NPCs without a stat block and resolves a Library reference', () => {
    const { data, id } = withCampaign();
    const p = plan(data, id, samplePack());
    const byId = (packId: string) => p.entities.find((e) => e.packId === packId);
    expect(byId('marta-voss')?.statBlock).toMatchObject({ source: 'suggested', key: 'npc:commoner' });
    expect(byId('old-nan')?.statBlock?.source).toBe('suggested');
    const brell = byId('captain-brell')?.statBlock;
    expect(brell?.source).toBe('library');
    expect(brell?.key).toMatch(/^(monster-manual|npc):Guard$|^npc:guard$/i);
    for (const e of p.entities) {
      if (e.statBlock?.source === 'suggested') {
        const templateId = (e.statBlock.key ?? '').replace(/^npc:/, '');
        expect(NPC_TEMPLATE_LIST.some((t) => t.id === templateId)).toBe(true);
      }
    }
  });

  it("gives a 'Guard captain' the guard-captain block", () => {
    const { data, id } = withCampaign();
    const pack = miniPack({ npcs: [{ id: 'gc', name: 'Sergeant Hale', role: 'Guard captain' }] });
    const key = plan(data, id, pack).entities[0].statBlock?.key;
    expect(key).toBe('npc:guard-captain');
  });

  it('warns with the closest match when a Library name is unknown', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({ npcs: [{ id: 'n1', name: 'Odd', statBlockRef: { name: 'Goblin Overlord' } }] });
    const p = plan(data, id, pack);
    const e = p.entities[0];
    expect(e.statBlock).toMatchObject({ source: 'unresolved' });
    expect(e.statBlock?.key).toBeUndefined();
    expect(e.issues[0]).toMatchObject({ severity: 'warning', path: 'npcs[0].statBlockRef' });
    expect(e.issues[0].message).toContain('Closest Library names');
    expect(e.issues[0].message).toContain('Goblin');
  });

  it('detects duplicates by folded name within a journal kind and defaults to skip', () => {
    const { data, id } = withCampaign();
    let d = data;
    const place = { ...newNote([], { id: 'old-1', kind: 'location', now: NOW, title: 'Salt-marsh' }), body: 'old' };
    const npc = { ...newNote([], { id: 'old-2', kind: 'npc', now: NOW, title: 'The Marches' }), body: 'npc with a place name' };
    d = saveNote(d, id, place, NOW);
    d = saveNote(d, id, npc, NOW);
    const pack = miniPack({
      places: [
        { id: 'saltmarsh', name: 'Saltmarsh', kind: 'village' },
        { id: 'marches', name: 'The Marches', kind: 'realm' },
      ],
    });
    const p = plan(d, id, pack);
    expect(p.entities[0]).toMatchObject({ duplicateOf: 'old-1', action: 'skip' });
    // The NPC called "The Marches" is a different journal kind: not a duplicate of the place.
    expect(p.entities[1].duplicateOf).toBeUndefined();
    expect(p.entities[1].action).toBe('create');
    expect(foldName('Salt-marsh')).toBe(foldName('  SALTMARSH! '));
  });

  it('detects duplicates by the pack series and entity id even when the name changed', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({ title: 'Mini', campaign: 'Tides', places: [{ id: 'saltmarsh', name: 'Saltmarsh', kind: 'village' }] });
    const first = apply(data, plan(data, id, pack));
    const renamed = miniPack({ title: 'Other title', campaign: 'Tides', places: [{ id: 'saltmarsh', name: 'Port Saltmarsh', kind: 'village' }] });
    const p = plan(first.data, id, renamed);
    expect(p.entities[0].duplicateOf).toBeDefined();
  });

  it('lets two pack entries with the same name claim different existing entries once', () => {
    const { data, id } = withCampaign();
    const one = saveNote(data, id, newNote([], { id: 'x1', kind: 'note', now: NOW, title: 'Weather' }), NOW);
    const pack = miniPack({
      notes: [
        { id: 'w1', name: 'Weather' },
        { id: 'w2', name: 'weather' },
      ],
    });
    const p = plan(one, id, pack);
    expect(p.entities[0].duplicateOf).toBe('x1');
    expect(p.entities[1].duplicateOf).toBeUndefined();
  });

  it('setDuplicateAction and setAllDuplicates change only entries that already exist', () => {
    const { data, id } = withCampaign();
    const pack = samplePack();
    const first = apply(data, plan(data, id, pack));
    const p = plan(first.data, id, pack);
    expect(planTotals(p)).toEqual({ create: 0, overwrite: 0, skip: 21, keepBoth: 0 });
    const one = setDuplicateAction(p, 'saltmarsh', 'overwrite');
    expect(one.entities.find((e) => e.packId === 'saltmarsh')?.action).toBe('overwrite');
    expect(planTotals(one).overwrite).toBe(1);
    expect(p.entities.find((e) => e.packId === 'saltmarsh')?.action).toBe('skip');
    const all = setAllDuplicates(p, 'overwrite');
    expect(planTotals(all)).toEqual({ create: 0, overwrite: 21, skip: 0, keepBoth: 0 });
    expect(planTotals(setAllDuplicates(all, 'skip')).skip).toBe(21);
    const empty = plan(data, id, pack);
    expect(planTotals(setAllDuplicates(empty, 'overwrite')).create).toBe(21);
  });
});

describe('applyPackPlan', () => {
  it('creates everything from the sample pack into an empty campaign', () => {
    const { data, id } = withCampaign();
    const before = structuredClone(data);
    const r = apply(data, plan(data, id, samplePack()));
    expect(data).toEqual(before);
    const c = r.data.campaigns[0];
    expect(c.journal).toHaveLength(7 + 3 + 1 + 1 + 1 + 1);
    expect(c.encounters).toHaveLength(1);
    expect(c.ext?.tables).toHaveLength(2);
    expect(r.data.customMonsters.map((m) => m.name)).toEqual(['Snik the Boss']);
    expect(r.summary.created).toMatchObject({ place: 7, npc: 3, quest: 1, faction: 1, session: 1, note: 1, monster: 1, table: 2, encounter: 1, thread: 2, route: 1 });
    expect(r.undoLabel).toBe('Before campaign pack import');
    for (const n of c.journal) expect(n.imported?.entityId).toBeTruthy();
    expect(r.data.customMonsters[0].imported).toMatchObject({ entityId: 'goblin-boss-snik', packTitle: 'Saltmarsh arrival (sample)' });
    expect(c.ext?.tables?.every((t) => t.imported !== undefined)).toBe(true);
  });

  it('resolves [[id:..]] links to titles that backlinks() finds, and converts typed references to note ids', () => {
    const { data, id } = withCampaign();
    const r = apply(data, plan(data, id, samplePack()));
    const j = r.data.campaigns[0].journal;
    const byTitle = (t: string) => j.find((n) => n.title === t);
    const quest = byTitle('The missing brother');
    const nan = byTitle('Old Nan');
    const marta = byTitle('Marta Voss');
    expect(quest?.body).toContain('[[Old Nan]]');
    expect(quest?.body).not.toContain('[[id:');
    expect(resolveLink(j, 'Old Nan')?.id).toBe(nan?.id);
    expect(backlinks(j, nan as never).map((n) => n.title)).toContain('The missing brother');
    expect(quest?.giverId).toBe(marta?.id);
    expect(quest?.placeId).toBe(byTitle('The old lighthouse')?.id);
    expect(byTitle('Saltmarsh')?.parentId).toBe(byTitle('The Marches')?.id);
    expect(byTitle('Saltmarsh')?.placeKind).toBe('village');
    expect(byTitle('Harbour Watch')?.leaderId).toBe(byTitle('Captain Brell')?.id);
    expect(marta?.role).toBe('Innkeeper');
    expect(marta?.placeId).toBe(byTitle('The Rusty Anchor')?.id);
    expect(byTitle('Arrival in Saltmarsh')?.sessionNumber).toBe(1);
    expect(r.data.campaigns[0].encounters[0].placeId).toBe(byTitle('Saltmarsh')?.id);
  });

  it('turns a link to a non-journal entity into plain text with a warning', () => {
    const { data, id } = withCampaign();
    const r = apply(data, plan(data, id, samplePack()));
    const session = r.data.campaigns[0].journal.find((n) => n.kind === 'session');
    expect(session?.body).toContain('See Ambush on the north road.');
    expect(session?.body).not.toContain('[[Ambush');
    expect(r.summary.warnings.session).toBe(1);
    expect(r.summary.issues.some((i) => i.path === 'sessions[0].description')).toBe(true);
  });

  it('selects stat blocks without creating numbers: library key, suggested key, inline monster and placeholder', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({
      npcs: [
        { id: 'inn', name: 'Innkeeper Ro', role: 'Innkeeper' },
        {
          id: 'mage',
          name: 'Zed',
          statBlock: { name: 'Zed the Odd', ac: 99, hpMax: 100000, abilities: { str: 99, dex: 0 }, initiativeMod: 80 },
        },
      ],
      encounters: [
        {
          id: 'fight',
          name: 'Fight',
          combatants: [
            { ref: { name: 'Goblin Warrior' }, count: 2 },
            { ref: { name: 'Nonexistent Beast' }, count: 1 },
          ],
        },
      ],
    });
    const p = plan(data, id, pack);
    const r = apply(data, p);
    const notes = r.data.campaigns[0].journal;
    expect(notes.find((n) => n.title === 'Innkeeper Ro')?.statBlockKey).toBe('npc:commoner');
    const zed = notes.find((n) => n.title === 'Zed');
    expect(zed?.statBlockKey).toMatch(/^custom:/);
    const zedMonster = r.data.customMonsters.find((m) => `custom:${m.id}` === zed?.statBlockKey);
    expect(zedMonster?.name).toBe('Zed the Odd');
    expect(zedMonster?.basedOn).toBe('Imported from campaign pack Mini');
    expect(zedMonster?.imported).toMatchObject({ entityId: 'mage:statblock' });
    const enc = r.data.campaigns[0].encounters[0];
    expect(enc.status).toBe('setup');
    expect(enc.combatants).toHaveLength(3);
    expect(enc.combatants.filter((c) => c.libraryKey?.startsWith('monster-manual:Goblin Warrior'))).toHaveLength(2);
    const placeholder = r.data.customMonsters.find((m) => m.name === 'Nonexistent Beast');
    expect(placeholder?.basedOn).toBe('Placeholder: "Nonexistent Beast" was not found in the Library. Replace it.');
    expect(enc.customMonsterSnapshots?.[placeholder?.id ?? '']).toBeDefined();
    expect(enc.log).toEqual([]);
    expect(planIssues(p).some((i) => i.path === 'encounters[0].combatants[1].ref')).toBe(true);
    expect(r.summary.statBlocksCreated).toBe(2);
  });

  it('clamps out-of-range inline numbers like the monster sanitizer (via a stored round trip)', () => {
    const { data, id } = withCampaign();
    const r = readPack(
      JSON.stringify(
        miniPack({
          npcs: [{ id: 'z', name: 'Zed', statBlock: { ac: 99, hpMax: 100000, abilities: { str: 99 }, initiativeMod: 80 } }],
        }),
      ),
    );
    if (!r.ok) throw new Error(r.error);
    const out = apply(data, plan(data, id, r.pack));
    const m = out.data.customMonsters[0];
    expect(m.ac).toBe(40);
    expect(m.hpMax).toBe(9999);
    expect(m.abilities.str).toBe(30);
    expect(m.initiativeMod).toBe(30);
    expect(sanitizeDmData(JSON.parse(JSON.stringify(out.data))).customMonsters[0]).toEqual(m);
  });

  it('skip leaves the data identical', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, samplePack()), 'one');
    const again = apply(first.data, plan(first.data, id, samplePack(), 'q'), 'two');
    expect(again.data).toEqual(first.data);
    expect(again.summary.skipped.npc).toBe(3);
    expect(again.summary.created.npc).toBe(0);
  });

  it('overwrite keeps ids (so backlinks survive) and replaces content', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, samplePack()), 'one');
    const idsBefore = first.data.campaigns[0].journal.map((n) => [n.title, n.id]);
    const edited = samplePack();
    edited.npcs[2].description = 'Changed text about [[id:marta-voss]].';
    const p = setAllDuplicates(plan(first.data, id, edited, 'q'), 'overwrite');
    const second = apply(first.data, p, 'two');
    const j = second.data.campaigns[0].journal;
    expect(j).toHaveLength(first.data.campaigns[0].journal.length);
    for (const [title, nid] of idsBefore) expect(j.find((n) => n.title === title)?.id).toBe(nid);
    const nan = j.find((n) => n.title === 'Old Nan');
    expect(nan?.body).toBe('Changed text about [[Marta Voss]].');
    expect(nan?.createdAt).toBe(first.data.campaigns[0].journal.find((n) => n.title === 'Old Nan')?.createdAt);
    const quest = j.find((n) => n.kind === 'quest');
    expect(backlinks(j, nan as never).map((n) => n.title)).toContain('The missing brother');
    expect(quest?.giverId).toBe(j.find((n) => n.title === 'Marta Voss')?.id);
    expect(second.data.customMonsters).toHaveLength(1);
    expect(second.data.campaigns[0].encounters).toHaveLength(1);
    expect(second.data.campaigns[0].ext?.tables).toHaveLength(2);
    expect(second.summary.overwritten.npc).toBe(3);
  });

  it('overwrite reuses the custom monster of an NPC inline stat block', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({ npcs: [{ id: 'z', name: 'Zed', statBlock: { ac: 12, hpMax: 20 } }] });
    const first = apply(data, plan(data, id, pack), 'one');
    const second = apply(first.data, setAllDuplicates(plan(first.data, id, pack, 'q'), 'overwrite'), 'two');
    expect(second.data.customMonsters).toHaveLength(1);
    expect(second.data.customMonsters[0].id).toBe(first.data.customMonsters[0].id);
  });

  it('keepBoth adds a second copy with a unique title or name', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, samplePack()), 'one');
    const second = apply(first.data, setAllDuplicates(plan(first.data, id, samplePack(), 'q'), 'keepBoth'), 'two');
    const j = second.data.campaigns[0].journal;
    expect(j).toHaveLength(first.data.campaigns[0].journal.length * 2);
    expect(j.map((n) => n.title)).toContain('Old Nan 2');
    expect(new Set(j.map((n) => n.title.toLowerCase())).size).toBe(j.length);
    const quest2 = j.find((n) => n.title === 'The missing brother 2');
    expect(quest2?.body).toContain('[[Old Nan 2]]');
    expect(quest2?.giverId).toBe(j.find((n) => n.title === 'Marta Voss 2')?.id);
    expect(second.data.customMonsters.map((m) => m.name)).toEqual(['Snik the Boss', 'Snik the Boss (2)']);
    expect(second.data.campaigns[0].ext?.tables?.map((t) => t.name)).toContain('Road events (2)');
    expect(second.data.campaigns[0].encounters.map((e) => e.name)).toContain('Ambush on the north road (2)');
  });

  it('a skipped duplicate still resolves links and typed references to the existing entry', () => {
    const { data, id } = withCampaign();
    const existing = { ...newNote([], { id: 'ex-marta', kind: 'npc', now: NOW, title: 'Marta Voss' }), body: 'mine' };
    const d = saveNote(data, id, existing, NOW);
    const r = apply(d, plan(d, id, samplePack()));
    const j = r.data.campaigns[0].journal;
    expect(j.find((n) => n.id === 'ex-marta')?.body).toBe('mine');
    expect(j.find((n) => n.kind === 'quest')?.giverId).toBe('ex-marta');
    expect(j.find((n) => n.title === 'Arrival in Saltmarsh')?.body).toContain('[[Marta Voss]]');
  });

  it('warns and keeps plain text for unresolved typed references', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({
      quests: [{ id: 'q', name: 'Q', status: 'open', giverNpcId: 'ghost', description: 'See [[id:ghost]] and [[Plain Title]].' }],
    });
    const r = apply(data, plan(data, id, pack));
    const q = r.data.campaigns[0].journal[0];
    expect(q.giverId).toBeUndefined();
    expect(q.body).toBe('See ghost and [[Plain Title]].');
    expect(r.summary.warnings.quest).toBe(1);
  });

  it('applies into a new campaign and makes it active', () => {
    const base = createCampaign(emptyDmData(), { id: 'old', name: 'Old', now: NOW });
    const before = structuredClone(base);
    const p = plan(base, null, samplePack());
    expect(p.newCampaignId).toBeTruthy();
    const r = apply(base, p);
    expect(base).toEqual(before);
    expect(r.data.campaigns).toHaveLength(2);
    expect(r.data.activeCampaignId).toBe(p.newCampaignId);
    const created = r.data.campaigns[1];
    expect(created.name).toBe('Tides of Saltmarsh');
    expect(created.journal).toHaveLength(14);
    expect(r.data.campaigns[0]).toEqual(base.campaigns[0]);
  });

  it('capacity overflow blocks entities with per-entity errors and imports the rest', () => {
    const { data, id } = withCampaign();
    let d = data;
    for (let i = 0; i < 499; i++) d = saveNote(d, id, newNote(d.campaigns[0].journal, { id: `n${i}`, kind: 'note', now: NOW, title: `Note ${i}` }), NOW);
    const p = plan(d, id, samplePack());
    const blocked = p.entities.filter((e) => e.blocked !== null);
    expect(blocked.length).toBeGreaterThan(0);
    expect(planIssues(p).filter((i) => i.severity === 'error' && /journal is full/i.test(i.message)).length).toBe(blocked.length);
    expect(planTotals(p).skip).toBe(blocked.length);
    const r = apply(d, p);
    expect(r.data.campaigns[0].journal).toHaveLength(500);
    expect(r.summary.skipped.place + r.summary.skipped.npc + r.summary.skipped.note).toBeGreaterThan(0);
    // The campaign tables and encounter do not count against the journal and still arrive.
    expect(r.data.campaigns[0].ext?.tables).toHaveLength(2);
  });

  it('blocks tables past the 40-table cap', () => {
    const { data, id } = withCampaign();
    const tables = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, name: `T${i}`, mode: 'list' as const, rows: [{ text: 'a' }] }));
    const d = { ...data, campaigns: [{ ...data.campaigns[0], ext: { tables } }] };
    const p = plan(d, id, miniPack({ tables: [{ id: 'new', name: 'New', mode: 'list', rows: [{ text: 'x' }] }] }));
    expect(p.entities[0].blocked).toMatch(/40 tables/);
    const r = apply(d, p);
    expect(r.data.campaigns[0].ext?.tables).toHaveLength(40);
  });

  it('is all-or-nothing: a failed apply returns an error and the input data is untouched', () => {
    const { data, id } = withCampaign();
    const before = structuredClone(data);
    const missing = applyPackPlan(data, plan(data, 'nope', samplePack()), { newId: ids(), now: NOW });
    expect(missing).toMatchObject({ ok: false });
    const first = apply(data, plan(data, id, samplePack()));
    const p = setAllDuplicates(plan(first.data, id, samplePack()), 'overwrite');
    // The data changed after planning: the entries to overwrite are gone.
    const gone = applyPackPlan(data, p, { newId: ids(), now: NOW });
    expect(gone).toMatchObject({ ok: false });
    expect(data).toEqual(before);
    const boom = applyPackPlan(data, plan(data, id, samplePack()), {
      newId: () => {
        throw new Error('no ids');
      },
      now: NOW,
    });
    expect(boom).toMatchObject({ ok: false });
    expect(data).toEqual(before);
  });

  it('refuses to apply a plan that would pass the journal cap', () => {
    const { data, id } = withCampaign();
    const p = plan(data, id, samplePack());
    let d = data;
    for (let i = 0; i < 495; i++) d = saveNote(d, id, newNote(d.campaigns[0].journal, { id: `n${i}`, kind: 'note', now: NOW, title: `Note ${i}` }), NOW);
    const r = applyPackPlan(d, p, { newId: ids(), now: NOW });
    expect(r).toMatchObject({ ok: false });
  });

  it('handles ids that look like Object.prototype keys', () => {
    const { data, id } = withCampaign();
    const pack = miniPack({
      places: [{ id: 'constructor', name: 'Ctor', kind: 'town' }],
      npcs: [{ id: 'tostring', name: 'Tos', placeId: 'constructor', description: 'In [[id:constructor]] and [[id:toString]].' }],
    });
    const r = apply(data, plan(data, id, pack));
    const npc = r.data.campaigns[0].journal.find((n) => n.kind === 'npc');
    expect(npc?.placeId).toBe(r.data.campaigns[0].journal.find((n) => n.kind === 'location')?.id);
    expect(npc?.body).toBe('In [[Ctor]] and toString.');
  });
});

describe('checkQuota', () => {
  it('passes small data and reports a message when the browser budget would be exceeded', () => {
    const { data } = withCampaign();
    expect(checkQuota(data, estimateFromEntries([]))).toBeUndefined();
    const other = estimateFromEntries([['dnd-dm-snapshots', 'x'.repeat(STORAGE_BUDGET_BYTES / 4)]]);
    expect(checkQuota(data, other)).toBeUndefined();
    const huge = estimateFromEntries([['dnd-dm-snapshots', 'x'.repeat(STORAGE_BUDGET_BYTES / 4)]]);
    const msg = checkQuota({ ...data, customMonsters: [], customItems: undefined, campaigns: [{ ...data.campaigns[0], notes: 'y'.repeat(STORAGE_BUDGET_BYTES) }] }, huge);
    expect(msg).toMatch(/storage budget/);
  });

  it('does not count the current DM data twice', () => {
    const { data } = withCampaign();
    const current = JSON.stringify(data);
    const est = estimateFromEntries([[DM_DATA_KEY, current], ['dnd-dm-snapshots', 'x'.repeat(STORAGE_BUDGET_BYTES / 2 - 16 - DM_DATA_KEY.length - current.length - 1000)]]);
    expect(checkQuota(data, est)).toBeUndefined();
  });
});
