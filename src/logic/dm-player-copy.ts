/**
 * The player version of a journal entry: clean text the DM can paste into a chat or a handout (campaign pack format 1.1).
 *
 * It is built from an allow list, never by removing secrets from the DM text, so a field added to an entry later cannot
 * leak by accident:
 *   - the name and the kind of entry;
 *   - the player text when there is one, otherwise the description, and only when the entry's visibility is "players";
 *   - the menu of a place, only when the place's visibility is "players".
 * Nothing else is read: no DM-only description (unless the DM marked the entry for the players and wrote no player text),
 * no room template (read-aloud, DM reality, threats), aliases, tags, memberships, stat block, quest giver, status,
 * source or ids. A [[link]] to an entry that is DM only is replaced, so its title does not leak.
 *
 * Pure logic: copying to the clipboard is the caller's job. There is no server and no shareable page in this version.
 */
import type { DmNote } from '../types/dm';
import { KIND_LABELS, parseBody, resolveLink } from './dm-journal';
import { placeMenuText } from './dm-menu';
import { placeKindLabel } from './dm-pack';
import { isPlayerVisible } from './dm-visibility';

/** Shown in place of a link to an entry the players may not see. */
export const HIDDEN_LINK_TEXT = '???';

/** Text with its [[links]] written as plain titles; a link to a DM-only entry becomes "???". */
function playerSafeText(text: string, journal: readonly DmNote[]): string {
  return parseBody(text)
    .map((s) => {
      if (s.type === 'text') return s.text;
      const target = resolveLink([...journal], s.title);
      return target && !isPlayerVisible(target) ? HIDDEN_LINK_TEXT : s.title;
    })
    .join('')
    .trim();
}

/** What the player copy says about the entry, apart from its name and kind. Empty when there is nothing to share. */
export function playerBody(note: DmNote, journal: readonly DmNote[]): string {
  if (note.kind === 'session') return '';
  const own = (note.playerText ?? '').trim();
  const source = own !== '' ? own : isPlayerVisible(note) ? note.body : '';
  return playerSafeText(source, journal);
}

/** True when the entry has a player version worth showing: player text, or the DM marked it for the players. */
export function hasPlayerVersion(note: DmNote, journal: readonly DmNote[]): boolean {
  if (note.kind === 'session') return false;
  return playerBody(note, journal) !== '' || (note.kind === 'location' && isPlayerVisible(note) && note.menu !== undefined);
}

/** The kind line of the copy: the kind of place for a place that has one, otherwise the kind of entry. */
function playerKindLabel(note: DmNote): string {
  return note.kind === 'location' && note.placeKind ? placeKindLabel(note.placeKind) : KIND_LABELS[note.kind];
}

/**
 * The clean text for the players, or undefined when the entry has no player version.
 * Format: "Name (Kind)", a blank line, the text, and for a public place its menu.
 */
export function playerVersionText(note: DmNote, journal: readonly DmNote[]): string | undefined {
  if (!hasPlayerVersion(note, journal)) return undefined;
  const parts = [`${note.title} (${playerKindLabel(note)})`];
  const body = playerBody(note, journal);
  if (body !== '') parts.push(body);
  if (note.kind === 'location' && isPlayerVisible(note) && note.menu) parts.push(placeMenuText(note.menu, note.title));
  return parts.join('\n\n');
}
