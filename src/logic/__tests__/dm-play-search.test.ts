/** Unified Play search: index, ranking, filters, highlight and a large campaign. The DM's own bookkeeping: no game rule is involved. */
import { describe, expect, it } from 'vitest';
import type { DmCampaign, DmData, DmEncounter, DmNote } from '../../types/dm';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { newNote } from '../dm-journal';
import { PLAY_SEARCH_LIMIT, buildPlayIndex, highlight, searchPlay } from '../dm-play-search';
import { getDmPlayIndex, publishDmSearchSource } from '../dm-search-source';
import { buildDmEntities } from '../../components/command-palette/dmIndex';
const NOW = 1_700_000_000_000;
function mk(id: string, kind: DmNote['kind'], title: string, extra: Partial<DmNote> = {}): DmNote {
  return { ...newNote([], { id, kind, now: NOW, title }), ...extra };
}
const encounter = (id: string, extra: Partial<DmEncounter> = {}): DmEncounter => ({
  id, name: `Fight ${id}`, status: 'setup', round: 0, activeId: null, combatants: [], log: [], createdAt: NOW, updatedAt: NOW, ...extra,
});
function campaignWith(patch: Partial<DmCampaign>): DmCampaign {
  return { ...createCampaign(emptyDmData(), { id: 'c1', name: 'T', now: NOW }).campaigns[0], ...patch };
}
function small(): DmCampaign {
  return campaignWith({
    journal: [
      mk('inn', 'location', 'The Gilded Goose', { aliases: ['Goose'], tags: ['tavern'], placeKind: 'inn', parentId: 'town' }),
      mk('town', 'location', 'Gooseberry', {}),
      mk('marta', 'npc', 'Marta Voss', { role: 'Innkeeper', memberships: [{ placeId: 'inn', role: 'owner' }], visibility: 'players' }),
      mk('gus', 'npc', 'Gus', { role: 'Goose herder', placeId: 'town' }),
      mk('quest', 'quest', 'Find the ring', { body: 'It fell under a stool.' }),
      mk('guild', 'faction', 'Thieves guild'),
      mk('s1', 'session', 'Session 1'),
    ],
    encounters: [encounter('e1', { name: 'Goose ambush', placeId: 'inn' })],
    ext: {
      threads: [{ id: 'th', name: 'The goose is cursed', kind: 'secret', description: '', states: ['Hidden', 'Found'], currentState: 'Hidden', dmOnly: true }],
      tables: [{ id: 't1', name: 'Tavern rumours', mode: 'list', rows: [{ text: 'a stolen ring' }] }],
    },
  });
}
const flat = (groups: ReturnType<typeof searchPlay>) => groups.flatMap((g) => g.results.map((r) => r.name));
describe('buildPlayIndex', () => {
  it('has one entry per journal note, encounter, thread and table with role and place text', () => {
    const index = buildPlayIndex(small());
    expect(index.entries).toHaveLength(7 + 1 + 1 + 1);
    const marta = index.entries.find((e) => e.name === 'Marta Voss')!;
    expect(marta.type).toBe('npc');
    expect(marta.placeNames).toEqual(['The Gilded Goose']);
    expect(marta.summary).toBe('Innkeeper · The Gilded Goose');
    expect(index.entries.find((e) => e.name === 'The Gilded Goose')!.summary).toContain('Gooseberry');
  });
  it('returns the cached object until the journal, encounters, threads or tables change', () => {
    const c = small();
    const first = buildPlayIndex(c);
    expect(buildPlayIndex(c)).toBe(first);
    expect(buildPlayIndex({ ...c })).toBe(first);
    expect(buildPlayIndex({ ...c, ext: { ...c.ext, threads: [...(c.ext?.threads ?? [])] } })).not.toBe(first);
    expect(buildPlayIndex({ ...c, journal: [...c.journal] })).not.toBe(first);
  });
});
describe('searchPlay', () => {
  const index = buildPlayIndex(small());
  it('ranks name prefix, then name contains, then alias, tag, role and place text', () => {
    const c = campaignWith({
      journal: [
        mk('a', 'npc', 'Zed', { role: 'Goose keeper' }),
        mk('b', 'npc', 'Old Goose'),
        mk('c', 'npc', 'Goosefeather'),
        mk('d', 'npc', 'Ann', { aliases: ['the goose girl'] }),
        mk('e', 'npc', 'Bea', { body: 'Likes a goose.' }),
      ],
    });
    // Name starts with it, name contains it, alias or role text, then body text.
    expect(flat(searchPlay(buildPlayIndex(c), 'goose'))).toEqual(['Goosefeather', 'Old Goose', 'Ann', 'Zed', 'Bea']);
    expect(flat(searchPlay(index, 'goose'))).toEqual(expect.arrayContaining(['The Gilded Goose', 'Marta Voss', 'Gus', 'Goose ambush']));
  });
  it('matches by alias, tag, role and place name', () => {
    expect(flat(searchPlay(index, 'tavern', { types: ['place'] }))).toEqual(['The Gilded Goose']);
    expect(flat(searchPlay(index, 'innkeeper'))).toEqual(['Marta Voss']);
    expect(flat(searchPlay(index, 'herder'))).toEqual(['Gus']);
    expect(flat(searchPlay(index, 'gilded', { types: ['npc'] }))).toEqual(['Marta Voss']);
  });
  it('requires every word of the query', () => {
    expect(flat(searchPlay(index, 'marta gilded'))).toEqual(['Marta Voss']);
    expect(searchPlay(index, 'marta nothing')).toEqual([]);
  });
  it('finds body text last', () => {
    expect(flat(searchPlay(index, 'stool'))).toEqual(['Find the ring']);
  });
  it('groups by type in a fixed order and filters by type', () => {
    const groups = searchPlay(index, 'goose');
    expect(groups.map((g) => g.type)).toEqual(['place', 'npc', 'thread', 'encounter']);
    expect(searchPlay(index, 'goose', { types: ['npc'] }).map((g) => g.type)).toEqual(['npc']);
  });
  it('ranks recents first among equal matches', () => {
    const c = campaignWith({ journal: [mk('a', 'npc', 'Guard Anna'), mk('b', 'npc', 'Guard Bob'), mk('c', 'npc', 'Guard Cleo')] });
    const idx = buildPlayIndex(c);
    expect(flat(searchPlay(idx, 'guard'))).toEqual(['Guard Anna', 'Guard Bob', 'Guard Cleo']);
    expect(flat(searchPlay(idx, 'guard', { recents: [{ type: 'note', id: 'c' }, { type: 'note', id: 'b' }] }))).toEqual(['Guard Cleo', 'Guard Bob', 'Guard Anna']);
  });
  it('lets a better tier beat a recent', () => {
    const c = campaignWith({ journal: [mk('a', 'npc', 'Old Bob'), mk('b', 'npc', 'Bobby')] });
    expect(flat(searchPlay(buildPlayIndex(c), 'bob', { recents: [{ type: 'note', id: 'a' }] }))).toEqual(['Bobby', 'Old Bob']);
  });
  it('returns only recents that still exist for an empty query', () => {
    const groups = searchPlay(index, '  ', { recents: [{ type: 'note', id: 'gone' }, { type: 'note', id: 'gus' }, { type: 'table', id: 't1' }] });
    expect(flat(groups)).toEqual(['Gus', 'Tavern rumours']);
    expect(searchPlay(index, '')).toEqual([]);
  });
  it('hides DM-only entries on request', () => {
    expect(flat(searchPlay(index, 'goose', { hideDmOnly: true }))).toEqual(['Marta Voss']);
  });
  it('feeds the palette source with the same cached index', () => {
    const data: DmData = { ...emptyDmData(), campaigns: [small()], activeCampaignId: 'c1' };
    publishDmSearchSource(data);
    try {
      expect(getDmPlayIndex()).toBe(getDmPlayIndex());
    } finally {
      publishDmSearchSource(null);
    }
    expect(getDmPlayIndex()).toBeNull();
  });
});
describe('palette index', () => {
  it('indexes encounters, NPC role and place text and keeps the other entries', () => {
    const data: DmData = { ...emptyDmData(), campaigns: [small()], activeCampaignId: 'c1' };
    const entities = buildDmEntities(data);
    const enc = entities.find((e) => e.id === 'dm-encounter-e1')!;
    expect(enc.displayData).toMatchObject({ type: 'dm-entity', entityType: 'encounter', target: 'e1' });
    expect(enc.searchText).toContain('the gilded goose');
    const marta = entities.find((e) => e.id === 'dm-journal-marta')!;
    expect(marta.searchText).toContain('innkeeper');
    expect(marta.searchText).toContain('the gilded goose');
    expect(entities.some((e) => e.id === 'dm-table-t1')).toBe(true);
    expect(entities.some((e) => e.id === 'dm-thread-th')).toBe(true);
  });
});
describe('highlight', () => {
  it('splits text into plain and matching segments, case-insensitively, for every word', () => {
    expect(highlight('The Gilded Goose', 'goose gil')).toEqual([
      { text: 'The ', match: false },
      { text: 'Gil', match: true },
      { text: 'ded ', match: false },
      { text: 'Goose', match: true },
    ]);
  });
  it('merges overlapping matches and returns plain text for no query', () => {
    expect(highlight('aaaa', 'aa')).toEqual([{ text: 'aaaa', match: true }]);
    expect(highlight('abc', '  ')).toEqual([{ text: 'abc', match: false }]);
    expect(highlight('', 'x')).toEqual([]);
  });
  it('never returns markup: angle brackets stay text', () => {
    const segs = highlight('<b>x</b>', 'x');
    expect(segs.map((s) => s.text).join('')).toBe('<b>x</b>');
  });
});
describe('large campaign', () => {
  function large(): DmCampaign {
    const journal: DmNote[] = [];
    for (let i = 0; i < 1500; i++) journal.push(mk(`p${i}`, 'location', `Place ${i} Keep`, { parentId: i === 0 ? undefined : `p${Math.floor((i - 1) / 4)}`, tags: [i % 2 ? 'dark' : 'light'] }));
    for (let i = 0; i < 3000; i++) journal.push(mk(`n${i}`, 'npc', `Keep Warden ${i}`, { role: 'Warden', memberships: [{ placeId: `p${i % 1500}`, role: 'staff' }], body: 'x'.repeat(300) }));
    for (let i = 0; i < 400; i++) journal.push(mk(`q${i}`, 'quest', `Keep Quest ${i}`));
    for (let i = 0; i < 100; i++) journal.push(mk(`f${i}`, 'faction', `Keep Faction ${i}`));
    return campaignWith({
      journal,
      encounters: Array.from({ length: 50 }, (_, i) => encounter(`e${i}`, { name: `Keep Raid ${i}` })),
      ext: {
        threads: Array.from({ length: 100 }, (_, i) => ({ id: `th${i}`, name: `Keep Thread ${i}`, kind: 'secret', description: '', states: ['Hidden', 'Found'], currentState: 'Hidden', dmOnly: true })),
        tables: Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, name: `Keep Table ${i}`, mode: 'list' as const, rows: [{ text: 'row' }] })),
      },
    });
  }
  it('builds once, caches, and caps results', () => {
    const c = large();
    expect(c.journal.length).toBe(5000);
    const index = buildPlayIndex(c);
    expect(index.entries.length).toBe(5000 + 50 + 100 + 40);
    expect(buildPlayIndex(c)).toBe(index);
    const start = Date.now();
    for (let i = 0; i < 20; i++) {
      const groups = searchPlay(index, i % 2 ? 'keep warden' : 'keep');
      const total = groups.reduce((n, g) => n + g.results.length, 0);
      expect(total).toBe(PLAY_SEARCH_LIMIT);
    }
    expect(Date.now() - start).toBeLessThan(2000);
    expect(searchPlay(index, 'keep', { limit: 5 }).reduce((n, g) => n + g.results.length, 0)).toBe(5);
    expect(flat(searchPlay(index, 'keep warden 2999'))).toEqual(['Keep Warden 2999']);
  });
});
