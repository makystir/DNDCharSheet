/** Play scene context and card data. The DM's own bookkeeping: no game rule is involved. */
import { describe, expect, it } from 'vitest';
import type { DmCampaign, DmEncounter, DmNote, DmThread } from '../../types/dm';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { newNote } from '../dm-journal';
import { cardData, sceneContext } from '../dm-play-scene';
const NOW = 1_700_000_000_000;
const show = { hideDmOnly: false };
const hide = { hideDmOnly: true };
function mk(id: string, kind: DmNote['kind'], title: string, extra: Partial<DmNote> = {}): DmNote {
  return { ...newNote([], { id, kind, now: NOW, title }), ...extra };
}
const thread = (id: string, dmOnly: boolean): DmThread => ({ id, name: `Thread ${id}`, kind: 'secret', description: '', states: ['Hidden', 'Found'], currentState: 'Hidden', dmOnly });
const encounter = (id: string, extra: Partial<DmEncounter> = {}): DmEncounter => ({
  id, name: `Fight ${id}`, status: 'setup', round: 0, activeId: null, combatants: [], log: [], createdAt: NOW, updatedAt: NOW, ...extra,
});
/** realm > region > town > inn, with a cellar next to the inn and a market sibling of the inn. */
function fixture(): DmCampaign {
  const journal: DmNote[] = [
    mk('realm', 'location', 'Realm', { placeKind: 'realm' }),
    mk('region', 'location', 'Region', { parentId: 'realm' }),
    mk('town', 'location', 'Town', { parentId: 'region' }),
    mk('inn', 'location', 'Inn', {
      parentId: 'town',
      tableIds: ['t1'],
      menu: { sections: [{ items: [{ name: 'Ale', kind: 'good' }] }] },
      roomTemplate: { readAloud: 'Smoke.', dmReality: 'The cellar hides a door.' },
      threadLinks: [{ threadId: 'th1' }, { threadId: 'th2' }],
      visibility: 'players',
    }),
    mk('market', 'location', 'Market', { parentId: 'town', visibility: 'players' }),
    mk('cellar', 'location', 'Cellar', { parentId: 'inn' }),
    mk('smithy', 'location', 'Smithy', { parentId: 'town' }),
    mk('marta', 'npc', 'Marta', { role: 'Innkeeper', visibility: 'players', memberships: [{ placeId: 'inn', role: 'owner' }] }),
    mk('ben', 'npc', 'Ben', { memberships: [{ placeId: 'inn', role: 'staff' }] }),
    mk('zed', 'npc', 'Zed', { placeId: 'inn', role: 'Drunk', visibility: 'players' }),
    mk('ann', 'npc', 'Ann', { memberships: [{ placeId: 'inn', role: 'lodger' }], visibility: 'players' }),
    mk('quest', 'quest', 'Lost ring', { placeId: 'market', placeIds: ['inn'], giverId: 'marta', visibility: 'players' }),
    mk('guild', 'faction', 'Guild', { leaderId: 'marta', presence: [{ placeId: 'inn', kind: 'agent', npcId: 'ben' }], visibility: 'players' }),
  ];
  const base = createCampaign(emptyDmData(), { id: 'c1', name: 'T', now: NOW }).campaigns[0];
  return {
    ...base,
    journal,
    encounters: [encounter('e1', { placeId: 'inn', visibility: 'players' }), encounter('e2', { placeIds: ['inn'] }), encounter('e3', { placeId: 'market' })],
    ext: {
      threads: [thread('th1', false), thread('th2', true)],
      tables: [{ id: 't1', name: 'Rumours', mode: 'list', rows: [{ text: 'a', weight: 1 }] }, { id: 't2', name: 'Orphan', mode: 'list', placeId: 'inn', rows: [{ text: 'b', weight: 1 }] }],
      routes: [
        { id: 'r1', fromId: 'inn', toId: 'smithy', travelTime: '5 minutes' },
        { id: 'r2', fromId: 'market', toId: 'inn' },
        { id: 'r3', fromId: 'inn', toId: 'deleted' },
      ],
    },
  };
}
const names = (list: readonly DmNote[]) => list.map((n) => n.title);
describe('sceneContext', () => {
  it('returns undefined for a missing id or a note that is not a place', () => {
    expect(sceneContext(fixture(), 'nope', show)).toBeUndefined();
    expect(sceneContext(fixture(), 'marta', show)).toBeUndefined();
  });
  it('gives the breadcrumb root first, parent, siblings without self, and children', () => {
    const ctx = sceneContext(fixture(), 'inn', show)!;
    expect(names(ctx.breadcrumb)).toEqual(['Realm', 'Region', 'Town', 'Inn']);
    expect(ctx.parent?.id).toBe('town');
    expect(names(ctx.siblings)).toEqual(['Market', 'Smithy']);
    expect(names(ctx.children)).toEqual(['Cellar']);
    expect(names(sceneContext(fixture(), 'realm', show)!.breadcrumb)).toEqual(['Realm']);
    expect(sceneContext(fixture(), 'realm', show)!.parent).toBeUndefined();
  });
  it('groups people by role in the fixed order, including a plain placeId as other', () => {
    const ctx = sceneContext(fixture(), 'inn', show)!;
    expect(ctx.people.map((g) => g.role)).toEqual(['owner', 'staff', 'lodger', 'other']);
    expect(ctx.people[3].people.map((p) => p.npc.title)).toEqual(['Zed']);
  });
  it('lists routes to and from the place with travel time, and keeps a route to a deleted place', () => {
    const ctx = sceneContext(fixture(), 'inn', show)!;
    expect(ctx.routes.map((r) => [r.route.id, r.other?.title, r.travelTime])).toEqual([
      ['r1', 'Smithy', '5 minutes'],
      ['r2', 'Market', ''],
      ['r3', undefined, ''],
    ]);
  });
  it('returns menu, tables, encounters, quests, factions and threads', () => {
    const ctx = sceneContext(fixture(), 'inn', show)!;
    expect(ctx.menu?.sections[0].items[0].name).toBe('Ale');
    expect(ctx.tables.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(ctx.encounters.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(names(ctx.quests)).toEqual(['Lost ring']);
    expect(ctx.factions.map((f) => [f.faction.title, f.npc?.title])).toEqual([['Guild', 'Ben']]);
    expect(ctx.threads.map((t) => t.id)).toEqual(['th1', 'th2']);
    expect(ctx.dmOnlySecrets).toEqual(['The cellar hides a door.']);
    expect(ctx.roomTemplate?.dmReality).toBe('The cellar hides a door.');
  });
  it('hide DM-only removes DM-only people, encounters, threads and the DM reality text', () => {
    const ctx = sceneContext(fixture(), 'inn', hide)!;
    expect(ctx.people.flatMap((g) => g.people.map((p) => p.npc.title))).toEqual(['Marta', 'Ann', 'Zed']);
    expect(ctx.people.map((g) => g.role)).toEqual(['owner', 'lodger', 'other']);
    expect(ctx.encounters.map((e) => e.id)).toEqual(['e1']);
    expect(ctx.threads.map((t) => t.id)).toEqual(['th1']);
    expect(ctx.dmOnlySecrets).toEqual([]);
    expect(ctx.roomTemplate).toEqual({ readAloud: 'Smoke.' });
    expect(names(ctx.siblings)).toEqual(['Market']);
    expect(names(ctx.children)).toEqual([]);
    expect(ctx.routes.map((r) => r.route.id)).toEqual(['r2', 'r3']);
    expect(ctx.factions).toHaveLength(1);
  });
  it('terminates on a cyclic or missing parentId', () => {
    const c = fixture();
    c.journal = [mk('a', 'location', 'A', { parentId: 'b' }), mk('b', 'location', 'B', { parentId: 'a' }), mk('c', 'location', 'C', { parentId: 'gone' }), mk('s', 'location', 'Self', { parentId: 's' })];
    expect(names(sceneContext(c, 'a', show)!.breadcrumb)).toEqual(['B', 'A']);
    expect(names(sceneContext(c, 'c', show)!.breadcrumb)).toEqual(['C']);
    expect(sceneContext(c, 'c', show)!.parent).toBeUndefined();
    expect(names(sceneContext(c, 's', show)!.breadcrumb)).toEqual(['Self']);
  });
  it('ignores deleted ids in links, memberships, threads and tables', () => {
    const c = fixture();
    c.journal = c.journal.map((n) => (n.id === 'inn' ? { ...n, tableIds: ['gone'], threadLinks: [{ threadId: 'gone' }] } : n.id === 'marta' ? { ...n, memberships: [{ placeId: 'gone', role: 'owner' as const }] } : n));
    const ctx = sceneContext(c, 'inn', show)!;
    expect(ctx.tables.map((t) => t.id)).toEqual(['t2']);
    expect(ctx.threads).toEqual([]);
    expect(ctx.people.flatMap((g) => g.people.map((p) => p.npc.title))).not.toContain('Marta');
  });
});
describe('cardData', () => {
  it('builds an NPC card with places and stat block key', () => {
    const c = fixture();
    c.journal = c.journal.map((n) => (n.id === 'marta' ? { ...n, statBlockKey: 'npc:commoner' } : n));
    const card = cardData(c, { type: 'note', id: 'marta' });
    expect(card?.type).toBe('npc');
    if (card?.type !== 'npc') return;
    expect(card.role).toBe('Innkeeper');
    expect(card.statBlockKey).toBe('npc:commoner');
    expect(card.places.map((p) => [p.place.title, p.membership.role])).toEqual([['Inn', 'owner']]);
  });
  it('builds quest, faction and place cards', () => {
    const c = fixture();
    const quest = cardData(c, { type: 'note', id: 'quest' });
    expect(quest?.type === 'quest' && [quest.giver?.title, names(quest.places), quest.note.status]).toEqual(['Marta', ['Market', 'Inn'], 'open']);
    const faction = cardData(c, { type: 'note', id: 'guild' });
    expect(faction?.type === 'faction' && [faction.leader?.title, faction.presence[0].place?.title, faction.presence[0].npc?.title]).toEqual(['Marta', 'Inn', 'Ben']);
    const place = cardData(c, { type: 'note', id: 'inn' });
    expect(place?.type === 'place' && [names(place.breadcrumb), names(place.children), place.threads.length]).toEqual([['Realm', 'Region', 'Town', 'Inn'], ['Cellar'], 2]);
  });
  it('builds thread, encounter and table cards', () => {
    const c = fixture();
    const th = cardData(c, { type: 'thread', id: 'th1' });
    expect(th?.type === 'thread' && th.linked.map((l) => l.id)).toEqual(['inn']);
    const enc = cardData(c, { type: 'encounter', id: 'e2' });
    expect(enc?.type === 'encounter' && names(enc.places)).toEqual(['Inn']);
    const table = cardData(c, { type: 'table', id: 't1' });
    expect(table?.type === 'table' && table.place?.title).toBe('Inn');
  });
  it('returns undefined for deleted ids and DM-only entries when hidden', () => {
    const c = fixture();
    expect(cardData(c, { type: 'note', id: 'gone' })).toBeUndefined();
    expect(cardData(c, { type: 'encounter', id: 'gone' })).toBeUndefined();
    expect(cardData(c, { type: 'thread', id: 'gone' })).toBeUndefined();
    expect(cardData(c, { type: 'table', id: 'gone' })).toBeUndefined();
    expect(cardData(c, { type: 'note', id: 'ben' }, hide)).toBeUndefined();
    expect(cardData(c, { type: 'note', id: 'ben' }, show)?.type).toBe('npc');
    expect(cardData(c, { type: 'thread', id: 'th2' }, hide)).toBeUndefined();
  });
});
