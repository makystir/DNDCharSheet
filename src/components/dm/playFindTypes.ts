/**
 * The one type switcher of the Play page's Find panel. It filters the search results and, with the search box empty,
 * chooses what to browse. Alt+1 to Alt+8 pick a type and Alt+0 picks All (plain digits are the DM page keys).
 * Presentation only: no game rule and no calculated total here.
 */
import type { PlayEntryType } from '../../logic/dm-play-search';

export type FindType = 'all' | PlayEntryType;

export interface FindTab {
  id: FindType;
  label: string;
  /** Shown when the type has no entries to browse. */
  empty: string;
  /** The Alt+digit that picks it. */
  alt: number;
}

/** Order matters: Alt+1 to Alt+6 keep the order of the old Browse tabs. */
export const FIND_TABS: readonly FindTab[] = [
  { id: 'all', label: 'All', empty: '', alt: 0 },
  { id: 'place', label: 'Places', empty: 'No places yet.', alt: 1 },
  { id: 'npc', label: 'NPCs', empty: 'No NPCs yet.', alt: 2 },
  { id: 'encounter', label: 'Encounters', empty: 'No encounters yet.', alt: 3 },
  { id: 'quest', label: 'Quests', empty: 'No quests yet.', alt: 4 },
  { id: 'faction', label: 'Factions', empty: 'No factions yet.', alt: 5 },
  { id: 'thread', label: 'Threads', empty: 'No story threads yet.', alt: 6 },
  { id: 'table', label: 'Tables', empty: 'No tables yet.', alt: 7 },
  { id: 'note', label: 'Notes', empty: 'No notes yet.', alt: 8 },
];

/** One entry's kind, singular, for compact rows. */
export const KIND_LABEL: Record<PlayEntryType, string> = {
  place: 'Place',
  npc: 'NPC',
  quest: 'Quest',
  faction: 'Faction',
  thread: 'Thread',
  encounter: 'Encounter',
  table: 'Table',
  note: 'Note',
};

export function findTabForAlt(digit: number): FindTab | undefined {
  return FIND_TABS.find((t) => t.alt === digit);
}
