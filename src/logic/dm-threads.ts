/**
 * Story threads, routes and faction presence (campaign pack format 1.1, group 4).
 *
 * A thread is anything the DM follows over time: a secret, an ember, a countdown, a rumour. It has an ordered list of
 * states and one current state. Places, NPCs, encounters, quests, factions and routes link to threads (`threadLinks`),
 * so one thread shows every entry it touches. The app knows no kind of thread: "ember" and "secret" are labels a pack
 * or the DM chooses, with states such as Lit, Failing, Dead or Hidden, Hinted, Found.
 *
 * Everything here is the DM's own homebrew bookkeeping. No game rule is involved.
 *
 * Leaf module: it imports only types, so dm-pack.ts, dm-sanitize.ts and the UI can all use it.
 */
import type {
  DmCampaign,
  DmData,
  DmEncounter,
  DmNote,
  DmPresence,
  DmPresenceKind,
  DmRoute,
  DmThread,
  DmThreadLink,
} from '../types/dm';

/** Every size and count limit of threads, routes and presence. The pack limits, docs and schema quote these numbers. */
export const THREAD_LIMITS = {
  /** Threads and routes in one campaign. */
  threadsMax: 100,
  routesMax: 200,
  /** Thread text. */
  kindMax: 40,
  descriptionMax: 4000,
  /** Ordered states of a thread (at least 2), and the longest state name. */
  statesMin: 2,
  statesMax: 12,
  stateMax: 40,
  /** Changes of state kept in a thread's history. */
  historyMax: 50,
  /** Thread links on one entry, and their text. */
  linksMax: 10,
  linkNoteMax: 300,
  effectMax: 300,
  /** Route text. */
  routeNameMax: 80,
  travelTimeMax: 80,
  travelDaysMax: 365,
  terrainMax: 120,
  routeNotesMax: 2000,
  /** Faction presence: entries per faction and the note of one. */
  presenceMax: 20,
  presenceNoteMax: 300,
  /** Extra places of a quest or encounter, and its timing text. */
  placeIdsMax: 10,
  timingMax: 120,
} as const;

/** The states of a thread that names none. */
export const DEFAULT_THREAD_STATES: readonly string[] = ['Open', 'Resolved'];

export const PRESENCE_KINDS: readonly DmPresenceKind[] = ['headquarters', 'chapterHouse', 'agent', 'mole', 'territory', 'other'];

export const PRESENCE_KIND_INFO: Record<DmPresenceKind, { label: string; description: string }> = {
  headquarters: { label: 'Headquarters', description: 'The main seat of the faction: where its leaders sit and decisions are made.' },
  chapterHouse: { label: 'Chapter house', description: 'A local branch, lodge or house of the faction.' },
  agent: { label: 'Agent', description: 'Someone who openly works for the faction at this place.' },
  mole: { label: 'Mole', description: 'Someone who secretly works for the faction at this place.' },
  territory: { label: 'Territory', description: 'The faction claims, patrols or controls this place without a building of its own.' },
  other: { label: 'Other', description: 'Present in some other way. Use the note to say how.' },
};

// ---------------------------------------------------------------- reading

export const threadsOf = (campaign: Pick<DmCampaign, 'ext'> | undefined): DmThread[] => campaign?.ext?.threads ?? [];
export const routesOf = (campaign: Pick<DmCampaign, 'ext'> | undefined): DmRoute[] => campaign?.ext?.routes ?? [];

/** The places of a quest or encounter: `placeId` first, then `placeIds`, without repeats. */
export function allPlaceIds(entry: { placeId?: string; placeIds?: readonly string[] }): string[] {
  const out: string[] = [];
  for (const id of [entry.placeId, ...(entry.placeIds ?? [])]) if (id !== undefined && id !== '' && !out.includes(id)) out.push(id);
  return out;
}

/** The route's own name, or "From to To" from the place titles when it has none. */
export function routeLabel(route: DmRoute, journal: readonly DmNote[]): string {
  if (route.name) return route.name;
  const title = (id: string) => journal.find((n) => n.id === id)?.title ?? 'unknown place';
  return `${title(route.fromId)} to ${title(route.toId)}`;
}

/** Routes that start or end at a place, each with the place at its other end (undefined when that place is gone). */
export function routesOfPlace(campaign: Pick<DmCampaign, 'ext' | 'journal'>, placeId: string): { route: DmRoute; other: DmNote | undefined }[] {
  return routesOf(campaign).flatMap((route) => {
    if (route.fromId !== placeId && route.toId !== placeId) return [];
    const otherId = route.fromId === placeId ? route.toId : route.fromId;
    return [{ route, other: campaign.journal.find((n) => n.id === otherId && n.kind === 'location') }];
  });
}

/** Factions that are present at a place, with how. A faction whose entry is not a faction is ignored. */
export function factionsHere(journal: readonly DmNote[], place: DmNote): { faction: DmNote; presence: DmPresence; npc: DmNote | undefined }[] {
  if (place.kind !== 'location') return [];
  return journal.flatMap((faction) =>
    faction.kind !== 'faction'
      ? []
      : (faction.presence ?? [])
          .filter((p) => p.placeId === place.id)
          .map((presence) => ({ faction, presence, npc: presence.npcId ? journal.find((n) => n.id === presence.npcId && n.kind === 'npc') : undefined })),
  );
}

/** What links to a thread, for its panel. */
export type ThreadTargetType = 'place' | 'npc' | 'quest' | 'faction' | 'encounter' | 'route';
export interface ThreadTarget {
  type: ThreadTargetType;
  id: string;
}
export interface LinkedEntity extends ThreadTarget {
  title: string;
  link: DmThreadLink;
}

const NOTE_TARGET: Partial<Record<DmNote['kind'], ThreadTargetType>> = { location: 'place', npc: 'npc', quest: 'quest', faction: 'faction' };

/** Entries that can link to a thread. */
export const canLinkThread = (note: DmNote): boolean => NOTE_TARGET[note.kind] !== undefined;

/** Every entry linked to a thread: places, NPCs, quests, factions, encounters and routes, in that order. */
export function linkedEntities(campaign: DmCampaign, threadId: string): LinkedEntity[] {
  const out: LinkedEntity[] = [];
  const order: ThreadTargetType[] = ['place', 'npc', 'quest', 'faction'];
  for (const type of order) {
    for (const n of campaign.journal) {
      if (NOTE_TARGET[n.kind] !== type) continue;
      for (const link of n.threadLinks ?? []) if (link.threadId === threadId) out.push({ type, id: n.id, title: n.title, link });
    }
  }
  for (const e of campaign.encounters) {
    for (const link of e.threadLinks ?? []) if (link.threadId === threadId) out.push({ type: 'encounter', id: e.id, title: e.name, link });
  }
  for (const r of routesOf(campaign)) {
    for (const link of r.threadLinks ?? []) if (link.threadId === threadId) out.push({ type: 'route', id: r.id, title: routeLabel(r, campaign.journal), link });
  }
  return out;
}

/** The threads an entry links to, each with its current state. A link to a thread that no longer exists is left out. */
export function threadsOfEntry(
  campaign: Pick<DmCampaign, 'ext'>,
  links: readonly DmThreadLink[] | undefined,
): { thread: DmThread; link: DmThreadLink }[] {
  const threads = threadsOf(campaign);
  return (links ?? []).flatMap((link) => {
    const thread = threads.find((t) => t.id === link.threadId);
    return thread ? [{ thread, link }] : [];
  });
}

// ---------------------------------------------------------------- text

const oneLine = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** State names: single line, trimmed, repeats dropped (case ignored), at most `statesMax`. Fewer than two gives the defaults. */
export function cleanStates(list: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const s = oneLine(raw.replace(/[[\]<>]/g, ' '), THREAD_LIMITS.stateMax);
    if (s === '' || out.some((x) => x.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length >= THREAD_LIMITS.statesMax) break;
  }
  return out.length >= THREAD_LIMITS.statesMin ? out : [...DEFAULT_THREAD_STATES];
}

/** The state to show: `current` when it is one of the states, otherwise the first state. */
export function validState(states: readonly string[], current: string | undefined): string {
  return current !== undefined && states.includes(current) ? current : (states[0] ?? DEFAULT_THREAD_STATES[0]);
}

/** A new thread with the default states. */
export function newThread(id: string, name = 'New thread'): DmThread {
  return { id, name, kind: 'thread', description: '', states: [...DEFAULT_THREAD_STATES], currentState: DEFAULT_THREAD_STATES[0], dmOnly: true };
}

/** Where a state sits in the thread's order, as "2 of 3" (for the tooltip). */
export const stateStep = (thread: DmThread): string => `${Math.max(0, thread.states.indexOf(thread.currentState)) + 1} of ${thread.states.length}`;

// ---------------------------------------------------------------- edits

function mapExt(data: DmData, campaignId: string, now: number, fn: (c: DmCampaign) => Partial<NonNullable<DmCampaign['ext']>> & { journal?: DmNote[]; encounters?: DmEncounter[] }): DmData {
  return {
    ...data,
    campaigns: data.campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const { journal, encounters, ...extPatch } = fn(c);
      const ext = { ...(c.ext ?? {}), ...extPatch };
      for (const k of Object.keys(ext) as (keyof typeof ext)[]) if (Array.isArray(ext[k]) && (ext[k] as unknown[]).length === 0) delete ext[k];
      const { ext: _old, ...rest } = c;
      void _old;
      return { ...rest, ...(journal ? { journal } : {}), ...(encounters ? { encounters } : {}), ...(Object.keys(ext).length > 0 ? { ext } : {}), updatedAt: now };
    }),
  };
}

/** Make the thread valid: text cut, states cleaned, the current state one of them, history capped. */
export function cleanThread(t: DmThread): DmThread {
  const states = cleanStates(t.states);
  const history = (t.history ?? []).slice(-THREAD_LIMITS.historyMax);
  const { history: _h, ...rest } = t;
  void _h;
  return {
    ...rest,
    name: oneLine(t.name, 100) || 'Thread',
    kind: oneLine(t.kind, THREAD_LIMITS.kindMax) || 'thread',
    description: t.description.slice(0, THREAD_LIMITS.descriptionMax),
    states,
    currentState: validState(states, t.currentState),
    dmOnly: t.dmOnly !== false,
    ...(history.length > 0 ? { history } : {}),
  };
}

/** Add a thread or replace the one with the same id. A new thread past the cap is ignored. */
export function saveThread(data: DmData, campaignId: string, thread: DmThread, now: number): DmData {
  const cleaned = cleanThread(thread);
  return mapExt(data, campaignId, now, (c) => {
    const list = threadsOf(c);
    const next = list.some((t) => t.id === cleaned.id) ? list.map((t) => (t.id === cleaned.id ? cleaned : t)) : list.length >= THREAD_LIMITS.threadsMax ? list : [...list, cleaned];
    return { threads: next };
  });
}

/** Add a route or replace the one with the same id. A new route past the cap, or one that starts and ends at the same place, is ignored. */
export function saveRoute(data: DmData, campaignId: string, route: DmRoute, now: number): DmData {
  if (route.fromId === route.toId) return data;
  return mapExt(data, campaignId, now, (c) => {
    const list = routesOf(c);
    return { routes: list.some((r) => r.id === route.id) ? list.map((r) => (r.id === route.id ? route : r)) : list.length >= THREAD_LIMITS.routesMax ? list : [...list, route] };
  });
}

/**
 * Move a thread to another of its states and note the change with the time (kept in the thread's history, capped).
 * Does nothing when the state is not one of the thread's states or is the current one.
 */
export function setThreadState(data: DmData, campaignId: string, threadId: string, state: string, now: number): DmData {
  const current = threadsOf(data.campaigns.find((c) => c.id === campaignId)).find((t) => t.id === threadId);
  if (!current || !current.states.includes(state) || current.currentState === state) return data;
  return mapExt(data, campaignId, now, (c) => ({
    threads: threadsOf(c).map((t) => {
      if (t.id !== threadId || !t.states.includes(state) || t.currentState === state) return t;
      return { ...t, currentState: state, history: [...(t.history ?? []), { at: now, from: t.currentState, to: state }].slice(-THREAD_LIMITS.historyMax) };
    }),
  }));
}

/** Undo the last change of state: the thread goes back to the state it left and the history line is removed. */
export function undoThreadState(data: DmData, campaignId: string, threadId: string, now: number): DmData {
  const current = threadsOf(data.campaigns.find((c) => c.id === campaignId)).find((t) => t.id === threadId);
  if (!current?.history?.length) return data;
  return mapExt(data, campaignId, now, (c) => ({
    threads: threadsOf(c).map((t) => {
      const last = t.history?.[t.history.length - 1];
      if (t.id !== threadId || !last) return t;
      const history = (t.history ?? []).slice(0, -1);
      const { history: _h, ...rest } = t;
      void _h;
      return { ...rest, currentState: t.states.includes(last.from) ? last.from : t.currentState, ...(history.length > 0 ? { history } : {}) };
    }),
  }));
}

const withoutLink = (links: readonly DmThreadLink[] | undefined, threadId: string): DmThreadLink[] =>
  (links ?? []).filter((l) => l.threadId !== threadId);

function stripLinks<T extends { threadLinks?: DmThreadLink[] }>(item: T, threadId: string): T {
  if (!item.threadLinks?.some((l) => l.threadId === threadId)) return item;
  const kept = withoutLink(item.threadLinks, threadId);
  const { threadLinks: _l, ...rest } = item;
  void _l;
  return (kept.length > 0 ? { ...rest, threadLinks: kept } : rest) as T;
}

/** Delete a thread and every link to it (on places, NPCs, quests, factions, encounters and routes). */
export function deleteThread(data: DmData, campaignId: string, threadId: string, now: number): DmData {
  return mapExt(data, campaignId, now, (c) => ({
    threads: threadsOf(c).filter((t) => t.id !== threadId),
    routes: routesOf(c).map((r) => stripLinks(r, threadId)),
    journal: c.journal.map((n) => stripLinks(n, threadId)),
    encounters: c.encounters.map((e) => stripLinks(e, threadId)),
  }));
}

/**
 * Link an entry to a thread, or change the note and effect of an existing link. Text is cut to its limits; an entry holds
 * at most `linksMax` links. Does nothing for an entry or thread that does not exist.
 */
export function setThreadLink(data: DmData, campaignId: string, target: ThreadTarget, link: DmThreadLink, now: number): DmData {
  const note = link.note ? oneLine(link.note, THREAD_LIMITS.linkNoteMax) : '';
  const effect = link.effect ? oneLine(link.effect, THREAD_LIMITS.effectMax) : '';
  const clean: DmThreadLink = { threadId: link.threadId, ...(note !== '' ? { note } : {}), ...(effect !== '' ? { effect } : {}) };
  const put = <T extends { threadLinks?: DmThreadLink[] }>(item: T): T => {
    const links = item.threadLinks ?? [];
    const next = links.some((l) => l.threadId === clean.threadId)
      ? links.map((l) => (l.threadId === clean.threadId ? clean : l))
      : links.length >= THREAD_LIMITS.linksMax
        ? links
        : [...links, clean];
    return { ...item, threadLinks: next };
  };
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  if (!campaign || !threadsOf(campaign).some((t) => t.id === clean.threadId)) return data;
  return mapExt(data, campaignId, now, (c) => ({
    ...(target.type === 'route' ? { routes: routesOf(c).map((r) => (r.id === target.id ? put(r) : r)) } : {}),
    ...(target.type === 'encounter' ? { encounters: c.encounters.map((e) => (e.id === target.id ? put(e) : e)) } : {}),
    ...(target.type !== 'route' && target.type !== 'encounter' ? { journal: c.journal.map((n) => (n.id === target.id && canLinkThread(n) ? put(n) : n)) } : {}),
  }));
}

/** Remove one entry's link to a thread. */
export function removeThreadLink(data: DmData, campaignId: string, target: ThreadTarget, threadId: string, now: number): DmData {
  return mapExt(data, campaignId, now, (c) => ({
    ...(target.type === 'route' ? { routes: routesOf(c).map((r) => (r.id === target.id ? stripLinks(r, threadId) : r)) } : {}),
    ...(target.type === 'encounter' ? { encounters: c.encounters.map((e) => (e.id === target.id ? stripLinks(e, threadId) : e)) } : {}),
    ...(target.type !== 'route' && target.type !== 'encounter' ? { journal: c.journal.map((n) => (n.id === target.id ? stripLinks(n, threadId) : n)) } : {}),
  }));
}

/** Text of a thread for search: its name, kind, description, states and the current state. */
export function threadSearchText(t: DmThread): string {
  return [t.name, t.kind, t.description, t.currentState, ...t.states].join(' ');
}
