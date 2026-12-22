import type { Character } from '../types/character';

/** The one phrase every "add one" entry uses: Quick tools, the palette, the Overview and Combat links, the guide. */
export const ADD_COMPANION_TEXT = 'Add a companion, mount or hireling';

/** Where those entries go: the Companions page, Creatures tab (the hash route #companions keeps working). */
export const COMPANIONS_HASH = '#companions/creatures';

/**
 * True when the character tracks anyone on the Companions page: a companion or mount, a hireling, an NPC
 * party member or a sidekick. The Companions nav item shows only then (or while that page is open); the page
 * itself is reachable by hash, palette, Quick tools and the links above either way.
 */
export function hasCompanionRecords(character: Character | undefined): boolean {
  if (!character) return false;
  return (
    (character.companions?.length ?? 0) > 0 ||
    (character.hirelings?.length ?? 0) > 0 ||
    (character.npcPartyMembers?.length ?? 0) > 0 ||
    (character.sidekicks?.length ?? 0) > 0
  );
}
