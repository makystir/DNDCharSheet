/**
 * What the Play page shows for the current scene and for each card: the place with its neighbours (parent, siblings,
 * children, routes), the people, menu, tables, encounters, quests, factions and threads that belong to it. All of it is
 * derived from the journal and the campaign extras, so nothing is stored twice. This is the DM's own bookkeeping and
 * involves no game rule. Ids that no longer resolve (a deleted note) are ignored, and a cyclic or missing `parentId`
 * ends the walk instead of looping.
 */
import type {
  DmCampaign,
  DmCombatant,
  DmEncounter,
  DmMembershipRole,
  DmMenu,
  DmNote,
  DmPlayRef,
  DmPresence,
  DmRoomTemplate,
  DmRoute,
  DmTable,
  DmThread,
} from '../types/dm';
import { peopleHere, placesOfNpc, type NpcPlace, type PlaceMember } from './dm-journal';
import { tablesOf, tablesOfPlace } from './dm-tables';
import { allPlaceIds, factionsHere, linkedEntities, routesOfPlace, threadsOf, type LinkedEntity } from './dm-threads';
import { visibilityOf } from './dm-visibility';
/** The order the people of a place are grouped in. */
export const PLAY_ROLE_ORDER: readonly DmMembershipRole[] = ['owner', 'staff', 'lodger', 'regular', 'tender', 'family', 'buriedHere', 'member', 'other'];
export interface PlaySceneOptions {
  /** Leave out everything marked DM only (the default for an entry without a visibility). */
  hideDmOnly: boolean;
}
export interface PlayRouteItem {
  route: DmRoute;
  /** The place at the other end, or undefined when it is gone or hidden. */
  other: DmNote | undefined;
  travelTime: string;
}
export interface PlayRoleGroup {
  role: DmMembershipRole;
  people: PlaceMember[];
}
export interface PlayFactionItem {
  faction: DmNote;
  presence: DmPresence;
  npc: DmNote | undefined;
}
export interface PlaySceneContext {
  place: DmNote;
  /** Root first, ending with the place itself. */
  breadcrumb: DmNote[];
  parent: DmNote | undefined;
  siblings: DmNote[];
  children: DmNote[];
  routes: PlayRouteItem[];
  /** Only the roles that have people, in `PLAY_ROLE_ORDER`. */
  people: PlayRoleGroup[];
  menu: DmMenu | undefined;
  tables: DmTable[];
  /** Encounters whose `placeId` or `placeIds` name the place. */
  encounters: DmEncounter[];
  quests: DmNote[];
  factions: PlayFactionItem[];
  threads: DmThread[];
  /** The room template without the DM reality text when DM-only entries are hidden. */
  roomTemplate: DmRoomTemplate | undefined;
  /** The place's DM-only reality text (shown collapsed). Empty while DM-only entries are hidden. */
  dmOnlySecrets: string[];
}
const byTitle = (a: DmNote, b: DmNote): number => a.title.localeCompare(b.title);
const isPlace = (n: DmNote | undefined): n is DmNote => n !== undefined && n.kind === 'location';
/** True when an entry may be shown: it is not DM only, or DM-only entries are not hidden. */
function shown(entry: { visibility?: DmNote['visibility'] }, hideDmOnly: boolean): boolean {
  return !hideDmOnly || visibilityOf(entry) !== 'dm';
}
/** The place's ancestors, nearest last. Stops at a missing parent and at a cycle. */
function ancestorsOf(journal: readonly DmNote[], place: DmNote): DmNote[] {
  const seen = new Set<string>([place.id]);
  const out: DmNote[] = [];
  let current: DmNote | undefined = place;
  while (current?.parentId !== undefined) {
    const parent: DmNote | undefined = journal.find((n) => n.id === current?.parentId && n.kind === 'location');
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    out.unshift(parent);
    current = parent;
  }
  return out;
}
/** Everything the scene panel shows for a place, or undefined when the id is not a place of the campaign. */
export function sceneContext(campaign: Pick<DmCampaign, 'journal' | 'encounters' | 'ext'>, placeId: string, opts: PlaySceneOptions): PlaySceneContext | undefined {
  const { journal } = campaign;
  const place = journal.find((n) => n.id === placeId);
  if (!isPlace(place)) return undefined;
  const hide = opts.hideDmOnly;
  const ancestors = ancestorsOf(journal, place);
  const parentNote = ancestors[ancestors.length - 1];
  const parent = parentNote && shown(parentNote, hide) ? parentNote : undefined;
  const places = journal.filter((n) => n.kind === 'location' && n.id !== place.id && shown(n, hide));
  const siblings = places.filter((n) => n.parentId === place.parentId).sort(byTitle);
  const children = places.filter((n) => n.parentId === place.id).sort(byTitle);
  const routes = routesOfPlace(campaign, place.id)
    .filter(({ other }) => other === undefined || shown(other, hide))
    .map(({ route, other }) => ({ route, other, travelTime: route.travelTime ?? '' }));
  const roleGroups = new Map<DmMembershipRole, PlaceMember[]>();
  for (const member of peopleHere(journal, place)) {
    if (!shown(member.npc, hide)) continue;
    const list = roleGroups.get(member.membership.role) ?? [];
    list.push(member);
    roleGroups.set(member.membership.role, list);
  }
  const people = PLAY_ROLE_ORDER.flatMap((role) => {
    const list = roleGroups.get(role);
    return list ? [{ role, people: list }] : [];
  });
  const encounters = campaign.encounters.filter((e) => allPlaceIds(e).includes(place.id) && shown(e, hide));
  const quests = journal.filter((n) => n.kind === 'quest' && allPlaceIds(n).includes(place.id) && shown(n, hide)).sort(byTitle);
  const factions = factionsHere(journal, place).filter(({ faction }) => shown(faction, hide));
  const allThreads = threadsOf(campaign);
  const threads = (place.threadLinks ?? []).flatMap((link) => {
    const thread = allThreads.find((t) => t.id === link.threadId);
    return thread && (!hide || !thread.dmOnly) ? [thread] : [];
  });
  const { dmReality, ...openTemplate } = place.roomTemplate ?? {};
  const template: DmRoomTemplate = hide ? openTemplate : (place.roomTemplate ?? {});
  const secrets = !hide && dmReality && dmReality.trim() !== '' ? [dmReality] : [];
  return {
    place,
    breadcrumb: [...ancestors, place],
    parent,
    siblings,
    children,
    routes,
    people,
    menu: place.menu,
    tables: tablesOfPlace(tablesOf(campaign), place),
    encounters,
    quests,
    factions,
    threads,
    roomTemplate: Object.keys(template).length > 0 ? template : undefined,
    dmOnlySecrets: secrets,
  };
}
// ---------------------------------------------------------------- cards
export type PlayCardData =
  | { type: 'npc'; note: DmNote; role: string; statBlockKey: string | undefined; places: NpcPlace[]; threads: DmThread[] }
  | { type: 'place'; note: DmNote; breadcrumb: DmNote[]; children: DmNote[]; threads: DmThread[] }
  | { type: 'quest'; note: DmNote; giver: DmNote | undefined; places: DmNote[]; threads: DmThread[] }
  | { type: 'faction'; note: DmNote; leader: DmNote | undefined; presence: { place: DmNote | undefined; presence: DmPresence; npc: DmNote | undefined }[]; threads: DmThread[] }
  | { type: 'note'; note: DmNote }
  | { type: 'encounter'; encounter: DmEncounter; combatants: DmCombatant[]; places: DmNote[]; threads: DmThread[] }
  | { type: 'thread'; thread: DmThread; linked: LinkedEntity[] }
  | { type: 'table'; table: DmTable; place: DmNote | undefined };
function threadsOfLinks(campaign: Pick<DmCampaign, 'ext'>, links: readonly { threadId: string }[] | undefined, hide: boolean): DmThread[] {
  const all = threadsOf(campaign);
  return (links ?? []).flatMap((l) => {
    const t = all.find((x) => x.id === l.threadId);
    return t && (!hide || !t.dmOnly) ? [t] : [];
  });
}
/** What a card shows, or undefined when the entry no longer exists (or is hidden as DM only). */
export function cardData(campaign: DmCampaign, ref: DmPlayRef, opts: PlaySceneOptions = { hideDmOnly: false }): PlayCardData | undefined {
  const hide = opts.hideDmOnly;
  const { journal } = campaign;
  const placeOf = (id: string | undefined): DmNote | undefined => journal.find((n) => n.id === id && n.kind === 'location');
  const placesOf = (ids: readonly string[]): DmNote[] => ids.flatMap((id) => { const p = placeOf(id); return p && shown(p, hide) ? [p] : []; });
  if (ref.type === 'note') {
    const note = journal.find((n) => n.id === ref.id);
    if (!note || !shown(note, hide)) return undefined;
    const threads = threadsOfLinks(campaign, note.threadLinks, hide);
    switch (note.kind) {
      case 'npc':
        return { type: 'npc', note, role: note.role ?? '', statBlockKey: note.statBlockKey, places: placesOfNpc(journal, note).filter((p) => shown(p.place, hide)), threads };
      case 'location':
        return {
          type: 'place',
          note,
          breadcrumb: [...ancestorsOf(journal, note), note],
          children: journal.filter((n) => n.kind === 'location' && n.parentId === note.id && shown(n, hide)).sort(byTitle),
          threads,
        };
      case 'quest': {
        const giver = journal.find((n) => n.id === note.giverId && n.kind === 'npc');
        return { type: 'quest', note, giver: giver && shown(giver, hide) ? giver : undefined, places: placesOf(allPlaceIds(note)), threads };
      }
      case 'faction': {
        const leader = journal.find((n) => n.id === note.leaderId && n.kind === 'npc');
        return {
          type: 'faction',
          note,
          leader: leader && shown(leader, hide) ? leader : undefined,
          presence: (note.presence ?? []).map((presence) => {
            const place = placeOf(presence.placeId);
            const npc = presence.npcId ? journal.find((n) => n.id === presence.npcId && n.kind === 'npc') : undefined;
            return { place: place && shown(place, hide) ? place : undefined, presence, npc: npc && shown(npc, hide) ? npc : undefined };
          }),
          threads,
        };
      }
      default:
        return { type: 'note', note };
    }
  }
  if (ref.type === 'encounter') {
    const encounter = campaign.encounters.find((e) => e.id === ref.id);
    if (!encounter || !shown(encounter, hide)) return undefined;
    return { type: 'encounter', encounter, combatants: encounter.combatants, places: placesOf(allPlaceIds(encounter)), threads: threadsOfLinks(campaign, encounter.threadLinks, hide) };
  }
  if (ref.type === 'thread') {
    const thread = threadsOf(campaign).find((t) => t.id === ref.id);
    if (!thread || (hide && thread.dmOnly)) return undefined;
    return { type: 'thread', thread, linked: linkedEntities(campaign, thread.id) };
  }
  const table = tablesOf(campaign).find((t) => t.id === ref.id);
  if (!table) return undefined;
  const place = placeOf(table.placeId) ?? journal.find((n) => n.kind === 'location' && (n.tableIds ?? []).includes(table.id));
  return { type: 'table', table, place: place && shown(place, hide) ? place : undefined };
}

/** A place or NPC note without its DM reality text (shown collapsed on its own), plus that text unless DM-only entries are hidden. */
export function openFacts(note: DmNote, hideDmOnly: boolean): { note: DmNote; secrets: string[] } {
  const { dmReality, ...rest } = note.roomTemplate ?? {};
  const secrets = !hideDmOnly && dmReality && dmReality.trim() !== '' ? [dmReality] : [];
  return { note: { ...note, roomTemplate: Object.keys(rest).length > 0 ? rest : undefined }, secrets };
}
