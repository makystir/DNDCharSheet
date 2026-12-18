/**
 * Play page memory: the current scene (a pinned place), the scene history, pins, recently opened cards and the
 * optional session log. All of it is the DM's own bookkeeping, stored per campaign in `ext.play`; no game rule is
 * involved. Every mutator is pure and has the shape `(data, campaignId, ..., now) => DmData`.
 *
 * Leaf module: it imports only types, so dm-sanitize.ts and the UI can both use it.
 */
import type { DmCampaign, DmData, DmPlayLogEntry, DmPlayLogKind, DmPlayRef, DmPlayState } from '../types/dm';
/** Every cap of the Play state. The sanitizer and the tests quote these numbers. */
export const PLAY_LIMITS = {
  /** Earlier scenes kept for Back. */
  history: 50,
  pins: 30,
  recents: 30,
  /** Session log lines. */
  log: 300,
  /** Longest log line. */
  logText: 200,
  /** Longest id kept. */
  idMax: 100,
} as const;
/** localStorage key of the per-device "hide DM-only" switch of the Play page. */
export const PLAY_HIDE_DM_ONLY_KEY = 'dnd-dm-play-hide-dm-only';
const EMPTY_PLAY: DmPlayState = {};
/** The Play state of a campaign (an empty one when it has none). */
export function playOf(campaign: Pick<DmCampaign, 'ext'> | undefined): DmPlayState {
  return campaign?.ext?.play ?? EMPTY_PLAY;
}
const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;
/** Replace the Play state of one campaign. An empty state, and an ext that becomes empty, are removed. */
function mapPlay(data: DmData, campaignId: string, now: number, fn: (play: DmPlayState) => DmPlayState): DmData {
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return data;
  const before = playOf(campaign);
  const after = fn(before);
  if (after === before) return data;
  const next: DmPlayState = {};
  if (after.sceneId !== undefined) next.sceneId = after.sceneId;
  if (after.history && after.history.length > 0) next.history = after.history;
  if (after.pins && after.pins.length > 0) next.pins = after.pins;
  if (after.recents && after.recents.length > 0) next.recents = after.recents;
  if (after.logOn === true) next.logOn = true;
  if (after.log && after.log.length > 0) next.log = after.log;
  return {
    ...data,
    campaigns: data.campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const { play: _old, ...extRest } = c.ext ?? {};
      void _old;
      const ext = Object.keys(next).length > 0 ? { ...extRest, play: next } : extRest;
      const { ext: _ext, ...rest } = c;
      void _ext;
      return { ...rest, ...(Object.keys(ext).length > 0 ? { ext } : {}), updatedAt: now };
    }),
  };
}
const clipText = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, PLAY_LIMITS.logText);
function withLog(play: DmPlayState, kind: DmPlayLogKind, text: string, now: number): DmPlayState {
  const line = clipText(text);
  if (play.logOn !== true || line === '') return play;
  const entry: DmPlayLogEntry = { at: now, kind, text: line };
  return { ...play, log: [...(play.log ?? []), entry].slice(-PLAY_LIMITS.log) };
}
// ---------------------------------------------------------------- scene
/** Make a place the current scene. The old scene goes onto the history (capped); the same place again changes nothing. */
export function setScene(data: DmData, campaignId: string, placeId: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    if (placeId === '' || play.sceneId === placeId) return play;
    const history = play.sceneId !== undefined ? [...(play.history ?? []), play.sceneId].slice(-PLAY_LIMITS.history) : play.history;
    return { ...play, sceneId: placeId, ...(history ? { history } : {}) };
  });
}
/** Go back to the previous scene. Does nothing when there is none. */
export function sceneBack(data: DmData, campaignId: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    const history = play.history ?? [];
    if (history.length === 0) return play;
    return { ...play, sceneId: history[history.length - 1], history: history.slice(0, -1) };
  });
}
/** Forget the scene and its history. Pins, recents and the log stay. */
export function clearScene(data: DmData, campaignId: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    if (play.sceneId === undefined && !(play.history && play.history.length > 0)) return play;
    const { sceneId: _s, history: _h, ...rest } = play;
    void _s;
    void _h;
    return rest;
  });
}
// ---------------------------------------------------------------- cards
/** Record that a card was opened: it moves to the front of the recents (no repeats, capped), and a `card` log line is added when the log is on. */
export function openCard(data: DmData, campaignId: string, ref: DmPlayRef, now: number, label?: string): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    const recents = [ref, ...(play.recents ?? []).filter((r) => !sameRef(r, ref))].slice(0, PLAY_LIMITS.recents);
    return withLog({ ...play, recents }, 'card', `Opened ${label ?? `${ref.type} ${ref.id}`}`, now);
  });
}
export function clearRecents(data: DmData, campaignId: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    if (!play.recents || play.recents.length === 0) return play;
    const { recents: _r, ...rest } = play;
    void _r;
    return rest;
  });
}
/** Pin a card at the end of the pins. A card that is already pinned, or a full list, changes nothing. */
export function pin(data: DmData, campaignId: string, ref: DmPlayRef, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    const pins = play.pins ?? [];
    if (pins.length >= PLAY_LIMITS.pins || pins.some((p) => sameRef(p, ref))) return play;
    return { ...play, pins: [...pins, ref] };
  });
}
export function unpin(data: DmData, campaignId: string, ref: DmPlayRef, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    const pins = play.pins ?? [];
    if (!pins.some((p) => sameRef(p, ref))) return play;
    return { ...play, pins: pins.filter((p) => !sameRef(p, ref)) };
  });
}
/** Move a pin up (negative) or down (positive). Out of range moves change nothing. */
export function movePin(data: DmData, campaignId: string, index: number, delta: number, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    const pins = play.pins ?? [];
    const to = index + delta;
    if (!Number.isInteger(index) || !Number.isInteger(to) || delta === 0 || index < 0 || index >= pins.length || to < 0 || to >= pins.length) return play;
    const next = [...pins];
    const [moved] = next.splice(index, 1);
    next.splice(to, 0, moved);
    return { ...play, pins: next };
  });
}
// ---------------------------------------------------------------- log
export function setLogOn(data: DmData, campaignId: string, on: boolean, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    if ((play.logOn === true) === on) return play;
    if (on) return { ...play, logOn: true };
    const { logOn: _l, ...rest } = play;
    void _l;
    return rest;
  });
}
/** Add a log line. Records nothing unless the log is on. The log keeps the newest 300 lines. */
export function logEvent(data: DmData, campaignId: string, kind: DmPlayLogKind, text: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => withLog(play, kind, text, now));
}
export function clearLog(data: DmData, campaignId: string, now: number): DmData {
  return mapPlay(data, campaignId, now, (play) => {
    if (!play.log || play.log.length === 0) return play;
    const { log: _l, ...rest } = play;
    void _l;
    return rest;
  });
}
const two = (n: number): string => String(n).padStart(2, '0');
/** The log as compact `HH:MM text` lines (local time), oldest first, for a session note. */
export function logAsLines(log: readonly DmPlayLogEntry[] | undefined): string[] {
  return (log ?? []).map((e) => {
    const d = new Date(e.at);
    return `${two(d.getHours())}:${two(d.getMinutes())} ${e.text}`;
  });
}
// ---------------------------------------------------------------- per device
/** The per-device "hide DM-only" switch (off by default). */
export function readHideDmOnly(): boolean {
  try {
    return localStorage.getItem(PLAY_HIDE_DM_ONLY_KEY) === 'true';
  } catch {
    return false;
  }
}
export function writeHideDmOnly(on: boolean): void {
  try {
    localStorage.setItem(PLAY_HIDE_DM_ONLY_KEY, String(on));
  } catch {
    // Private browsing or storage full: the in-memory state still applies.
  }
}
