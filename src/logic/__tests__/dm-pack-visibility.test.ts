/**
 * Campaign pack format 1.1, Group 3: visibility (DM only or players) and player text, and the player version copy.
 * Visibility is the DM's own bookkeeping, not a game rule, so no rulebook applies.
 */
import { describe, expect, it } from 'vitest';
import type { DmData, DmNote } from '../../types/dm';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { generateNpc, savePlaceWithOwner } from '../dm-generators';
import { patchNote, saveNote, searchJournal } from '../dm-journal';
import { PACK_LIMITS, readPack, validatePack } from '../dm-pack';
import { exportCampaignPack } from '../dm-pack-export';
import { applyPackPlan, planPackImport, setDuplicateAction } from '../dm-pack-import';
import { buildPackSchema } from '../dm-pack-schema';
import { HIDDEN_LINK_TEXT, hasPlayerVersion, playerVersionText } from '../dm-player-copy';
import { sanitizeDmData } from '../dm-sanitize';
import { createSeededRng } from '../random';
import { PLAYER_TEXT_MAX, isPlayerVisible, visibilityOf } from '../dm-visibility';

const NOW = 1_700_000_000_000;
const base = { format: 'dnd-campaign-pack', version: 1.1 };
const SECRET = 'The innkeeper is a cult spy.';
const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${++n}`;
};
const okPack = (raw: unknown) => {
  const r = validatePack(raw);
  if (!r.ok) throw new Error(r.error);
  return r;
};
function withCampaign(): { data: DmData; id: string } {
  return { data: createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW }), id: 'c1' };
}
function importPack(data: DmData, id: string, raw: unknown, prefix = 'p', overwrite = false): DmData {
  const r = okPack(raw);
  let plan = planPackImport(data, id, r.pack, { newId: ids(prefix), now: NOW });
  if (overwrite) for (const e of plan.entities) plan = setDuplicateAction(plan, e.packId, 'overwrite');
  const done = applyPackPlan(data, plan, { newId: ids(`${prefix}x`), now: NOW });
  if (!done.ok) throw new Error(done.error);
  return done.data;
}
const journalOf = (d: DmData, id = 'c1') => d.campaigns.find((c) => c.id === id)?.journal ?? [];
const noteNamed = (d: DmData, title: string) => journalOf(d).find((n) => n.title === title) as DmNote;
const note = (over: Partial<DmNote> & Pick<DmNote, 'id' | 'kind' | 'title'>): DmNote => ({
  body: '',
  status: 'open',
  sessionNumber: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

const PACK = {
  ...base,
  title: 'Visibility',
  places: [
    {
      id: 'inn',
      name: 'The Rusty Anchor',
      kind: 'inn',
      description: `${SECRET} See [[id:cult]].`,
      visibility: 'players',
      playerText: 'A warm inn by the quay. Ask for [[id:marta]].',
      aliases: ['The Anchor'],
      roomTemplate: { dmReality: 'Secret cellar door.' },
      menu: { sections: [{ name: 'Drinks', items: [{ name: 'Ale', kind: 'meal', priceText: '4 cp' }] }] },
    },
    { id: 'vault', name: 'The vault', kind: 'area', description: 'Trapped.' },
  ],
  npcs: [
    { id: 'marta', name: 'Marta Voss', role: 'Owner', description: SECRET, visibility: 'players', playerText: 'Friendly. Runs the inn.' },
    { id: 'spy', name: 'Hidden spy', description: 'Works for the cult.' },
  ],
  quests: [{ id: 'q', name: 'Find the key', status: 'open', description: 'It is under the altar.', playerText: 'A key is missing.', visibility: 'players' }],
  factions: [{ id: 'cult', name: 'The Pale Hand', description: SECRET, playerText: 'Rumoured to exist.' }],
  notes: [{ id: 'n', name: 'Shared handout', description: 'Map of the town.', visibility: 'players' }],
  encounters: [{ id: 'e', name: 'Ambush', visibility: 'players', combatants: [{ ref: { name: 'Goblin Warrior' }, count: 2 }] }],
};

describe('validating visibility and player text', () => {
  it('accepts them on places, NPCs, quests, factions, notes and encounters', () => {
    const r = okPack(PACK);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.pack.places[0]).toMatchObject({ visibility: 'players', playerText: 'A warm inn by the quay. Ask for [[id:marta]].' });
    expect(r.pack.npcs[0]).toMatchObject({ visibility: 'players', playerText: 'Friendly. Runs the inn.' });
    expect(r.pack.quests[0]).toMatchObject({ visibility: 'players', playerText: 'A key is missing.' });
    expect(r.pack.factions[0]?.playerText).toBe('Rumoured to exist.');
    expect(r.pack.notes[0]?.visibility).toBe('players');
    expect(r.pack.encounters[0]?.visibility).toBe('players');
  });

  it('writes no default: a pack without the fields reads back without them (version 1 packs are unchanged)', () => {
    const r = okPack({ format: 'dnd-campaign-pack', version: 1, places: [{ id: 'a', name: 'A', kind: 'town' }], npcs: [{ id: 'b', name: 'B' }], notes: [{ id: 'c', name: 'C' }] });
    expect(r.pack.places[0]).not.toHaveProperty('visibility');
    expect(r.pack.places[0]).not.toHaveProperty('playerText');
    expect(r.pack.npcs[0]).not.toHaveProperty('visibility');
    expect(r.pack.notes[0]).not.toHaveProperty('visibility');
    expect(r.issues).toEqual([]);
  });

  it('ignores a visibility that is not dm or players, with a warning, and keeps the entity', () => {
    const r = okPack({ ...base, npcs: [{ id: 'a', name: 'A', visibility: 'everyone' }] });
    expect(r.pack.npcs).toHaveLength(1);
    expect(r.pack.npcs[0]).not.toHaveProperty('visibility');
    expect(r.issues.some((i) => i.path.includes('visibility'))).toBe(true);
  });

  it('cuts player text to the limit with a warning', () => {
    const r = okPack({ ...base, npcs: [{ id: 'a', name: 'A', playerText: 'x'.repeat(PLAYER_TEXT_MAX + 50) }] });
    expect(r.pack.npcs[0]?.playerText).toHaveLength(PACK_LIMITS.playerTextMax);
    expect(PACK_LIMITS.playerTextMax).toBe(4000);
    expect(r.issues.some((i) => i.severity === 'warning' && i.path.includes('playerText'))).toBe(true);
  });

  it('strips markup and control characters from player text like any other text', () => {
    const r = okPack({ ...base, npcs: [{ id: 'a', name: 'A', playerText: 'Hi <script>alert(1)</script>there\u0000' }] });
    const text = r.pack.npcs[0]?.playerText ?? '';
    expect(text).not.toContain('<script');
    expect(text).not.toContain('\u0000');
  });

  it('keeps player text out of sessions, tables and monsters (unknown fields are ignored with a warning)', () => {
    const r = okPack({ ...base, sessions: [{ id: 's', name: 'S', playerText: 'x', visibility: 'players' }] });
    expect(r.pack.sessions[0]).not.toHaveProperty('playerText');
    expect(r.pack.sessions[0]).not.toHaveProperty('visibility');
  });

  it('describes both fields in the JSON Schema', () => {
    const schema = buildPackSchema() as { properties: Record<string, { items: { properties: Record<string, { enum?: string[]; maxLength?: number }> } }> };
    for (const kind of ['places', 'npcs', 'quests', 'factions']) {
      expect(schema.properties[kind]?.items.properties.visibility?.enum, kind).toEqual(['dm', 'players']);
      expect(schema.properties[kind]?.items.properties.playerText?.maxLength, kind).toBe(4000);
    }
    for (const kind of ['notes', 'encounters']) {
      expect(schema.properties[kind]?.items.properties.visibility?.enum, kind).toEqual(['dm', 'players']);
      expect(schema.properties[kind]?.items.properties.playerText, kind).toBeUndefined();
    }
  });
});

describe('importing visibility and player text', () => {
  it('stores them on the entries, with links in player text pointing at the imported titles', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const inn = noteNamed(next, 'The Rusty Anchor');
    expect(inn.visibility).toBe('players');
    expect(inn.playerText).toBe('A warm inn by the quay. Ask for [[Marta Voss]].');
    expect(noteNamed(next, 'Marta Voss')).toMatchObject({ visibility: 'players', playerText: 'Friendly. Runs the inn.' });
    expect(noteNamed(next, 'Find the key')).toMatchObject({ visibility: 'players', playerText: 'A key is missing.' });
    expect(noteNamed(next, 'The Pale Hand').playerText).toBe('Rumoured to exist.');
    expect(noteNamed(next, 'The Pale Hand')).not.toHaveProperty('visibility');
    expect(noteNamed(next, 'Shared handout').visibility).toBe('players');
    expect(next.campaigns[0]?.encounters[0]?.visibility).toBe('players');
  });

  it('leaves entries without the fields DM only', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const spy = noteNamed(next, 'Hidden spy');
    expect(spy).not.toHaveProperty('visibility');
    expect(visibilityOf(spy)).toBe('dm');
    expect(noteNamed(next, 'The vault')).not.toHaveProperty('playerText');
  });

  it('imports a version 1 pack exactly as before: no visibility anywhere', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { format: 'dnd-campaign-pack', version: 1, places: [{ id: 'a', name: 'A', kind: 'town', description: 'x' }], npcs: [{ id: 'b', name: 'B', placeId: 'a' }] });
    for (const n of journalOf(next)) {
      expect(n).not.toHaveProperty('visibility');
      expect(n).not.toHaveProperty('playerText');
    }
  });

  it('an overwrite replaces visibility and player text with the pack (absent in the pack means DM only again)', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK, 'a');
    const stripped = { ...PACK, npcs: PACK.npcs.map((n) => ({ id: n.id, name: n.name })), places: PACK.places, quests: [], factions: [], notes: [], encounters: [] };
    const second = importPack(first, id, stripped, 'b', true);
    const marta = noteNamed(second, 'Marta Voss');
    expect(marta).not.toHaveProperty('visibility');
    expect(marta).not.toHaveProperty('playerText');
  });
});

describe('exporting visibility and player text', () => {
  const exported = (data: DmData, id = 'c1') => {
    const r = exportCampaignPack(data, id, { now: NOW });
    if (!r) throw new Error('no campaign');
    return r;
  };

  it('round trips: export, import into a new campaign, export again gives the same text', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, PACK, 'a');
    const out = exported(first);
    expect(out.pack.places.find((p) => p.name === 'The Rusty Anchor')).toMatchObject({ visibility: 'players', playerText: 'A warm inn by the quay. Ask for [[id:' + out.pack.npcs.find((n) => n.name === 'Marta Voss')?.id + ']].' });
    expect(out.pack.quests[0]).toMatchObject({ visibility: 'players', playerText: 'A key is missing.' });
    expect(out.pack.encounters[0]?.visibility).toBe('players');
    expect(out.pack.notes[0]?.visibility).toBe('players');
    const read = readPack(out.json);
    expect(read.ok && read.issues).toEqual([]);
    const fresh = createCampaign(emptyDmData(), { id: 'c2', name: 'Test', now: NOW });
    const second = importPack(fresh, 'c2', JSON.parse(out.json), 'b');
    expect(exported(second, 'c2').json).toBe(out.json);
  });

  it('writes neither field for DM-only entries, so older campaigns export as before', () => {
    const { data, id } = withCampaign();
    const d = saveNote(data, id, note({ id: 'p', kind: 'location', title: 'P', body: 'x' }), NOW);
    const out = exported(d);
    expect(out.pack.places[0]).not.toHaveProperty('visibility');
    expect(out.pack.places[0]).not.toHaveProperty('playerText');
    expect(out.json).not.toContain('visibility');
  });

  it('writes player text even for an entry that stays DM only', () => {
    const { data, id } = withCampaign();
    const d = saveNote(data, id, note({ id: 'n', kind: 'npc', title: 'N', body: SECRET, playerText: 'A traveller.' }), NOW);
    const npc = exported(d).pack.npcs[0];
    expect(npc?.playerText).toBe('A traveller.');
    expect(npc).not.toHaveProperty('visibility');
  });
});

describe('sanitising stored data', () => {
  const load = (journal: unknown[]): DmNote[] => {
    const raw = { ...createCampaign(emptyDmData(), { id: 'c1', name: 'T', now: NOW }) };
    const data = { ...emptyDmData(), campaigns: [{ ...raw.campaigns[0], journal }], activeCampaignId: 'c1' };
    return sanitizeDmData(JSON.parse(JSON.stringify(data))).campaigns[0]?.journal ?? [];
  };
  const stored = (over: Record<string, unknown>) => ({ id: 'a', kind: 'npc', title: 'A', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, ...over });

  it('loads older notes unchanged: no visibility, no player text', () => {
    const [n] = load([stored({})]);
    expect(n).not.toHaveProperty('visibility');
    expect(n).not.toHaveProperty('playerText');
  });

  it('keeps players, drops anything else', () => {
    const list = load([stored({ id: 'a', visibility: 'players' }), stored({ id: 'b', visibility: 'dm' }), stored({ id: 'c', visibility: 'public' }), stored({ id: 'd', visibility: { x: 1 } }), stored({ id: 'e', visibility: 7 })]);
    expect(list.map((n) => n.visibility)).toEqual(['players', undefined, undefined, undefined, undefined]);
  });

  it('drops visibility and player text on sessions, and player text on notes', () => {
    const list = load([stored({ id: 's', kind: 'session', sessionNumber: 1, visibility: 'players', playerText: 'x' }), stored({ id: 'n', kind: 'note', visibility: 'players', playerText: 'x' })]);
    expect(list[0]).not.toHaveProperty('visibility');
    expect(list[0]).not.toHaveProperty('playerText');
    expect(list[1]?.visibility).toBe('players');
    expect(list[1]).not.toHaveProperty('playerText');
  });

  it('clamps player text and ignores a value that is not text', () => {
    const list = load([stored({ id: 'a', playerText: 'y'.repeat(PLAYER_TEXT_MAX + 10) }), stored({ id: 'b', playerText: { evil: true } }), stored({ id: 'c', playerText: '   ' })]);
    expect(list[0]?.playerText).toHaveLength(PLAYER_TEXT_MAX);
    expect(list[1]).not.toHaveProperty('playerText');
    expect(list[2]).not.toHaveProperty('playerText');
  });

  it('keeps encounter visibility only when players', () => {
    const raw = createCampaign(emptyDmData(), { id: 'c1', name: 'T', now: NOW });
    const enc = (id: string, visibility: unknown) => ({ id, name: id, status: 'setup', round: 0, activeId: null, combatants: [], log: [], visibility, createdAt: 1, updatedAt: 1 });
    const data = { ...emptyDmData(), campaigns: [{ ...raw.campaigns[0], encounters: [enc('a', 'players'), enc('b', 'nope')] }], activeCampaignId: 'c1' };
    const out = sanitizeDmData(JSON.parse(JSON.stringify(data))).campaigns[0]?.encounters ?? [];
    expect(out.map((e) => e.visibility)).toEqual(['players', undefined]);
  });
});

describe('editing and searching', () => {
  it('patchNote sets and clears visibility and player text, and refuses them where they do not belong', () => {
    const { data, id } = withCampaign();
    let d = saveNote(data, id, note({ id: 'a', kind: 'npc', title: 'A' }), NOW);
    d = patchNote(d, id, 'a', { visibility: 'players', playerText: 'Hello' }, NOW);
    expect(journalOf(d)[0]).toMatchObject({ visibility: 'players', playerText: 'Hello' });
    d = patchNote(d, id, 'a', { visibility: 'dm', playerText: '' }, NOW);
    expect(journalOf(d)[0]).not.toHaveProperty('visibility');
    expect(journalOf(d)[0]).not.toHaveProperty('playerText');
    d = patchNote(d, id, 'a', { playerText: 'z'.repeat(PLAYER_TEXT_MAX + 5) }, NOW);
    expect(journalOf(d)[0]?.playerText).toHaveLength(PLAYER_TEXT_MAX);
    d = saveNote(d, id, note({ id: 's', kind: 'session', title: 'S', sessionNumber: 1 }), NOW);
    d = patchNote(d, id, 's', { visibility: 'players', playerText: 'x' }, NOW);
    expect(journalOf(d).find((n) => n.id === 's')).not.toHaveProperty('visibility');
    expect(journalOf(d).find((n) => n.id === 's')).not.toHaveProperty('playerText');
  });

  it('filters by visibility (entries without the field count as DM only) and searches player text', () => {
    const journal = [
      note({ id: 'a', kind: 'npc', title: 'Alpha', visibility: 'players', playerText: 'a lantern seller' }),
      note({ id: 'b', kind: 'npc', title: 'Beta' }),
      note({ id: 'c', kind: 'quest', title: 'Gamma', visibility: 'players' }),
    ];
    expect(searchJournal(journal, { visibility: 'players' }).map((h) => h.note.id).sort()).toEqual(['a', 'c']);
    expect(searchJournal(journal, { visibility: 'dm' }).map((h) => h.note.id)).toEqual(['b']);
    expect(searchJournal(journal, {}).length).toBe(3);
    expect(searchJournal(journal, { query: 'lantern' }).map((h) => h.note.id)).toEqual(['a']);
  });
});

describe('the player version copy', () => {
  it('has the name, the kind and the player text, and nothing from the DM text', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const journal = journalOf(next);
    const text = playerVersionText(noteNamed(next, 'The Pale Hand'), journal) as string;
    expect(text).toBe('The Pale Hand (Faction)\n\nRumoured to exist.');
    expect(text).not.toContain(SECRET);
  });

  it('never includes the DM description when there is player text, even for an entry marked for the players', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, PACK);
    const journal = journalOf(next);
    for (const title of ['The Rusty Anchor', 'Marta Voss', 'Find the key', 'The Pale Hand']) {
      const text = playerVersionText(noteNamed(next, title), journal) as string;
      expect(text, title).not.toContain(SECRET);
      expect(text, title).not.toContain('cult');
      expect(text, title).not.toContain('altar');
      expect(text, title).not.toContain('Secret cellar');
      expect(text, title).not.toContain('Trapped');
    }
  });

  it('leaves out aliases, tags, role, room template, memberships, giver, status, ids and the source of a place', () => {
    const place = note({
      id: 'inn-id',
      kind: 'location',
      title: 'The Inn',
      body: 'Public description.',
      visibility: 'players',
      placeKind: 'inn',
      aliases: ['Secret old name'],
      tags: ['smugglers'],
      roomTemplate: { dmReality: 'DM only reality', threats: 'Assassins', readAloud: 'Read this' },
      availability: 'only on Fridays',
      imported: { packId: 'pk', entityId: 'e', packTitle: 'Pack title', importedAt: 1 },
    });
    const text = playerVersionText(place, [place]) as string;
    expect(text).toBe('The Inn (Inn)\n\nPublic description.');
    for (const leak of ['Secret old name', 'smugglers', 'DM only reality', 'Assassins', 'Read this', 'Fridays', 'Pack title', 'inn-id']) expect(text).not.toContain(leak);
  });

  it('uses the description only when the entry is marked for the players and has no player text', () => {
    const dm = note({ id: 'a', kind: 'note', title: 'Secret note', body: SECRET });
    const shared = note({ id: 'b', kind: 'note', title: 'Handout', body: 'The map.', visibility: 'players' });
    expect(hasPlayerVersion(dm, [dm])).toBe(false);
    expect(playerVersionText(dm, [dm])).toBeUndefined();
    expect(playerVersionText(shared, [shared])).toBe('Handout (Note)\n\nThe map.');
  });

  it('copies player text of an entry that stays DM only, without its description', () => {
    const npc = note({ id: 'a', kind: 'npc', title: 'Marta', body: SECRET, playerText: 'The innkeeper.' });
    expect(isPlayerVisible(npc)).toBe(false);
    expect(playerVersionText(npc, [npc])).toBe('Marta (NPC)\n\nThe innkeeper.');
  });

  it('gives sessions no player version, whatever their fields say', () => {
    const s = note({ id: 's', kind: 'session', title: 'Session 1', body: SECRET, visibility: 'players', playerText: 'x' });
    expect(playerVersionText(s, [s])).toBeUndefined();
  });

  it('adds the menu only for a place marked for the players', () => {
    const menu = { sections: [{ name: 'Drinks', items: [{ name: 'Ale', kind: 'meal' as const, priceText: '4 cp' }] }] };
    const open = note({ id: 'a', kind: 'location', title: 'Inn', body: 'Cosy.', visibility: 'players', placeKind: 'inn', menu });
    const hidden = note({ id: 'b', kind: 'location', title: 'Back room', body: 'Cosy.', playerText: 'A room.', menu });
    expect(playerVersionText(open, [open])).toContain('- Ale: 4 cp');
    expect(playerVersionText(hidden, [hidden])).toBe('Back room (Location)\n\nA room.');
  });

  it('replaces a link to a DM-only entry with ??? so its title does not leak', () => {
    const secret = note({ id: 's', kind: 'faction', title: 'The Pale Hand', body: SECRET });
    const known = note({ id: 'k', kind: 'npc', title: 'Marta', visibility: 'players' });
    const place = note({ id: 'p', kind: 'location', title: 'Inn', playerText: 'Run by [[Marta]], watched by [[The Pale Hand]] and [[Unknown Place]].' });
    expect(playerVersionText(place, [place, secret, known])).toBe(`Inn (Location)\n\nRun by Marta, watched by ${HIDDEN_LINK_TEXT} and Unknown Place.`);
  });
});

describe('saving from the Generators', () => {
  it('saves generated entries DM only, so nothing generated is shared by accident', () => {
    const { data } = withCampaign();
    const owner = generateNpc(createSeededRng(3), { name: 'Brenna', role: 'innkeeper' });
    const r = savePlaceWithOwner(data, 'c1', { kind: 'tavern', name: 'The Gilded Lantern' }, owner, { place: 'p', owner: 'o' }, NOW);
    const saved = journalOf(r.data);
    expect(saved.length).toBeGreaterThanOrEqual(2);
    for (const n of saved) {
      expect(n).not.toHaveProperty('visibility');
      expect(n).not.toHaveProperty('playerText');
      expect(visibilityOf(n)).toBe('dm');
    }
    for (const n of saved) expect(playerVersionText(n, saved)).toBeUndefined();
  });
});

describe('the player version leaks no DM-only field', () => {
  const LEAKS = ['Zz-alias', 'zz-tag', 'Zz-role', 'Zz-roleLabel', 'Zz-when', 'zz-statblock', 'zz-place-id', 'zz-giver-id', 'Zz Giver Name', 'Zz-avail', 'zz-table', 'Zz-interact', 'Zz-threat', 'Zz-reality', 'Zz-read', 'Zz-DMBODY', 'Zz-pack'];
  const mark = { packId: 'zz-pack', entityId: 'e', packTitle: 'Zz-pack', importedAt: 1 };
  const expectClean = (text: string) => {
    for (const leak of LEAKS) expect(text, leak).not.toContain(leak);
  };
  it('an NPC copy is exactly its name, kind and player text', () => {
    const place = note({ id: 'zz-place-id', kind: 'location', title: 'Zz Home', body: 'x' });
    const npc = note({
      id: 'zz-npc-id',
      kind: 'npc',
      title: 'Marta',
      body: 'Zz-DMBODY',
      playerText: 'A friendly cook.',
      role: 'Zz-role',
      aliases: ['Zz-alias'],
      tags: ['zz-tag'],
      statBlockKey: 'zz-statblock',
      placeId: 'zz-place-id',
      memberships: [{ placeId: 'zz-place-id', role: 'staff', roleLabel: 'Zz-roleLabel', when: 'Zz-when' }],
      imported: mark,
    });
    const text = playerVersionText(npc, [npc, place]);
    expect(text).toBe('Marta (NPC)\n\nA friendly cook.');
    expectClean(text as string);
  });
  it('an NPC marked for the players with no player text copies only its description', () => {
    const npc = note({ id: 'a', kind: 'npc', title: 'Marta', body: 'Known to all.', visibility: 'players', role: 'Zz-role', aliases: ['Zz-alias'], memberships: [{ placeId: 'zz-place-id', role: 'owner', when: 'Zz-when' }] });
    const text = playerVersionText(npc, [npc]);
    expect(text).toBe('Marta (NPC)\n\nKnown to all.');
    expectClean(text as string);
  });
  it('a quest copy is exactly its name, kind and player text', () => {
    const giver = note({ id: 'zz-giver-id', kind: 'npc', title: 'Zz Giver Name', body: 'Zz-DMBODY' });
    const quest = note({
      id: 'q',
      kind: 'quest',
      title: 'Find the key',
      body: 'Zz-DMBODY under the altar',
      playerText: 'A key is missing.',
      status: 'done',
      giverId: 'zz-giver-id',
      placeId: 'zz-place-id',
      imported: mark,
    });
    const text = playerVersionText(quest, [quest, giver]);
    expect(text).toBe('Find the key (Quest)\n\nA key is missing.');
    expectClean(text as string);
    expect(text).not.toContain('done');
  });
  it('a place copy leaves out table ids, mobile, availability, tags, aliases and the room template, even for a public place', () => {
    const place = note({
      id: 'p',
      kind: 'location',
      title: 'The Inn',
      body: 'Zz-DMBODY',
      playerText: 'A cosy inn.',
      visibility: 'players',
      placeKind: 'inn',
      tags: ['zz-tag'],
      aliases: ['Zz-alias'],
      mobile: true,
      availability: 'Zz-avail',
      tableIds: ['zz-table'],
      roomTemplate: { readAloud: 'Zz-read', dmReality: 'Zz-reality', interactables: 'Zz-interact', threats: 'Zz-threat' },
      menu: { sections: [{ name: 'Drinks', items: [{ name: 'Ale', kind: 'meal' as const, priceText: '4 cp' }] }] },
      imported: mark,
    });
    const text = playerVersionText(place, [place]) as string;
    expect(text).toContain('A cosy inn.');
    expect(text).toContain('- Ale: 4 cp');
    expectClean(text);
    expect(text).not.toContain('mobile');
  });
  it('an imported pack gives clean copies for a place, an NPC and a quest carrying every DM-only field', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, {
      ...base,
      places: [
        {
          id: 'inn',
          name: 'The Inn',
          kind: 'inn',
          description: 'Zz-DMBODY place',
          playerText: 'Cosy.',
          aliases: ['Zz-alias'],
          tags: ['zz-tag'],
          mobile: true,
          availability: 'Zz-avail',
          tableIds: ['rumours'],
          roomTemplate: { readAloud: 'Zz-read', dmReality: 'Zz-reality', interactables: 'Zz-interact', threats: 'Zz-threat' },
        },
      ],
      npcs: [{ id: 'cook', name: 'Cook', role: 'Zz-role', description: 'Zz-DMBODY npc', playerText: 'Sells pies.', aliases: ['Zz-alias'], memberships: [{ placeId: 'inn', role: 'staff', roleLabel: 'Zz-roleLabel', when: 'Zz-when' }] }],
      quests: [{ id: 'q', name: 'Pies', description: 'Zz-DMBODY quest', playerText: 'Get pies.', status: 'done', giverId: 'cook', placeId: 'inn' }],
      tables: [{ id: 'rumours', name: 'Zz Rumours', rows: [{ text: 'Zz-table row' }] }],
    });
    const journal = journalOf(next);
    for (const title of ['The Inn', 'Cook', 'Pies']) {
      const text = playerVersionText(noteNamed(next, title), journal) as string;
      expect(text, title).toBeTruthy();
      expectClean(text);
      expect(text).not.toContain('Zz Rumours');
    }
    expect(playerVersionText(noteNamed(next, 'Cook'), journal)).toBe('Cook (NPC)\n\nSells pies.');
    expect(playerVersionText(noteNamed(next, 'Pies'), journal)).toBe('Pies (Quest)\n\nGet pies.');
  });
});