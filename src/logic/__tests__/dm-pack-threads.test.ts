/**
 * Campaign pack format 1.1, Group 4: story threads, routes, faction presence, several places and a timing.
 * All of it is the DM's own bookkeeping, not a game rule, so no rulebook applies.
 */
import { describe, expect, it } from 'vitest';
import type { DmData, DmEncounter, DmNote } from '../../types/dm';
import { cloneCampaign, createCampaign, emptyDmData } from '../dm-campaign';
import { patchNote, saveNote, searchJournal } from '../dm-journal';
import { PACK_LIMITS, PACK_VERSION, readPack, validatePack, type PackFile } from '../dm-pack';
import { exportCampaignPack } from '../dm-pack-export';
import { applyPackPlan, planPackImport, planTotals, setAllDuplicates, setDuplicateAction } from '../dm-pack-import';
import { buildPackSchema } from '../dm-pack-schema';
import { playerVersionText } from '../dm-player-copy';
import { sanitizeDmData, sanitizeExt } from '../dm-sanitize';
import {
  THREAD_LIMITS,
  allPlaceIds,
  deleteThread,
  factionsHere,
  linkedEntities,
  newThread,
  removeThreadLink,
  routesOfPlace,
  saveRoute,
  saveThread,
  setThreadLink,
  setThreadState,
  threadsOf,
  threadsOfEntry,
  undoThreadState,
} from '../dm-threads';
import { buildDmEntities } from '../../components/command-palette/dmIndex';
import samplePackJson from '../../data/sample-campaign-pack.json';

const NOW = 1_700_000_000_000;
const base = { format: 'dnd-campaign-pack', version: 1.1 };
const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${++n}`;
};
const okPack = (raw: unknown) => {
  const r = validatePack(raw);
  if (!r.ok) throw new Error(r.error);
  return r;
};
function withCampaign(id = 'c1'): { data: DmData; id: string } {
  return { data: createCampaign(emptyDmData(), { id, name: 'Test', now: NOW }), id };
}
function importPack(data: DmData, id: string, raw: unknown, prefix = 'p', choose?: 'overwrite' | 'keepBoth'): DmData {
  const r = okPack(raw);
  let plan = planPackImport(data, id, r.pack, { newId: ids(prefix), now: NOW });
  if (choose) plan = setAllDuplicates(plan, choose);
  const done = applyPackPlan(data, plan, { newId: ids(`${prefix}x`), now: NOW });
  if (!done.ok) throw new Error(done.error);
  return done.data;
}
const campaignOf = (d: DmData, id = 'c1') => d.campaigns.find((c) => c.id === id)!;
const noteNamed = (d: DmData, title: string, id = 'c1'): DmNote => campaignOf(d, id).journal.find((n) => n.title === title) as DmNote;

const PACK = {
  ...base,
  title: 'Threads',
  campaign: 'Threads campaign',
  places: [
    { id: 'saltmarsh', name: 'Saltmarsh', kind: 'village' },
    { id: 'lighthouse', name: 'The lighthouse', kind: 'pointOfInterest', threadLinks: [{ threadId: 'ember', note: 'The old light.', effect: 'goes dark at Dead' }] },
    { id: 'chapel', name: 'The Chapel', kind: 'temple', parentId: 'saltmarsh', threadLinks: [{ threadId: 'ember', effect: 'the chapel window cracks when this reaches Dead' }] },
    { id: 'camp', name: 'The camp', kind: 'camp', mobile: true, availability: 'from day 2' },
  ],
  npcs: [
    { id: 'brell', name: 'Captain Brell', role: 'Guard captain', placeId: 'saltmarsh' },
    { id: 'nan', name: 'Old Nan', role: 'Net mender', threadLinks: [{ threadId: 'secret' }] },
  ],
  factions: [
    {
      id: 'watch',
      name: 'Harbour Watch',
      leaderNpcId: 'brell',
      presence: [
        { placeId: 'saltmarsh', kind: 'headquarters', npcId: 'brell', note: 'The watch house.' },
        { placeId: 'chapel', kind: 'mole', npcId: 'nan' },
      ],
      threadLinks: [{ threadId: 'secret', note: 'The watch knows.' }],
    },
  ],
  quests: [
    { id: 'find', name: 'Find Tomas', placeId: 'lighthouse', placeIds: ['saltmarsh', 'camp'], timing: 'within nine days', threadLinks: [{ threadId: 'secret' }] },
  ],
  encounters: [
    { id: 'raid', name: 'Raid', placeId: 'camp', placeIds: ['lighthouse'], timing: 'night 2', threadLinks: [{ threadId: 'secret', effect: 'Hinted' }], combatants: [{ ref: { name: 'Bandit' }, count: 2 }] },
  ],
  threads: [
    { id: 'ember', name: 'The ember', kind: 'ember', description: 'The old light.', states: ['Lit', 'Failing', 'Dead'], currentState: 'failing' },
    { id: 'secret', name: 'The secret', kind: 'secret', states: ['Hidden', 'Hinted', 'Found'], dmOnly: false },
  ],
  routes: [
    { id: 'causeway', fromId: 'saltmarsh', toId: 'lighthouse', name: 'The Causeway', travelTime: '2 hours', travelDays: 1, terrain: 'tidal', notes: 'Low tide only.', threadLinks: [{ threadId: 'ember' }] },
  ],
};

describe('validatePack: threads, routes, presence, placeIds and timing', () => {
  it('writes version 1.1, reads versions 1 and 1.1, and leaves the new lists empty for a version 1 pack', () => {
    expect(PACK_VERSION).toBe(1.1);
    const r = okPack({ format: 'dnd-campaign-pack', version: 1, title: 'Old', places: [{ id: 'a', name: 'A', kind: 'kingdom' }] });
    expect(r.issues).toEqual([]);
    expect(r.pack.threads).toEqual([]);
    expect(r.pack.routes).toEqual([]);
    expect(r.pack.places[0].kind).toBe('realm');
  });
  it('validates the full pack without a single issue', () => {
    const r = okPack(PACK);
    expect(r.issues).toEqual([]);
    expect(r.pack.threads).toHaveLength(2);
    expect(r.pack.routes).toHaveLength(1);
  });
  it('fills thread defaults: kind, the Open and Resolved states, the first state', () => {
    const { pack, issues } = okPack({ ...base, threads: [{ id: 't', name: 'T' }] });
    expect(issues).toEqual([]);
    expect(pack.threads[0]).toEqual({ id: 't', name: 'T', kind: 'thread', states: ['Open', 'Resolved'], currentState: 'Open' });
  });
  it('matches currentState ignoring case, and warns and uses the first state when it is not a state', () => {
    const ok = okPack({ ...base, threads: [{ id: 't', name: 'T', states: ['Lit', 'Dead'], currentState: 'dead' }] });
    expect(ok.pack.threads[0].currentState).toBe('Dead');
    const bad = okPack({ ...base, threads: [{ id: 't', name: 'T', states: ['Lit', 'Dead'], currentState: 'Gone' }] });
    expect(bad.pack.threads[0].currentState).toBe('Lit');
    expect(bad.issues.some((i) => i.severity === 'warning' && i.path === 'threads[0].currentState')).toBe(true);
  });
  it('needs two different states, otherwise warns and uses Open and Resolved', () => {
    const r = okPack({ ...base, threads: [{ id: 't', name: 'T', states: ['Only', 'only'] }] });
    expect(r.pack.threads[0].states).toEqual(['Open', 'Resolved']);
    expect(r.issues.some((i) => i.path === 'threads[0].states')).toBe(true);
  });
  it('keeps at most 12 states of 40 characters, in order, without repeats', () => {
    const states = Array.from({ length: 15 }, (_, i) => `State ${i}`);
    const r = okPack({ ...base, threads: [{ id: 't', name: 'T', states: [...states, 'x'.repeat(60)] }] });
    expect(r.pack.threads[0].states).toHaveLength(PACK_LIMITS.threadStatesMax);
    expect(r.pack.threads[0].states?.[0]).toBe('State 0');
    expect(r.issues.some((i) => i.severity === 'warning')).toBe(true);
    const long = okPack({ ...base, threads: [{ id: 't', name: 'T', states: ['x'.repeat(60), 'y'] }] });
    expect(long.pack.threads[0].states?.[0]).toHaveLength(PACK_LIMITS.threadStateMax);
  });
  it('cuts link notes and effects to 300 characters and strips HTML', () => {
    const r = okPack({
      ...base,
      places: [{ id: 'p', name: 'P', threadLinks: [{ threadId: 't', note: 'n'.repeat(400), effect: '<b>bold</b><script>alert(1)</script> text' }] }],
      threads: [{ id: 't', name: 'T' }],
    });
    const link = r.pack.places[0].threadLinks?.[0];
    expect(link?.note).toHaveLength(PACK_LIMITS.threadLinkNoteMax);
    expect(link?.effect).toBe('bold text');
  });
  it('keeps one link per thread, caps links at 10, and warns about a thread that is not in the pack', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ threadId: `t${i}` }));
    const r = okPack({ ...base, places: [{ id: 'p', name: 'P', threadLinks: [{ threadId: 'x' }, { threadId: 'x', note: 'second' }] }, { id: 'q', name: 'Q', threadLinks: many }] });
    expect(r.pack.places[0].threadLinks).toEqual([{ threadId: 'x' }]);
    expect(r.pack.places[1].threadLinks).toHaveLength(PACK_LIMITS.threadLinksMax);
    expect(r.issues.some((i) => i.path === 'places[0].threadLinks[0].threadId' && i.message.includes('not an id in this pack'))).toBe(true);
  });
  it('drops a link without a thread id with an error and keeps the entity', () => {
    const r = okPack({ ...base, places: [{ id: 'p', name: 'P', threadLinks: [{ note: 'no id' }] }] });
    expect(r.pack.places).toHaveLength(1);
    expect(r.issues.some((i) => i.severity === 'error' && i.path.startsWith('places[0].threadLinks[0]'))).toBe(true);
  });
  it('checks a link points at a thread, not another kind of entity', () => {
    const r = okPack({ ...base, places: [{ id: 'p', name: 'P', threadLinks: [{ threadId: 'q' }] }, { id: 'q', name: 'Q' }] });
    expect(r.issues.some((i) => i.message.includes('is in places, expected threads'))).toBe(true);
  });
  it('requires both ends of a route, rejects the same place twice and warns about unknown places', () => {
    const missing = okPack({ ...base, places: [{ id: 'a', name: 'A' }], routes: [{ id: 'r', fromId: 'a' }] });
    expect(missing.pack.routes).toEqual([]);
    expect(missing.issues.some((i) => i.severity === 'error' && i.path === 'routes[0].toId')).toBe(true);
    const same = okPack({ ...base, places: [{ id: 'a', name: 'A' }], routes: [{ id: 'r', fromId: 'a', toId: 'a' }] });
    expect(same.pack.routes).toEqual([]);
    expect(same.issues.some((i) => i.severity === 'error' && i.message.includes('same place'))).toBe(true);
    const unknown = okPack({ ...base, places: [{ id: 'a', name: 'A' }], routes: [{ id: 'r', fromId: 'a', toId: 'nowhere' }] });
    expect(unknown.pack.routes).toHaveLength(1);
    expect(unknown.issues.some((i) => i.severity === 'warning' && i.path === 'routes[0].toId')).toBe(true);
  });
  it('accepts a number as travel time, clamps travel days and cuts the texts', () => {
    const r = okPack({
      ...base,
      places: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
      routes: [{ id: 'r', fromId: 'a', toId: 'b', travelTime: 3, travelDays: 9999, name: 'n'.repeat(200), terrain: 't'.repeat(300) }],
    });
    const route = r.pack.routes[0];
    expect(route.travelTime).toBe('3');
    expect(route.travelDays).toBe(PACK_LIMITS.travelDaysMax);
    expect(route.name).toHaveLength(PACK_LIMITS.routeNameMax);
    expect(route.terrain).toHaveLength(PACK_LIMITS.terrainMax);
  });
  it('defaults an unknown presence kind to other with a warning, and requires a place', () => {
    const r = okPack({ ...base, places: [{ id: 'a', name: 'A' }], factions: [{ id: 'f', name: 'F', presence: [{ placeId: 'a', kind: 'fortress' }, { kind: 'agent' }] }] });
    expect(r.pack.factions[0].presence).toEqual([{ placeId: 'a', kind: 'other' }]);
    expect(r.issues.some((i) => i.path === 'factions[0].presence[0].kind')).toBe(true);
    expect(r.issues.some((i) => i.severity === 'error' && i.path.startsWith('factions[0].presence[1]'))).toBe(true);
  });
  it('drops a repeated presence entry and caps presence at 20', () => {
    const same = { placeId: 'a', kind: 'agent', note: 'x' };
    const r = okPack({ ...base, places: [{ id: 'a', name: 'A' }], factions: [{ id: 'f', name: 'F', presence: [same, same] }] });
    expect(r.pack.factions[0].presence).toHaveLength(1);
    const many = Array.from({ length: 25 }, (_, i) => ({ placeId: 'a', kind: 'agent', note: `n${i}` }));
    const capped = okPack({ ...base, places: [{ id: 'a', name: 'A' }], factions: [{ id: 'f', name: 'F', presence: many }] });
    expect(capped.pack.factions[0].presence).toHaveLength(PACK_LIMITS.presenceMax);
  });
  it('removes the first place and repeats from placeIds and caps them at 10', () => {
    const r = okPack({
      ...base,
      places: Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
      quests: [{ id: 'q', name: 'Q', placeId: 'p0', placeIds: ['p0', 'p1', 'p1', 'p2'], timing: ' night 2 ' }],
      encounters: [{ id: 'e', name: 'E', placeIds: Array.from({ length: 14 }, (_, i) => `p${i}`), combatants: [] }],
    });
    expect(r.pack.quests[0].placeIds).toEqual(['p1', 'p2']);
    expect(r.pack.quests[0].timing).toBe('night 2');
    expect(r.pack.encounters[0].placeIds).toHaveLength(PACK_LIMITS.placeIdsMax);
  });
  it('ignores prototype-pollution keys in the new fields', () => {
    const raw = JSON.parse(
      '{"format":"dnd-campaign-pack","version":1.1,"threads":[{"id":"t","name":"T","__proto__":{"polluted":true},"states":["A","B"]}],"places":[{"id":"p","name":"P","threadLinks":[{"threadId":"t","constructor":{"x":1}}]}]}',
    );
    const r = okPack(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(r.pack.threads[0]).sort()).toEqual(['currentState', 'id', 'kind', 'name', 'states']);
    expect(r.pack.places[0].threadLinks).toEqual([{ threadId: 't' }]);
  });
  it('reads text and JSON through readPack', () => {
    const r = readPack(JSON.stringify(PACK));
    expect(r.ok).toBe(true);
  });
  it('lists threads and routes in the schema', () => {
    const schema = buildPackSchema() as { properties: Record<string, { items: { properties: Record<string, unknown> } }> };
    expect(Object.keys(schema.properties.threads.items.properties)).toEqual(['id', 'name', 'kind', 'description', 'states', 'currentState', 'dmOnly']);
    expect(Object.keys(schema.properties.routes.items.properties)).toContain('threadLinks');
    expect(Object.keys(schema.properties.factions.items.properties)).toContain('presence');
    expect(Object.keys(schema.properties.quests.items.properties)).toEqual(expect.arrayContaining(['placeIds', 'timing', 'threadLinks']));
    expect(Object.keys(schema.properties.encounters.items.properties)).toEqual(expect.arrayContaining(['placeIds', 'timing', 'threadLinks']));
  });
});

describe('importing threads, routes, presence and places', () => {
  it('creates every entity and resolves links to the final ids', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const c = campaignOf(next);
    const ember = threadsOf(c).find((t) => t.name === 'The ember');
    const secret = threadsOf(c).find((t) => t.name === 'The secret');
    expect(ember).toMatchObject({ kind: 'ember', states: ['Lit', 'Failing', 'Dead'], currentState: 'Failing', dmOnly: true });
    expect(secret).toMatchObject({ dmOnly: false, currentState: 'Hidden', description: '' });
    expect(ember?.imported?.entityId).toBe('ember');
    const lighthouse = noteNamed(next, 'The lighthouse');
    expect(lighthouse.threadLinks).toEqual([{ threadId: ember?.id, note: 'The old light.', effect: 'goes dark at Dead' }]);
    // The camp is the quest's third place; the quest names the lighthouse first.
    const quest = noteNamed(next, 'Find Tomas');
    expect(quest.placeId).toBe(lighthouse.id);
    expect(quest.placeIds).toEqual([noteNamed(next, 'Saltmarsh').id, noteNamed(next, 'The camp').id]);
    expect(quest.timing).toBe('within nine days');
    expect(quest.threadLinks).toEqual([{ threadId: secret?.id }]);
    const faction = noteNamed(next, 'Harbour Watch');
    expect(faction.presence).toEqual([
      { placeId: noteNamed(next, 'Saltmarsh').id, kind: 'headquarters', note: 'The watch house.', npcId: noteNamed(next, 'Captain Brell').id },
      { placeId: noteNamed(next, 'The Chapel').id, kind: 'mole', npcId: noteNamed(next, 'Old Nan').id },
    ]);
    const enc = c.encounters[0] as DmEncounter;
    expect(enc.placeId).toBe(noteNamed(next, 'The camp').id);
    expect(enc.placeIds).toEqual([lighthouse.id]);
    expect(enc.timing).toBe('night 2');
    expect(enc.threadLinks).toEqual([{ threadId: secret?.id, effect: 'Hinted' }]);
    const route = c.ext?.routes?.[0];
    expect(route).toMatchObject({ fromId: noteNamed(next, 'Saltmarsh').id, toId: lighthouse.id, name: 'The Causeway', travelTime: '2 hours', travelDays: 1, terrain: 'tidal', notes: 'Low tide only.' });
    expect(route?.threadLinks).toEqual([{ threadId: ember?.id }]);
    expect(route?.imported?.entityId).toBe('causeway');
  });
  it('plans and counts threads and routes, and does not touch the data when planning', () => {
    const { data, id } = withCampaign();
    const before = structuredClone(data);
    const plan = planPackImport(data, id, okPack(PACK).pack, { newId: ids('p'), now: NOW });
    expect(data).toEqual(before);
    expect(plan.counts).toMatchObject({ thread: 2, route: 1 });
    expect(planTotals(plan).create).toBe(plan.entities.length);
  });
  it('leaves an old campaign without the new data when a version 1 pack is imported', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { format: 'dnd-campaign-pack', version: 1, title: 'Old', places: [{ id: 'a', name: 'A', kind: 'kingdom' }], quests: [{ id: 'q', name: 'Q', placeId: 'a' }] });
    const c = campaignOf(next);
    expect(c.ext).toBeUndefined();
    expect(noteNamed(next, 'Q').placeIds).toBeUndefined();
    expect(noteNamed(next, 'Q').timing).toBeUndefined();
  });
  it('treats a second import as duplicates, and overwrite keeps the history and the same ids', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK);
    const emberId = threadsOf(campaignOf(first)).find((t) => t.name === 'The ember')?.id as string;
    const moved = setThreadState(first, id, emberId, 'Dead', NOW + 5);
    const plan = planPackImport(moved, id, okPack(PACK).pack, { newId: ids('q'), now: NOW });
    expect(plan.entities.filter((e) => e.type === 'thread' || e.type === 'route').every((e) => e.duplicateOf !== undefined && e.action === 'skip')).toBe(true);
    const again = importPack(moved, id, PACK, 'q', 'overwrite');
    const thread = threadsOf(campaignOf(again)).find((t) => t.id === emberId);
    expect(thread?.currentState).toBe('Failing');
    expect(thread?.history).toEqual([{ at: NOW + 5, from: 'Failing', to: 'Dead' }]);
    expect(threadsOf(campaignOf(again))).toHaveLength(2);
    expect(campaignOf(again).ext?.routes).toHaveLength(1);
    expect(campaignOf(again).journal).toHaveLength(campaignOf(first).journal.length);
  });
  it('skip keeps the thread state the DM set', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK);
    const emberId = threadsOf(campaignOf(first)).find((t) => t.name === 'The ember')?.id as string;
    const moved = setThreadState(first, id, emberId, 'Dead', NOW + 5);
    const again = importPack(moved, id, PACK, 'q');
    expect(threadsOf(campaignOf(again)).find((t) => t.id === emberId)?.currentState).toBe('Dead');
  });
  it('keep both makes a second thread with a different name', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK);
    const again = importPack(first, id, PACK, 'q', 'keepBoth');
    const names = threadsOf(campaignOf(again)).map((t) => t.name);
    expect(names).toHaveLength(4);
    expect(new Set(names).size).toBe(4);
  });
  it('matches an unmarked route that joins the same places under the same name', () => {
    const { data, id } = withCampaign();
    const pack = { ...base, title: 'R', places: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], routes: [{ id: 'r', fromId: 'a', toId: 'b', name: 'Road' }] };
    const first = importPack(data, id, pack);
    // The DM's copy has no import mark, as when the route was made in the app.
    const stripped = structuredClone(first);
    const route = campaignOf(stripped).ext?.routes?.[0];
    if (route) delete route.imported;
    for (const n of campaignOf(stripped).journal) delete n.imported;
    const plan = planPackImport(stripped, id, okPack({ ...pack, routes: [{ ...pack.routes[0], id: 'other-id' }] }).pack, { newId: ids('p'), now: NOW });
    const entity = plan.entities.find((e) => e.type === 'route');
    expect(entity?.duplicateOf).toBe(route?.id);
  });
  it('drops a link to a thread that was skipped away with a warning, and a route with a missing place', () => {
    const { data, id } = withCampaign();
    const r = okPack({ ...base, places: [{ id: 'a', name: 'A', threadLinks: [{ threadId: 'ghost' }] }], routes: [{ id: 'r', fromId: 'a', toId: 'ghost2' }] });
    const plan = planPackImport(data, id, r.pack, { newId: ids('p'), now: NOW });
    const done = applyPackPlan(data, plan, { newId: ids('x'), now: NOW });
    if (!done.ok) throw new Error(done.error);
    expect(noteNamed(done.data, 'A').threadLinks).toBeUndefined();
    expect(campaignOf(done.data).ext?.routes).toBeUndefined();
    expect(done.summary.issues.some((i) => i.message.includes('route'))).toBe(true);
    expect(done.summary.skipped.route).toBe(1);
  });
  it('moves the next place up when the first place of a quest was not imported', () => {
    const { data, id } = withCampaign();
    const r = okPack({ ...base, places: [{ id: 'a', name: 'A' }], quests: [{ id: 'q', name: 'Q', placeId: 'gone', placeIds: ['a'] }] });
    const plan = planPackImport(data, id, r.pack, { newId: ids('p'), now: NOW });
    const done = applyPackPlan(data, plan, { newId: ids('x'), now: NOW });
    if (!done.ok) throw new Error(done.error);
    expect(noteNamed(done.data, 'Q').placeId).toBe(noteNamed(done.data, 'A').id);
    expect(noteNamed(done.data, 'Q').placeIds).toBeUndefined();
  });
  it('blocks threads past the campaign cap and reports it', () => {
    const { data, id } = withCampaign();
    let full = data;
    for (let i = 0; i < THREAD_LIMITS.threadsMax; i++) full = saveThread(full, id, newThread(`t${i}`, `Thread ${i}`), NOW);
    const plan = planPackImport(full, id, okPack({ ...base, threads: [{ id: 'extra', name: 'Extra' }] }).pack, { newId: ids('p'), now: NOW });
    const e = plan.entities.find((x) => x.type === 'thread');
    expect(e?.blocked).toContain('story threads');
    expect(planTotals(plan).skip).toBe(1);
  });
  it('is atomic: the input data is never changed by an apply', () => {
    const { data, id } = withCampaign();
    const before = structuredClone(data);
    importPack(data, id, PACK);
    expect(data).toEqual(before);
  });
  it('can be applied to a new campaign', () => {
    const { data } = withCampaign();
    const plan = planPackImport(data, null, okPack(PACK).pack, { newId: ids('p'), now: NOW });
    const done = applyPackPlan(data, plan, { newId: ids('x'), now: NOW });
    if (!done.ok) throw new Error(done.error);
    expect(done.data.campaigns).toHaveLength(2);
    expect(threadsOf(done.data.campaigns[1])).toHaveLength(2);
  });
});

describe('exporting threads, routes, presence and places', () => {
  const exportOf = (d: DmData, id: string) => {
    const r = exportCampaignPack(d, id, { now: NOW });
    if (!r) throw new Error('no campaign');
    return r;
  };
  it('round trips: export, import into a new campaign, export again gives the same content', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK);
    const one = exportOf(first, id);
    const read = readPack(one.json);
    if (!read.ok) throw new Error(read.error);
    expect(read.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const fresh = withCampaign('c2');
    const second = importPack(fresh.data, 'c2', read.pack, 'z');
    // The campaign name is the pack series, so the second export has the same title and ids.
    const two = exportOf(second, 'c2');
    expect({ ...two.pack, description: '' }).toEqual({ ...one.pack, description: '' });
  });
  it('writes the exported pack with the new fields and stable ids', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK);
    const { pack } = exportOf(first, id);
    expect(pack.version).toBe(1.1);
    expect(pack.threads.map((t) => t.id).sort()).toEqual(['ember', 'secret']);
    expect(pack.threads.find((t) => t.id === 'ember')).toEqual({ id: 'ember', name: 'The ember', kind: 'ember', description: 'The old light.', states: ['Lit', 'Failing', 'Dead'], currentState: 'Failing' });
    // dmOnly is written only when false.
    expect(pack.threads.find((t) => t.id === 'secret')?.dmOnly).toBe(false);
    expect(pack.routes).toEqual([
      { id: 'causeway', fromId: 'saltmarsh', toId: 'lighthouse', name: 'The Causeway', travelTime: '2 hours', travelDays: 1, terrain: 'tidal', notes: 'Low tide only.', threadLinks: [{ threadId: 'ember' }] },
    ]);
    const quest = pack.quests[0];
    expect(quest.placeId).toBe('lighthouse');
    expect(quest.placeIds).toEqual(['saltmarsh', 'camp']);
    expect(quest.timing).toBe('within nine days');
    expect(pack.encounters[0]).toMatchObject({ placeId: 'camp', placeIds: ['lighthouse'], timing: 'night 2', threadLinks: [{ threadId: 'secret', effect: 'Hinted' }] });
    expect(pack.factions[0].presence).toHaveLength(2);
    expect(pack.places.find((p) => p.id === 'chapel')?.threadLinks).toEqual([{ threadId: 'ember', effect: 'the chapel window cracks when this reaches Dead' }]);
    expect(exportOf(first, id).json).toBe(exportOf(first, id).json);
  });
  it('exports threads and routes made in the app with generated ids that import cleanly', () => {
    let { data } = withCampaign();
    const id = 'c1';
    data = saveNote(data, id, { id: 'n1', kind: 'location', title: 'Alpha', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveNote(data, id, { id: 'n2', kind: 'location', title: 'Beta', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveThread(data, id, { ...newThread('t1', 'The Clock'), kind: 'clock', states: ['1', '2', '3'], currentState: '2' }, NOW);
    data = saveRoute(data, id, { id: 'r1', fromId: 'n1', toId: 'n2' }, NOW);
    data = setThreadLink(data, id, { type: 'place', id: 'n1' }, { threadId: 't1', effect: 'ticks' }, NOW);
    const { pack, json } = exportOf(data, id);
    expect(pack.threads[0]).toMatchObject({ id: 'thread-the-clock', kind: 'clock', currentState: '2' });
    expect(pack.routes[0]).toMatchObject({ fromId: 'place-alpha', toId: 'place-beta' });
    expect(pack.places[0].threadLinks).toEqual([{ threadId: 'thread-the-clock', effect: 'ticks' }]);
    const read = readPack(json);
    expect(read.ok && read.issues).toEqual([]);
  });
  it('leaves out a route whose place was deleted and a link to a deleted thread', () => {
    let { data } = withCampaign();
    const id = 'c1';
    data = saveNote(data, id, { id: 'n1', kind: 'location', title: 'Alpha', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveThread(data, id, newThread('t1', 'T'), NOW);
    data = saveRoute(data, id, { id: 'r1', fromId: 'n1', toId: 'gone' }, NOW);
    data = setThreadLink(data, id, { type: 'place', id: 'n1' }, { threadId: 't1' }, NOW);
    // Put a link to a thread that no longer exists straight into the data, as an old edit might have.
    const c = campaignOf(data);
    c.journal[0].threadLinks = [...(c.journal[0].threadLinks ?? []), { threadId: 'ghost' }];
    const { pack } = exportOf(data, id);
    expect(pack.routes).toEqual([]);
    expect(pack.places[0].threadLinks).toEqual([{ threadId: 'thread-t' }]);
  });
  it('exports a campaign without the new data exactly as before: empty lists, no new fields', () => {
    let { data } = withCampaign();
    data = saveNote(data, 'c1', { id: 'n1', kind: 'quest', title: 'Q', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    const { pack } = exportOf(data, 'c1');
    expect(pack.threads).toEqual([]);
    expect(pack.routes).toEqual([]);
    expect(pack.quests[0]).toEqual({ id: 'quest-q', name: 'Q', status: 'open' });
  });
});

describe('the sample pack showcases group 4', () => {
  it('validates with no issues and has threads, a route, presence, several places and a timing', () => {
    const r = okPack(samplePackJson);
    expect(r.issues).toEqual([]);
    expect(r.pack.threads.map((t) => t.kind)).toEqual(['ember', 'secret']);
    expect(r.pack.routes).toHaveLength(1);
    expect(r.pack.factions[0].presence?.length).toBeGreaterThan(1);
    expect(r.pack.encounters[0].timing).toBe('night 2');
    expect(r.pack.quests[0].placeIds).toEqual(['saltmarsh']);
    expect(r.pack.places.some((p) => p.kind === 'temple' && p.threadLinks?.some((l) => l.effect?.includes('chapel window')))).toBe(true);
  });
  it('imports and every link resolves', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, samplePackJson);
    const c = campaignOf(next);
    const threadIds = new Set(threadsOf(c).map((t) => t.id));
    for (const n of c.journal) for (const l of n.threadLinks ?? []) expect(threadIds.has(l.threadId)).toBe(true);
    for (const e of c.encounters) for (const l of e.threadLinks ?? []) expect(threadIds.has(l.threadId)).toBe(true);
    expect(linkedEntities(c, threadsOf(c).find((t) => t.kind === 'ember')?.id as string).map((l) => l.type)).toEqual(['place', 'place', 'route']);
  });
});

describe('sanitizing stored data', () => {
  it('loads an old campaign unchanged: no threads, no routes, no new fields', () => {
    const old = { v: 1, campaigns: [{ id: 'c', name: 'Old', notes: '', party: [], encounters: [{ id: 'e', name: 'E', status: 'setup', round: 0, activeId: null, combatants: [], log: [], createdAt: 1, updatedAt: 1 }], journal: [{ id: 'n', kind: 'quest', title: 'Q', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }], createdAt: 1, updatedAt: 1 }], customMonsters: [], activeCampaignId: 'c' };
    const data = sanitizeDmData(old);
    expect(data.campaigns[0].ext).toBeUndefined();
    expect(data.campaigns[0].journal[0]).toEqual(old.campaigns[0].journal[0]);
    expect(data.campaigns[0].encounters[0].placeIds).toBeUndefined();
  });
  it('round trips valid data unchanged', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    expect(sanitizeDmData(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });
  it('repairs a thread: states, current state, dmOnly, history, text', () => {
    const ext = sanitizeExt({
      threads: [
        { id: 't', name: '  ', kind: 'k'.repeat(90), description: 'd'.repeat(5000), states: ['A'], currentState: 'Z', dmOnly: 'no', history: [{ at: 1, from: 'A', to: 'B' }, { at: 2 }, 'junk'] },
        { id: 't', name: 'duplicate id' },
        { name: 'no id' },
        'junk',
      ],
    });
    expect(ext?.threads).toHaveLength(1);
    const t = ext?.threads?.[0];
    expect(t).toMatchObject({ id: 't', name: 'Thread', states: ['Open', 'Resolved'], currentState: 'Open', dmOnly: true });
    expect(t?.kind).toHaveLength(THREAD_LIMITS.kindMax);
    expect(t?.description).toHaveLength(THREAD_LIMITS.descriptionMax);
    expect(t?.history).toEqual([{ at: 1, from: 'A', to: 'B' }]);
  });
  it('keeps only a literal false as a public thread', () => {
    const ext = sanitizeExt({ threads: [{ id: 'a', name: 'A', dmOnly: false }, { id: 'b', name: 'B', dmOnly: 0 }, { id: 'c', name: 'C' }] });
    expect(ext?.threads?.map((t) => t.dmOnly)).toEqual([false, true, true]);
  });
  it('caps threads and routes and drops a route with equal or missing ends', () => {
    const threads = Array.from({ length: 120 }, (_, i) => ({ id: `t${i}`, name: `T${i}` }));
    const routes = [
      ...Array.from({ length: 230 }, (_, i) => ({ id: `r${i}`, fromId: 'a', toId: 'b' })),
      { id: 'same', fromId: 'a', toId: 'a' },
      { id: 'half', fromId: 'a' },
    ];
    const ext = sanitizeExt({ threads, routes });
    expect(ext?.threads).toHaveLength(THREAD_LIMITS.threadsMax);
    expect(ext?.routes).toHaveLength(THREAD_LIMITS.routesMax);
    expect(ext?.routes?.some((r) => r.id === 'same' || r.id === 'half')).toBe(false);
  });
  it('sanitizes thread links, presence, further places and timing on notes and encounters', () => {
    const journal = [
      {
        id: 'q', kind: 'quest', title: 'Q', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1,
        placeId: 'a', placeIds: ['a', 'b', 'b', 7, 'c'], timing: '  night   2 ', threadLinks: [{ threadId: 't', note: 'n'.repeat(500), effect: ' e ' }, { threadId: 't' }, { note: 'x' }, 'junk'],
      },
      { id: 'f', kind: 'faction', title: 'F', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, presence: [{ placeId: 'a', kind: 'weird', npcId: 'n' }, { kind: 'agent' }, { placeId: 'f' }] },
      { id: 'n', kind: 'npc', title: 'N', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, presence: [{ placeId: 'a' }], placeIds: ['a'], timing: 'x' },
    ];
    const data = sanitizeDmData({ v: 1, campaigns: [{ id: 'c', name: 'C', journal, encounters: [{ id: 'e', name: 'E', status: 'setup', combatants: [], placeId: 'a', placeIds: ['a', 'b'], timing: ' later ', threadLinks: [{ threadId: 't' }] }] }] });
    const [q, f, n] = data.campaigns[0].journal;
    expect(q.placeIds).toEqual(['b', 'c']);
    expect(q.timing).toBe('night 2');
    expect(q.threadLinks).toEqual([{ threadId: 't', note: 'n'.repeat(THREAD_LIMITS.linkNoteMax), effect: 'e' }]);
    expect(f.presence).toEqual([{ placeId: 'a', kind: 'other', npcId: 'n' }]);
    // Presence, further places and timing belong to factions and quests only.
    expect(n.presence).toBeUndefined();
    expect(n.placeIds).toBeUndefined();
    expect(n.timing).toBeUndefined();
    const e = data.campaigns[0].encounters[0];
    expect(e.placeIds).toEqual(['b']);
    expect(e.timing).toBe('later');
    expect(e.threadLinks).toEqual([{ threadId: 't' }]);
  });
  it('does not pollute prototypes through stored data', () => {
    const raw = JSON.parse('{"v":1,"campaigns":[{"id":"c","name":"C","ext":{"threads":[{"id":"t","name":"T","__proto__":{"polluted":true}}],"routes":[{"id":"r","fromId":"a","toId":"b","__proto__":{"polluted":true}}]}}]}');
    const data = sanitizeDmData(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(data.campaigns[0].ext?.threads?.[0] ?? {})).not.toContain('polluted');
  });
});

describe('thread operations', () => {
  const setup = () => {
    let { data } = withCampaign();
    const id = 'c1';
    data = saveNote(data, id, { id: 'p1', kind: 'location', title: 'Alpha', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveNote(data, id, { id: 'p2', kind: 'location', title: 'Beta', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveNote(data, id, { id: 'npc1', kind: 'npc', title: 'Cara', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
    data = saveNote(data, id, { id: 'f1', kind: 'faction', title: 'Guild', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, presence: [{ placeId: 'p1', kind: 'agent', npcId: 'npc1', note: 'x' }] }, 1);
    data = saveNote(data, id, { id: 's1', kind: 'session', title: 'Session', body: '', status: 'open', sessionNumber: 1, createdAt: 1, updatedAt: 1 }, 1);
    data = saveThread(data, id, { ...newThread('t1', 'Ember'), kind: 'ember', states: ['Lit', 'Failing', 'Dead'], currentState: 'Lit' }, NOW);
    return { data, id };
  };
  it('changes state, logs the time, ignores a state the thread does not have, and undoes', () => {
    const { data, id } = setup();
    const a = setThreadState(data, id, 't1', 'Failing', 100);
    expect(threadsOf(campaignOf(a))[0]).toMatchObject({ currentState: 'Failing', history: [{ at: 100, from: 'Lit', to: 'Failing' }] });
    expect(setThreadState(a, id, 't1', 'Gone', 200)).toEqual(a);
    expect(setThreadState(a, id, 't1', 'Failing', 200)).toEqual(a);
    const b = setThreadState(a, id, 't1', 'Dead', 300);
    expect(threadsOf(campaignOf(b))[0].history).toHaveLength(2);
    const undone = undoThreadState(b, id, 't1', 400);
    expect(threadsOf(campaignOf(undone))[0]).toMatchObject({ currentState: 'Failing', history: [{ at: 100, from: 'Lit', to: 'Failing' }] });
    const undoneAll = undoThreadState(undoThreadState(undone, id, 't1', 500), id, 't1', 600);
    const thread = threadsOf(campaignOf(undoneAll))[0];
    expect(thread.currentState).toBe('Lit');
    expect(thread.history).toBeUndefined();
  });
  it('keeps at most 50 history lines', () => {
    const { data, id } = setup();
    let d = data;
    for (let i = 0; i < 70; i++) d = setThreadState(d, id, 't1', i % 2 === 0 ? 'Dead' : 'Lit', 1000 + i);
    expect(threadsOf(campaignOf(d))[0].history).toHaveLength(THREAD_LIMITS.historyMax);
  });
  it('links entries, replaces a link of the same thread, caps links, and ignores a thread that does not exist or a session', () => {
    const { data, id } = setup();
    let d = setThreadLink(data, id, { type: 'place', id: 'p1' }, { threadId: 't1', note: ' one ', effect: 'e' }, NOW);
    d = setThreadLink(d, id, { type: 'place', id: 'p1' }, { threadId: 't1', note: 'two' }, NOW);
    expect(noteNamed(d, 'Alpha').threadLinks).toEqual([{ threadId: 't1', note: 'two' }]);
    expect(setThreadLink(d, id, { type: 'place', id: 'p1' }, { threadId: 'nope' }, NOW)).toEqual(d);
    expect(setThreadLink(d, id, { type: 'quest', id: 's1' }, { threadId: 't1' }, NOW)).toEqual(d);
    let many = d;
    for (let i = 0; i < 12; i++) {
      many = saveThread(many, id, newThread(`x${i}`, `X${i}`), NOW);
      many = setThreadLink(many, id, { type: 'npc', id: 'npc1' }, { threadId: `x${i}` }, NOW);
    }
    expect(noteNamed(many, 'Cara').threadLinks).toHaveLength(THREAD_LIMITS.linksMax);
  });
  it('lists every linked entity with its effect, in a fixed order', () => {
    let { data } = setup();
    const id = 'c1';
    data = saveRoute(data, id, { id: 'r1', fromId: 'p1', toId: 'p2' }, NOW);
    data = { ...data, campaigns: data.campaigns.map((c) => ({ ...c, encounters: [{ id: 'e1', name: 'Fight', status: 'setup', round: 0, activeId: null, combatants: [], log: [], createdAt: 1, updatedAt: 1 } as DmEncounter] })) };
    const targets = [
      { type: 'faction', id: 'f1' },
      { type: 'npc', id: 'npc1' },
      { type: 'place', id: 'p2' },
      { type: 'encounter', id: 'e1' },
      { type: 'route', id: 'r1' },
    ] as const;
    for (const t of targets) data = setThreadLink(data, id, t, { threadId: 't1', effect: `effect ${t.type}` }, NOW);
    const linked = linkedEntities(campaignOf(data), 't1');
    expect(linked.map((l) => `${l.type}:${l.title}`)).toEqual(['place:Beta', 'npc:Cara', 'faction:Guild', 'encounter:Fight', 'route:Alpha to Beta']);
    expect(linked.map((l) => l.link.effect)).toEqual(['effect place', 'effect npc', 'effect faction', 'effect encounter', 'effect route']);
    expect(threadsOfEntry(campaignOf(data), noteNamed(data, 'Beta').threadLinks)[0].thread.name).toBe('Ember');
  });
  it('removes a link and deletes a thread together with every link to it', () => {
    let { data } = setup();
    const id = 'c1';
    data = setThreadLink(data, id, { type: 'place', id: 'p1' }, { threadId: 't1' }, NOW);
    data = setThreadLink(data, id, { type: 'npc', id: 'npc1' }, { threadId: 't1' }, NOW);
    const without = removeThreadLink(data, id, { type: 'place', id: 'p1' }, 't1', NOW);
    expect(noteNamed(without, 'Alpha').threadLinks).toBeUndefined();
    expect(noteNamed(without, 'Cara').threadLinks).toHaveLength(1);
    const gone = deleteThread(data, id, 't1', NOW);
    expect(campaignOf(gone).ext).toBeUndefined();
    expect(noteNamed(gone, 'Alpha').threadLinks).toBeUndefined();
    expect(noteNamed(gone, 'Cara').threadLinks).toBeUndefined();
  });
  it('cleans a thread on save: bad current state, states, name', () => {
    const { data, id } = setup();
    const next = saveThread(data, id, { ...newThread('t2', '  '), states: ['Only'], currentState: 'Nope', kind: '' }, NOW);
    expect(threadsOf(campaignOf(next))[1]).toMatchObject({ name: 'Thread', kind: 'thread', states: ['Open', 'Resolved'], currentState: 'Open' });
  });
  it('lists routes of a place with the place at the other end, and ignores a route to a deleted place', () => {
    let { data } = setup();
    data = saveRoute(data, 'c1', { id: 'r1', fromId: 'p1', toId: 'p2', name: 'Road' }, NOW);
    data = saveRoute(data, 'c1', { id: 'r2', fromId: 'p1', toId: 'gone' }, NOW);
    expect(saveRoute(data, 'c1', { id: 'r3', fromId: 'p1', toId: 'p1' }, NOW)).toEqual(data);
    const here = routesOfPlace(campaignOf(data), 'p2');
    expect(here.map((r) => [r.route.id, r.other?.title])).toEqual([['r1', 'Alpha']]);
    expect(routesOfPlace(campaignOf(data), 'p1').map((r) => r.other?.title)).toEqual(['Beta', undefined]);
  });
  it('shows factions present at a place, with the agent', () => {
    const { data } = setup();
    const here = factionsHere(campaignOf(data).journal, noteNamed(data, 'Alpha'));
    expect(here).toHaveLength(1);
    expect(here[0].faction.title).toBe('Guild');
    expect(here[0].npc?.title).toBe('Cara');
    expect(factionsHere(campaignOf(data).journal, noteNamed(data, 'Beta'))).toEqual([]);
    expect(factionsHere(campaignOf(data).journal, noteNamed(data, 'Cara'))).toEqual([]);
  });
  it('lists the places of a quest or encounter, first place first, without repeats', () => {
    expect(allPlaceIds({ placeId: 'a', placeIds: ['b', 'a', 'c'] })).toEqual(['a', 'b', 'c']);
    expect(allPlaceIds({ placeIds: ['b'] })).toEqual(['b']);
    expect(allPlaceIds({})).toEqual([]);
  });
  it('filters the journal by thread and searches the timing and presence notes', () => {
    let { data } = setup();
    data = setThreadLink(data, 'c1', { type: 'place', id: 'p1' }, { threadId: 't1' }, NOW);
    data = saveNote(data, 'c1', { id: 'q1', kind: 'quest', title: 'Quest', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, timing: 'at midsummer' }, 1);
    const journal = campaignOf(data).journal;
    expect(searchJournal(journal, { threadId: 't1' }).map((h) => h.note.title)).toEqual(['Alpha']);
    expect(searchJournal(journal, { query: 'midsummer' }).map((h) => h.note.title)).toEqual(['Quest']);
    expect(searchJournal(journal, { query: 'x' }).map((h) => h.note.title)).toContain('Guild');
  });
  it('changing a note kind keeps patchNote working with thread links in place', () => {
    let { data } = setup();
    data = setThreadLink(data, 'c1', { type: 'place', id: 'p1' }, { threadId: 't1' }, NOW);
    const patched = patchNote(data, 'c1', 'p1', { body: 'text' }, NOW);
    expect(noteNamed(patched, 'Alpha').threadLinks).toHaveLength(1);
  });
});

describe('threads are never part of the player copy', () => {
  it('leaves thread links, presence, timing and routes out of the player version', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { ...PACK, places: PACK.places.map((p) => ({ ...p, visibility: 'players', playerText: `Public ${p.name}` })) });
    const c = campaignOf(next);
    for (const n of c.journal) {
      const text = playerVersionText(n, c.journal) ?? '';
      expect(text).not.toContain('chapel window');
      expect(text).not.toContain('goes dark');
      expect(text).not.toContain('The ember');
      expect(text).not.toContain('The secret');
      expect(text).not.toContain('The Causeway');
      expect(text).not.toContain('headquarters');
      expect(text).not.toContain('within nine days');
    }
    expect(playerVersionText(noteNamed(next, 'The Chapel'), c.journal)).toBe('The Chapel (Temple)\n\nPublic The Chapel');
  });
  it('leaves thread links out even for an entry marked for the players with no player text', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { ...base, places: [{ id: 'a', name: 'A', visibility: 'players', description: 'Open to all.', threadLinks: [{ threadId: 't', note: 'secret note', effect: 'secret effect' }] }], threads: [{ id: 't', name: 'Secret thread' }] });
    const c = campaignOf(next);
    const text = playerVersionText(noteNamed(next, 'A'), c.journal) ?? '';
    expect(text).toContain('Open to all.');
    expect(text).not.toContain('secret');
    expect(text).not.toContain('Secret');
  });
});

describe('copying a campaign', () => {
  it('maps routes, presence, further places and links to the copy, and drops what points outside', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const source = campaignOf(next);
    const copy = cloneCampaign(source, { newId: ids('copy'), name: 'Copy', now: NOW });
    const place = (title: string) => copy.journal.find((n) => n.title === title)?.id;
    expect(copy.ext?.routes?.[0]).toMatchObject({ fromId: place('Saltmarsh'), toId: place('The lighthouse') });
    expect(copy.journal.find((n) => n.title === 'Find Tomas')?.placeIds).toEqual([place('Saltmarsh'), place('The camp')]);
    expect(copy.journal.find((n) => n.title === 'Harbour Watch')?.presence?.[0]).toMatchObject({ placeId: place('Saltmarsh'), npcId: place('Captain Brell') });
    expect(copy.encounters[0].placeIds).toEqual([place('The lighthouse')]);
    // Thread ids are scoped to the campaign, so links still resolve in the copy.
    expect(threadsOf(copy).map((t) => t.id)).toEqual(threadsOf(source).map((t) => t.id));
    expect(copy.journal.find((n) => n.title === 'The lighthouse')?.threadLinks).toEqual(source.journal.find((n) => n.title === 'The lighthouse')?.threadLinks);
  });
});

describe('the global DM search', () => {
  it('finds a thread by its name, kind, description and states, and names it a story thread', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const entities = buildDmEntities(next).filter((e) => e.type === 'thread');
    expect(entities).toHaveLength(2);
    const ember = entities.find((e) => e.name === 'The ember');
    expect(ember?.searchText).toContain('failing');
    expect(ember?.searchText).toContain('old light');
    expect(ember?.searchText).toContain('ember');
    expect(ember?.displayData).toMatchObject({ type: 'dm-entity', entityType: 'thread', summary: 'Story thread, ember, Failing' });
    expect(entities.find((e) => e.name === 'The secret')?.searchText).toContain('hinted');
  });
  it('indexes no threads for a campaign without any', () => {
    const { data } = withCampaign();
    expect(buildDmEntities(data).filter((e) => e.type === 'thread')).toEqual([]);
  });
});

describe('types stay in step', () => {
  it('has a pack file shape with threads and routes', () => {
    const pack: PackFile = okPack({ ...base }).pack;
    expect(pack.threads).toEqual([]);
    expect(pack.routes).toEqual([]);
    expect(setDuplicateAction).toBeTypeOf('function');
  });
});
