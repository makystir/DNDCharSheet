/**
 * Visibility of journal entries and encounters (campaign pack format 1.1): "dm" (the default) or "players", and the
 * player-safe text a DM can write next to the DM text.
 *
 * Leaf module: it imports only types, so dm-pack.ts, dm-sanitize.ts and the UI can all use it.
 *
 * There is no server and no shareable page in this version. "players" is a label the DM can filter on and that decides
 * what "Copy player version" may include (see dm-player-copy.ts). Nothing leaves the device by itself.
 */
import type { DmVisibility } from '../types/dm';

export const VISIBILITIES: readonly DmVisibility[] = ['dm', 'players'];

/** Longest player-safe text, in characters. */
export const PLAYER_TEXT_MAX = 4000;

export const VISIBILITY_INFO: Record<DmVisibility, { label: string; description: string }> = {
  dm: {
    label: 'DM only',
    description: 'Only you see this. It is never part of the text you copy for the players.',
  },
  players: {
    label: 'Players',
    description:
      'The players may see this. Its text is included when you press Copy player version, together with the player text if there is one. Nothing is sent anywhere: you paste the copy yourself.',
  },
};

/** The visibility of an entry. An entry without the field (every older save) is DM only. */
export function visibilityOf(entry: { visibility?: DmVisibility }): DmVisibility {
  return entry.visibility === 'players' ? 'players' : 'dm';
}

export function isPlayerVisible(entry: { visibility?: DmVisibility }): boolean {
  return visibilityOf(entry) === 'players';
}
