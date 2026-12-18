/**
 * One search over everything the Play page can open: journal entries (places, NPCs, quests, factions, notes),
 * encounters, story threads and tables. The index is built once per journal and cached, so typing never rebuilds it.
 * Results are plain data; `highlight` returns text segments, never HTML, so imported text stays text.
 * The DM's own bookkeeping: no game rule is involved.
 */
import type { DmCampaign, DmNote, DmPlayRef } from '../types/dm';
import { membershipsOf } from './dm-journal';
import { placeKindLabel } from './dm-pack';
import { tablesOf } from './dm-tables';
import { threadsOf } from './dm-threads';
import { visibilityOf } from './dm-visibility';
export type PlayEntryType = 'place' | 'npc' | 'quest' | 'faction' | 'thread' | 'encounter' | 'table' | 'note';
/** Result groups in display order. */
export const PLAY_ENTRY_TYPES: readonly PlayEntryType[] = ['place', 'npc', 'quest', 'faction', 'thread', 'encounter', 'table', 'note'];
export const PLAY_TYPE_LABEL: Record<PlayEntryType, string> = {
  place: 'Places',
  npc: 'NPCs',
  quest: 'Quests',
  faction: 'Factions',
  thread: 'Threads',
  encounter: 'Encounters',
  table: 'Tables',
  note: 'Notes',
};
/** Most results one search returns (all groups together), unless `limit` says otherwise. */
export const PLAY_SEARCH_LIMIT = 60;
/** Body text indexed per journal entry, so one long note cannot slow every keystroke. */
export const PLAY_BODY_CHARS = 2000;
export interface PlayIndexEntry {
  ref: DmPlayRef;
  type: PlayEntryType;
  name: string;
  aliases: string[];
  tags: string[];
  role: string;
  /** Names of the places an NPC belongs to (memberships). */
  placeNames: string[];
  /** One line under the name: an NPC's role and place, a place's kind and parent. */
  summary: string;
  /** True for entries that are DM only (hidden by "Hide DM-only"). */
  dmOnly: boolean;
  /** Lower case text of the name plus the fields above, used for the match tiers. */
  metaText: string;
  /** Lower case text of everything searched, including a slice of the body. */
  searchText: string;
}
export interface PlayIndex {
  entries: PlayIndexEntry[];
}
type Cache = { encounters: unknown; threads: unknown; tables: unknown; index: PlayIndex };
const cache = new WeakMap<readonly DmNote[], Cache>();
const TYPE_OF_KIND: Record<DmNote['kind'], PlayEntryType> = {
  location: 'place',
  npc: 'npc',
  quest: 'quest',
  faction: 'faction',
  session: 'note',
  note: 'note',
};
const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
function noteEntry(n: DmNote, titleOf: ReadonlyMap<string, string>): PlayIndexEntry {
  const type = TYPE_OF_KIND[n.kind];
  const aliases = n.aliases ?? [];
  const tags = n.tags ?? [];
  const role = n.role ?? '';
  const placeNames =
    n.kind === 'npc'
      ? [...new Set(membershipsOf(n).flatMap((m) => { const t = titleOf.get(m.placeId); return t ? [t] : []; }))]
      : [];
  let summary: string;
  if (n.kind === 'npc') summary = [role, placeNames.join(', ')].filter((s) => s !== '').join(' · ') || 'NPC';
  else if (n.kind === 'location') {
    const parent = n.parentId !== undefined ? titleOf.get(n.parentId) : undefined;
    summary = [n.placeKind ? placeKindLabel(n.placeKind) : 'Place', parent].filter((s) => s !== undefined && s !== '').join(' · ');
  } else if (n.kind === 'quest') summary = `Quest · ${n.status}`;
  else if (n.kind === 'faction') summary = 'Faction';
  else summary = n.kind === 'session' ? 'Session note' : 'Note';
  const name = n.title || 'Untitled';
  const metaText = [name, ...aliases, ...tags, role, ...placeNames].join(' ').toLowerCase();
  return {
    ref: { type: 'note', id: n.id },
    type,
    name,
    aliases,
    tags,
    role,
    placeNames,
    summary,
    dmOnly: visibilityOf(n) === 'dm',
    metaText,
    searchText: `${metaText} ${n.body.slice(0, PLAY_BODY_CHARS).toLowerCase()}`,
  };
}
/** The search index of a campaign. Cached on the journal array (and the encounter, thread and table lists), so the same object comes back until one of them changes. */
export function buildPlayIndex(campaign: Pick<DmCampaign, 'journal' | 'encounters' | 'ext'>): PlayIndex {
  const { journal, encounters } = campaign;
  const threads = threadsOf(campaign);
  const tables = tablesOf(campaign);
  const hit = cache.get(journal);
  if (hit && hit.encounters === encounters && hit.threads === threads && hit.tables === tables) return hit.index;
  const titleOf = new Map<string, string>();
  for (const n of journal) if (n.kind === 'location') titleOf.set(n.id, n.title);
  const entries: PlayIndexEntry[] = journal.map((n) => noteEntry(n, titleOf));
  for (const e of encounters) {
    const places = [e.placeId, ...(e.placeIds ?? [])].flatMap((id) => { const t = id !== undefined ? titleOf.get(id) : undefined; return t ? [t] : []; });
    const metaText = [e.name, ...places].join(' ').toLowerCase();
    entries.push({
      ref: { type: 'encounter', id: e.id },
      type: 'encounter',
      name: e.name,
      aliases: [],
      tags: [],
      role: '',
      placeNames: places,
      summary: ['Encounter', places.join(', ')].filter((s) => s !== '').join(' · '),
      dmOnly: visibilityOf(e) === 'dm',
      metaText,
      searchText: `${metaText} ${e.combatants.map((c) => c.name).join(' ').toLowerCase()}`,
    });
  }
  for (const t of threads) {
    const metaText = [t.name, t.kind].join(' ').toLowerCase();
    entries.push({
      ref: { type: 'thread', id: t.id },
      type: 'thread',
      name: t.name,
      aliases: [],
      tags: [],
      role: t.kind,
      placeNames: [],
      summary: `Thread · ${t.kind} · ${t.currentState}`,
      dmOnly: t.dmOnly,
      metaText,
      searchText: `${metaText} ${t.description.slice(0, PLAY_BODY_CHARS).toLowerCase()} ${t.states.join(' ').toLowerCase()}`,
    });
  }
  for (const t of tables) {
    const place = t.placeId !== undefined ? titleOf.get(t.placeId) : undefined;
    const metaText = [t.name, place ?? ''].join(' ').toLowerCase();
    entries.push({
      ref: { type: 'table', id: t.id },
      type: 'table',
      name: t.name,
      aliases: [],
      tags: [],
      role: '',
      placeNames: place ? [place] : [],
      summary: `Table · ${t.rows.length} ${t.rows.length === 1 ? 'row' : 'rows'}`,
      dmOnly: false,
      metaText,
      searchText: `${metaText} ${oneLine(t.rows.map((r) => r.text).join(' ')).slice(0, PLAY_BODY_CHARS).toLowerCase()}`,
    });
  }
  const index = { entries };
  cache.set(journal, { encounters, threads, tables, index });
  return index;
}
export interface PlaySearchOptions {
  /** Only these types; absent or empty means all. */
  types?: readonly PlayEntryType[];
  /** Recently opened cards, newest first: they rank first among equal matches. */
  recents?: readonly DmPlayRef[];
  hideDmOnly?: boolean;
  limit?: number;
}
export interface PlaySearchGroup {
  type: PlayEntryType;
  results: PlayIndexEntry[];
}
const tokensOf = (query: string): string[] => query.toLowerCase().split(/\s+/).filter((t) => t !== '');
/** 0 name starts with the query, 1 name contains it, 2 an alias, tag, role or place matches, 3 only the body or other text matches, -1 no match. */
function tierOf(entry: PlayIndexEntry, whole: string, tokens: readonly string[]): number {
  const name = entry.name.toLowerCase();
  if (name.startsWith(whole)) return 0;
  if (name.includes(whole)) return 1;
  if (tokens.every((t) => entry.metaText.includes(t))) return 2;
  if (tokens.every((t) => entry.searchText.includes(t))) return 3;
  return -1;
}
/**
 * Search the index. Matches are ranked by tier, then recently opened first, then by name, and returned in groups by
 * type. An empty query returns the recent cards that still exist. At most `limit` results are returned in all.
 */
export function searchPlay(index: PlayIndex, query: string, opts: PlaySearchOptions = {}): PlaySearchGroup[] {
  const limit = opts.limit ?? PLAY_SEARCH_LIMIT;
  const recents = opts.recents ?? [];
  const recentRank = (e: PlayIndexEntry): number => {
    const i = recents.findIndex((r) => r.type === e.ref.type && r.id === e.ref.id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const allowed = opts.types && opts.types.length > 0 ? new Set<PlayEntryType>(opts.types) : undefined;
  const candidates = index.entries.filter((e) => (!allowed || allowed.has(e.type)) && !(opts.hideDmOnly && e.dmOnly));
  const whole = query.trim().toLowerCase();
  let ranked: { entry: PlayIndexEntry; tier: number; recent: number }[];
  if (whole === '') {
    ranked = candidates.map((entry) => ({ entry, tier: 0, recent: recentRank(entry) })).filter((r) => r.recent !== Number.MAX_SAFE_INTEGER);
  } else {
    const tokens = tokensOf(whole);
    ranked = [];
    for (const entry of candidates) {
      const tier = tierOf(entry, whole, tokens);
      if (tier >= 0) ranked.push({ entry, tier, recent: recentRank(entry) });
    }
  }
  ranked.sort((a, b) => a.tier - b.tier || a.recent - b.recent || a.entry.name.localeCompare(b.entry.name));
  const kept = ranked.slice(0, limit);
  return PLAY_ENTRY_TYPES.flatMap((type) => {
    const results = kept.filter((r) => r.entry.type === type).map((r) => r.entry);
    return results.length > 0 ? [{ type, results }] : [];
  });
}
export interface HighlightSegment {
  text: string;
  match: boolean;
}
/** Split text into plain and matching segments for the words of the query (case-insensitive). Never HTML. */
export function highlight(text: string, query: string): HighlightSegment[] {
  const tokens = [...new Set(tokensOf(query))];
  if (text === '' || tokens.length === 0) return text === '' ? [] : [{ text, match: false }];
  const lower = text.toLowerCase();
  if (lower.length !== text.length) return [{ text, match: false }];
  const marked = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) {
    let from = lower.indexOf(token);
    while (from !== -1) {
      for (let i = from; i < from + token.length; i++) marked[i] = true;
      from = lower.indexOf(token, from + token.length);
    }
  }
  const out: HighlightSegment[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = out[out.length - 1];
    if (last && last.match === marked[i]) last.text += text[i];
    else out.push({ text: text[i], match: marked[i] });
  }
  return out;
}
