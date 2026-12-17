/**
 * Pure logic for the campaign journal: entries (sessions, NPCs, places, quests,
 * notes), `[[Title]]` links between them, backlinks, search and ordering.
 *
 * This is the DM's own bookkeeping, not a game rule, so no rulebook applies.
 * Bodies are plain text and are only ever shown as text, never as HTML.
 */
import type { DmCampaign, DmData, DmMembership, DmNote, DmNoteKind, DmPlaceKind, DmQuestStatus, DmVisibility } from '../types/dm';
import { PLAYER_TEXT_MAX, visibilityOf } from './dm-visibility';

export const NOTE_KINDS: readonly DmNoteKind[] = ['session', 'npc', 'location', 'quest', 'note', 'faction'];

export const KIND_LABELS: Record<DmNoteKind, string> = {
  session: 'Session',
  npc: 'NPC',
  location: 'Location',
  quest: 'Quest',
  note: 'Note',
  faction: 'Faction',
};

export const KIND_PLURAL: Record<DmNoteKind, string> = {
  session: 'Sessions',
  npc: 'NPCs',
  location: 'Locations',
  quest: 'Quests',
  note: 'Notes',
  faction: 'Factions',
};

export const QUEST_STATUSES: readonly DmQuestStatus[] = ['open', 'done', 'dropped'];

export const STATUS_LABELS: Record<DmQuestStatus, string> = { open: 'Open', done: 'Done', dropped: 'Dropped' };

export const MAX_NOTES = 500;
export const MAX_TITLE = 100;
export const MAX_BODY = 50000;

/** A starting outline for a new session entry. The DM can change or delete it. */
export const SESSION_TEMPLATE = 'Recap:\n\nWhat happened:\n\nLoose ends:\n\nNext time:\n';
/**
 * Starting outlines for new entries, by kind. The DM can change or delete them. The NPC outline names the three
 * attitudes of DMG 2024 "Attitude" (Friendly, Indifferent, Hostile); "Secret" is only a heading to write under.
 * Sessions use `SESSION_TEMPLATE`; the plain note starts empty.
 */
export const NOTE_TEMPLATES: Record<DmNoteKind, string> = {
  session: SESSION_TEMPLATE,
  npc: 'Appearance:\n\nWants:\n\nSecret:\n\nAttitude (Friendly, Indifferent or Hostile):\n\nNotes:\n',
  location: 'Description:\n\nWho is here:\n\nHooks and secrets:\n\nNotes:\n',
  quest: 'Goal:\n\nObjectives:\n- [ ] \n\nReward:\n\nNotes:\n',
  note: '',
  faction: 'Goals:\n\nMembers:\n\nNotes:\n',
};

// -------------------------------------------------------------- checklists
const CHECK_LINE = /^(\s*[-*] )\[( |x|X)\]( ?)(.*)$/;

export interface ChecklistLine {
  /** Zero-based line number in the body. */
  line: number;
  checked: boolean;
  text: string;
}

/** The `- [ ]` and `- [x]` lines of a body, in order. */
export function parseChecklist(body: string): ChecklistLine[] {
  const out: ChecklistLine[] = [];
  body.split('\n').forEach((l, line) => {
    const m = CHECK_LINE.exec(l);
    if (m) out.push({ line, checked: m[2] !== ' ', text: m[4] });
  });
  return out;
}

/** Tick or untick one checklist line. A line that is not a checklist line leaves the body unchanged. */
export function toggleChecklistLine(body: string, line: number): string {
  const lines = body.split('\n');
  const m = CHECK_LINE.exec(lines[line] ?? '');
  if (!m) return body;
  lines[line] = `${m[1]}[${m[2] === ' ' ? 'x' : ' '}]${m[3]}${m[4]}`;
  return lines.join('\n');
}

export interface OpenThreads {
  openQuests: number;
  /** Unticked checklist lines in open quests and sessions (empty lines do not count). */
  uncheckedItems: number;
}

/** Open quests and unticked checklist items, for the journal's "Open threads" line. */
export function openThreads(journal: readonly DmNote[]): OpenThreads {
  const quests = journal.filter((n) => n.kind === 'quest' && n.status === 'open');
  const counted = journal.filter((n) => (n.kind === 'quest' && n.status === 'open') || n.kind === 'session');
  const uncheckedItems = counted.reduce(
    (sum, n) => sum + parseChecklist(n.body).filter((c) => !c.checked && c.text.trim() !== '').length,
    0,
  );
  return { openQuests: quests.length, uncheckedItems };
}

// ------------------------------------------------------------------- links

export type BodySegment = { type: 'text'; text: string } | { type: 'link'; title: string };

const LINK = /\[\[([^[\]\n]{1,80})\]\]/g;

/** Split a body into plain text and `[[Title]]` links. */
export function parseBody(body: string): BodySegment[] {
  const out: BodySegment[] = [];
  let last = 0;
  for (const m of body.matchAll(LINK)) {
    const title = m[1].trim();
    if (title === '') continue;
    if (m.index > last) out.push({ type: 'text', text: body.slice(last, m.index) });
    out.push({ type: 'link', title });
    last = m.index + m[0].length;
  }
  if (last < body.length) out.push({ type: 'text', text: body.slice(last) });
  return out;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The entry a link points at (matched by title, ignoring case), if any. */
export function resolveLink(journal: DmNote[], title: string): DmNote | undefined {
  return journal.find((n) => same(n.title, title));
}

/** Titles an entry links to, without repeats. */
export function outgoingLinks(note: DmNote): string[] {
  const seen = new Map<string, string>();
  for (const s of parseBody(note.body)) if (s.type === 'link' && !seen.has(s.title.toLowerCase())) seen.set(s.title.toLowerCase(), s.title);
  return [...seen.values()];
}

/** Other entries whose body links to this one. */
export function backlinks(journal: DmNote[], note: DmNote): DmNote[] {
  return journal.filter((o) => o.id !== note.id && outgoingLinks(o).some((t) => same(t, note.title)));
}

// ------------------------------------------------------------------ search

export interface SearchFilter {
  query?: string;
  kind?: DmNoteKind;
  status?: DmQuestStatus;
  /** Places only: the kind of place ('kingdom' counts as 'realm'). */
  placeKind?: DmPlaceKind;
  /** Places only: a tag (lower-case). */
  tag?: string;
  /** Only entries the DM kept to themselves ('dm') or marked for the players ('players'). Entries without the field count as 'dm'. */
  visibility?: DmVisibility;
  /** Only places, NPCs, quests and factions that link to this story thread (a campaign.ext.threads id). */
  threadId?: string;
}

/** 'kingdom' (older saves and version 1 packs) is the same kind of place as 'realm'. */
export const canonicalPlaceKind = (k: DmPlaceKind): DmPlaceKind => (k === 'kingdom' ? 'realm' : k);

/** The tags used by the campaign's places, sorted, without repeats. */
export function placeTags(journal: readonly DmNote[]): string[] {
  const tags = new Set<string>();
  for (const n of journal) if (n.kind === 'location') for (const t of n.tags ?? []) tags.add(t);
  return [...tags].sort((a, b) => a.localeCompare(b));
}

/** True when a note has anything the place facts block shows (kind, aliases, tags, mobile, room template). */
export function hasPlaceFacts(note: DmNote): boolean {
  return Boolean(
    note.placeKind ||
      (note.aliases && note.aliases.length > 0) ||
      (note.tags && note.tags.length > 0) ||
      note.mobile ||
      note.availability ||
      (note.roomTemplate && Object.keys(note.roomTemplate).length > 0),
  );
}

// -------------------------------------------------------------- memberships

/**
 * Every place an NPC belongs to: its `memberships`, plus its single `placeId` as a membership with role "other" (labelled
 * with the NPC's role) unless a membership already names that place. A membership wins over `placeId` for the same place.
 */
export function membershipsOf(npc: DmNote): DmMembership[] {
  const explicit = npc.memberships ?? [];
  if (npc.placeId === undefined || explicit.some((m) => m.placeId === npc.placeId)) return explicit;
  const label = npc.role?.trim();
  return [...explicit, { placeId: npc.placeId, role: 'other', ...(label ? { roleLabel: label } : {}) }];
}

export interface PlaceMember {
  npc: DmNote;
  membership: DmMembership;
}

/** The NPCs that belong to a place ("People here"), by name. Derived from the NPC notes, so a rename or delete needs no upkeep. */
export function peopleHere(journal: readonly DmNote[], place: DmNote): PlaceMember[] {
  if (place.kind !== 'location') return [];
  const out: PlaceMember[] = [];
  for (const npc of journal) {
    if (npc.kind !== 'npc') continue;
    for (const membership of membershipsOf(npc)) if (membership.placeId === place.id) out.push({ npc, membership });
  }
  return out.sort((a, b) => a.npc.title.localeCompare(b.npc.title));
}

export interface NpcPlace {
  place: DmNote;
  membership: DmMembership;
}

/** The places an NPC belongs to ("Places"), in the order given. A place that was deleted is left out. */
export function placesOfNpc(journal: readonly DmNote[], npc: DmNote): NpcPlace[] {
  if (npc.kind !== 'npc') return [];
  const out: NpcPlace[] = [];
  for (const membership of membershipsOf(npc)) {
    const place = journal.find((n) => n.id === membership.placeId && n.kind === 'location');
    if (place) out.push({ place, membership });
  }
  return out;
}

/** Names and section headings of a place's menu, for search. */
export function menuSearchTexts(note: DmNote): string[] {
  return (note.menu?.sections ?? []).flatMap((s) => [s.name ?? '', ...s.items.map((i) => i.name)]).filter((t) => t !== '');
}
function snippet(body: string, q: string): string {
  if (q === '') return '';
  const at = body.toLowerCase().indexOf(q);
  if (at < 0) return '';
  const start = Math.max(0, at - 30);
  const text = body.slice(start, at + q.length + 50).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${text}${at + q.length + 50 < body.length ? '…' : ''}`;
}

export interface JournalHit {
  note: DmNote;
  /** A bit of body text around the match, when the match was in the body. */
  snippet: string;
}

/** Order for a list: sessions newest first, other kinds by title, a mixed list by last change. */
export function sortNotes(notes: DmNote[], kind?: DmNoteKind): DmNote[] {
  const list = [...notes];
  if (kind === 'session') return list.sort((a, b) => (b.sessionNumber ?? 0) - (a.sessionNumber ?? 0) || b.updatedAt - a.updatedAt);
  if (kind) return list.sort((a, b) => a.title.localeCompare(b.title));
  return list.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
}

/** Filter and search. Every word of the query must appear in the title or text. Title matches come before body matches. */
export function searchJournal(journal: DmNote[], f: SearchFilter): JournalHit[] {
  const tokens = (f.query ?? '').toLowerCase().split(/\s+/).filter((t) => t !== '');
  const pool = sortNotes(
    journal.filter(
      (n) =>
        (!f.kind || n.kind === f.kind) &&
        (!f.status || (n.kind === 'quest' && n.status === f.status)) &&
        (!f.placeKind || (n.kind === 'location' && n.placeKind !== undefined && canonicalPlaceKind(n.placeKind) === canonicalPlaceKind(f.placeKind))) &&
        (!f.tag || (n.kind === 'location' && (n.tags ?? []).includes(f.tag))) &&
        (!f.visibility || visibilityOf(n) === f.visibility) &&
        (!f.threadId || (n.threadLinks ?? []).some((l) => l.threadId === f.threadId)),
    ),
    f.kind,
  );
  if (tokens.length === 0) return pool.map((note) => ({ note, snippet: '' }));
  const found = pool.flatMap((note) => {
    // Aliases and tags count as part of the title: a search for an old name or a tag finds the entry first.
    const title = [note.title, ...(note.aliases ?? []), ...(note.tags ?? [])].join('\n').toLowerCase();
    // The names on a place's menu are searchable too, so "ale" finds the inn that sells it.
    const body = [note.body, note.playerText ?? '', note.timing ?? '', ...(note.presence ?? []).map((p) => p.note ?? ''), ...menuSearchTexts(note)].join('\n').toLowerCase();
    if (!tokens.every((t) => title.includes(t) || body.includes(t))) return [];
    const inTitle = tokens.every((t) => title.includes(t));
    return [{ note, inTitle, snippet: snippet(note.body, tokens.find((t) => body.includes(t)) ?? '') }];
  });
  return [...found.filter((h) => h.inTitle), ...found.filter((h) => !h.inTitle)].map(({ note, snippet: s }) => ({ note, snippet: s }));
}
// ------------------------------------------------------------------- edits

function cleanTitle(title: string): string {
  return title.replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
}

/** The next free session number. */
export function nextSessionNumber(journal: DmNote[]): number {
  return journal.reduce((m, n) => Math.max(m, n.sessionNumber ?? 0), 0) + 1;
}

/** A title no other entry uses, adding a number when needed ("New NPC 2"). */
export function uniqueTitle(journal: DmNote[], wanted: string, ignoreId?: string): string {
  const base = cleanTitle(wanted) || 'Untitled';
  const taken = (t: string) => journal.some((n) => n.id !== ignoreId && same(n.title, t));
  if (!taken(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base.slice(0, MAX_TITLE - 4)} ${i}`;
    if (!taken(candidate)) return candidate;
  }
  return base;
}

export function newNote(journal: DmNote[], input: { id: string; kind: DmNoteKind; now: number; title?: string }): DmNote {
  const isSession = input.kind === 'session';
  const number = isSession ? nextSessionNumber(journal) : null;
  const fallback = isSession ? `Session ${number}` : `New ${KIND_LABELS[input.kind]}`;
  return {
    id: input.id,
    kind: input.kind,
    title: uniqueTitle(journal, input.title ?? fallback),
    body: NOTE_TEMPLATES[input.kind],
    status: 'open',
    sessionNumber: number,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

function mapCampaign(data: DmData, campaignId: string, fn: (c: DmCampaign) => DmCampaign): DmData {
  return { ...data, campaigns: data.campaigns.map((c) => (c.id === campaignId ? fn(c) : c)) };
}

/** Add an entry, or replace the entry with the same id. Past the limit, a new entry is not added. */
export function saveNote(data: DmData, campaignId: string, note: DmNote, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => {
    const exists = c.journal.some((n) => n.id === note.id);
    if (!exists && c.journal.length >= MAX_NOTES) return c;
    const next: DmNote = { ...note, body: note.body.slice(0, MAX_BODY), updatedAt: now };
    return {
      ...c,
      updatedAt: now,
      journal: exists ? c.journal.map((n) => (n.id === note.id ? next : n)) : [...c.journal, next],
    };
  });
}

/**
 * Add text to the newest session entry (highest session number), or start a new
 * session entry with the text when there is none. Returns the entry's title and
 * its id, and whether it was newly created. Text past `MAX_BODY` is cut off by `saveNote`.
 */
export function appendToLatestSession(
  data: DmData,
  campaignId: string,
  text: string,
  id: string,
  now: number,
): { data: DmData; title: string; created: boolean; noteId: string } {
  const journal = data.campaigns.find((c) => c.id === campaignId)?.journal ?? [];
  const latest = sortNotes(journal.filter((n) => n.kind === 'session'), 'session')[0];
  if (latest) {
    const body = `${latest.body.replace(/\s+$/, '')}\n\n${text}\n`;
    return { data: saveNote(data, campaignId, { ...latest, body }, now), title: latest.title, created: false, noteId: latest.id };
  }
  const base = newNote(journal, { id, kind: 'session', now });
  return { data: saveNote(data, campaignId, { ...base, body: `${base.body.replace(/\s+$/, '')}\n\n${text}\n` }, now), title: base.title, created: true, noteId: base.id };
}

function replaceLinks(body: string, from: string, to: string): string {
  return body.replace(LINK, (whole, inner: string) => (same(inner, from) ? `[[${to}]]` : whole));
}

/**
 * Change an entry's title and keep every `[[link]]` to it working: links in the
 * other entries are rewritten to the new title. A title another entry already
 * has is made unique.
 */
export function retitleNote(data: DmData, campaignId: string, noteId: string, title: string, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => {
    const note = c.journal.find((n) => n.id === noteId);
    if (!note) return c;
    const next = uniqueTitle(c.journal, title, noteId);
    if (next === note.title) return c;
    return {
      ...c,
      updatedAt: now,
      journal: c.journal.map((n) =>
        n.id === noteId
          ? { ...n, title: next, updatedAt: now }
          : n.body.includes('[[')
            ? { ...n, body: replaceLinks(n.body, note.title, next) }
            : n,
      ),
    };
  });
}

export interface NotePatch {
  body?: string;
  kind?: DmNoteKind;
  status?: DmQuestStatus;
  sessionNumber?: number | null;
  /** NPC notes only: Library key of the stat block to attach, or '' to remove it. */
  statBlockKey?: string;
  /** Who the entry is for. 'dm' (the default) removes the field. Not for sessions. */
  visibility?: DmVisibility;
  /** Player-safe text of a place, NPC, quest or faction; '' removes it. Cut to PLAYER_TEXT_MAX. */
  playerText?: string;
}

/**
 * Change an entry's body, kind, quest status or session number (not its title:
 * see retitleNote). A new session entry gets the next free number, and an entry
 * that stops being a session loses its number.
 */
export function patchNote(data: DmData, campaignId: string, noteId: string, patch: NotePatch, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => ({
    ...c,
    updatedAt: now,
    journal: c.journal.map((n) => {
      if (n.id !== noteId) return n;
      const kind = patch.kind ?? n.kind;
      let sessionNumber = patch.sessionNumber !== undefined ? patch.sessionNumber : n.sessionNumber;
      if (kind !== 'session') sessionNumber = null;
      else if (sessionNumber === null) sessionNumber = nextSessionNumber(c.journal);
      else sessionNumber = Math.min(9999, Math.max(1, Math.trunc(sessionNumber)));
      const next: DmNote = {
        ...n,
        kind,
        body: patch.body !== undefined ? patch.body.slice(0, MAX_BODY) : n.body,
        status: patch.status ?? n.status,
        sessionNumber,
        updatedAt: now,
      };
      if (patch.statBlockKey !== undefined) {
        if (patch.statBlockKey !== '' && kind === 'npc') next.statBlockKey = patch.statBlockKey;
        else delete next.statBlockKey;
      }
      if (patch.visibility !== undefined) {
        if (patch.visibility === 'players' && kind !== 'session') next.visibility = 'players';
        else delete next.visibility;
      }
      if (patch.playerText !== undefined) {
        const text = patch.playerText.slice(0, PLAYER_TEXT_MAX);
        if (text.trim() !== '' && (kind === 'location' || kind === 'npc' || kind === 'quest' || kind === 'faction')) next.playerText = text;
        else delete next.playerText;
      }
      return next;
    }),
  }));
}

export function deleteNote(data: DmData, campaignId: string, noteId: string, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => ({ ...c, updatedAt: now, journal: c.journal.filter((n) => n.id !== noteId) }));
}

/** Put back an entry that was just deleted (the Undo for Delete), with its old edit time. Does nothing when the id exists or the journal is full. */
export function restoreNote(data: DmData, campaignId: string, note: DmNote, now: number, index?: number): DmData {
  return mapCampaign(data, campaignId, (c) => {
    if (c.journal.some((n) => n.id === note.id) || c.journal.length >= MAX_NOTES) return c;
    const at = index === undefined ? c.journal.length : Math.max(0, Math.min(index, c.journal.length));
    return { ...c, updatedAt: now, journal: [...c.journal.slice(0, at), note, ...c.journal.slice(at)] };
  });
}

/** The Delete confirmation text for a journal entry: names it, how many other entries link to it, and that Undo is offered. `extra` is appended for pages with more to say. */
export function deleteNoteMessage(journal: DmNote[], note: DmNote, extra = ''): string {
  const n = backlinks(journal, note).length;
  const people = new Set(peopleHere(journal, note).map((m) => m.npc.id)).size;
  const peopleText = people > 0 ? ` ${people} ${people === 1 ? 'NPC is' : 'NPCs are'} listed as belonging here; ${people === 1 ? 'it' : 'they'} will no longer show this place (Undo brings it back).` : '';
  return `Delete "${note.title}"? You can undo this for a few seconds afterwards.${n > 0 ? ` ${n} other ${n === 1 ? 'entry links' : 'entries link'} to it; those links will show as missing.` : ''}${peopleText}${extra ? ` ${extra}` : ''}`;
}
/** Remove an entry that is still exactly as `newNote` made it and that nothing links to. Used when a new entry is abandoned. */
export function discardUntouched(data: DmData, campaignId: string, original: Pick<DmNote, 'id' | 'title' | 'body'>, now: number): DmData {
  const c = data.campaigns.find((x) => x.id === campaignId);
  const n = c?.journal.find((x) => x.id === original.id);
  if (!c || !n || n.title !== original.title || n.body !== original.body || backlinks(c.journal, n).length > 0) return data;
  return deleteNote(data, campaignId, n.id, now);
}

export function noteById(journal: DmNote[], id: string | null): DmNote | undefined {
  return id === null ? undefined : journal.find((n) => n.id === id);
}

/** The saved NPC notes of a campaign (generated NPCs, shop and tavern owners, and NPCs the DM wrote), newest first. */
export function npcNotes(campaign: Pick<DmCampaign, 'journal'>): DmNote[] {
  return sortNotes(campaign.journal.filter((n) => n.kind === 'npc'), 'npc');
}

/** NPC notes whose title or body contains every word of the query (case-insensitive). An empty query matches all. */
export function filterNpcNotes(notes: readonly DmNote[], query: string): DmNote[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...notes];
  return notes.filter((n) => {
    const text = `${n.title}\n${n.body}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}