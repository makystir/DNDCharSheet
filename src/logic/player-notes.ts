/**
 * Player notes (UX report P27): a short dated list the player keeps for NPC names, clues and loot.
 * Presentation and storage only; no game rule is involved.
 *
 * How they are stored and bounded: `Character.playerNotes` is an optional array of `{ id, text, at }`.
 * At most MAX_PLAYER_NOTES notes of at most MAX_PLAYER_NOTE_CHARS characters each, so the worst case is
 * about 200 KB of text per character, which is small next to a portrait and fine for IndexedDB, exports
 * and backups. A share link is far tighter (see logic/share-portrait.ts SHARE_SOFT_LIMIT and
 * SHARE_HARD_LIMIT), so the share panel tells the player when notes push the link over and lets them
 * leave the notes out.
 */
import type { Character, PlayerNote } from '../types/character';

export const MAX_PLAYER_NOTES = 100;
export const MAX_PLAYER_NOTE_CHARS = 2000;
const MAX_ID_CHARS = 80;

/** The notes of a character, oldest first (the stored order). */
export function playerNotesOf(character: Pick<Character, 'playerNotes'>): readonly PlayerNote[] {
  return character.playerNotes ?? [];
}

export function canAddPlayerNote(character: Pick<Character, 'playerNotes'>): boolean {
  return playerNotesOf(character).length < MAX_PLAYER_NOTES;
}

function withNotes(character: Character, notes: PlayerNote[]): Character {
  const { playerNotes: _old, ...rest } = character;
  void _old;
  return notes.length > 0 ? { ...rest, playerNotes: notes } : rest;
}

/** Add a note. Blank text, or a full list, returns the character unchanged. Long text is cut to the limit. */
export function addPlayerNote(character: Character, text: string, id: string, now: number): Character {
  const clean = text.trim().slice(0, MAX_PLAYER_NOTE_CHARS);
  if (clean === '' || !canAddPlayerNote(character)) return character;
  return withNotes(character, [...playerNotesOf(character), { id, text: clean, at: now }]);
}

/** Replace the text of a note (its date stays). Blank text or an unknown id returns the character unchanged. */
export function editPlayerNote(character: Character, id: string, text: string): Character {
  const clean = text.trim().slice(0, MAX_PLAYER_NOTE_CHARS);
  const notes = playerNotesOf(character);
  if (clean === '' || !notes.some((n) => n.id === id)) return character;
  return withNotes(character, notes.map((n) => (n.id === id ? { ...n, text: clean } : n)));
}

/** Pin or unpin a note (pinned notes are listed first). An unknown id returns the character unchanged. */
export function setPlayerNotePinned(character: Character, id: string, pinned: boolean): Character {
  const notes = playerNotesOf(character);
  if (!notes.some((n) => n.id === id)) return character;
  return withNotes(
    character,
    notes.map((n) => {
      if (n.id !== id) return n;
      const { pinned: _old, ...rest } = n;
      void _old;
      return pinned ? { ...rest, pinned: true } : rest;
    }),
  );
}

export function removePlayerNote(character: Character, id: string): Character {
  return withNotes(character, playerNotesOf(character).filter((n) => n.id !== id));
}

/** Pinned notes first, then newest first; optionally narrowed to notes containing every word of `query` (case-insensitive). */
export function visiblePlayerNotes(notes: readonly PlayerNote[], query: string): PlayerNote[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = [...notes].reverse().filter((n) => {
    const hay = n.text.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  // Each group keeps its newest-first order.
  return [...matching.filter((n) => n.pinned === true), ...matching.filter((n) => n.pinned !== true)];
}

/** Total characters of note text, for the share-size message. */
export function playerNotesChars(notes: readonly PlayerNote[]): number {
  return notes.reduce((sum, n) => sum + n.text.length, 0);
}

/**
 * Import guard for an untrusted notes list (imports, backups and share links all pass through it):
 * keeps well-formed entries with a unique id, trims and caps the text, drops the rest, and caps the
 * count. Returns undefined when nothing survives so the field can be dropped.
 */
export function sanitizePlayerNotes(value: unknown): PlayerNote[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: PlayerNote[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_PLAYER_NOTES) break;
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || r.id === '' || r.id.length > MAX_ID_CHARS || seen.has(r.id)) continue;
    if (typeof r.text !== 'string') continue;
    const text = r.text.trim().slice(0, MAX_PLAYER_NOTE_CHARS);
    if (text === '') continue;
    const at = typeof r.at === 'number' && Number.isFinite(r.at) && r.at >= 0 ? r.at : 0;
    seen.add(r.id);
    out.push(r.pinned === true ? { id: r.id, text, at, pinned: true } : { id: r.id, text, at });
  }
  return out.length > 0 ? out : undefined;
}

/** The character without its notes (for a share link the player chose to send without them). */
export function withoutPlayerNotes(character: Character): Character {
  return withNotes(character, []);
}