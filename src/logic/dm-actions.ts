import type { DmPage } from './dm-mode';

/** In-session tasks the Dungeon Master workspace can start from the command palette or a per-page key. */
export type DmCommandId =
  | 'add-combatants'
  | 'show-order'
  | 'next-turn'
  | 'new-session'
  | 'quick-note'
  | 'roll-npc'
  | 'copy-recap'
  | 'export-campaign'
  | 'duplicate-campaign'
  | 'import-campaign-pack'
  | 'export-campaign-pack'
  | 'dm-lookup';

export interface DmCommandInfo {
  id: DmCommandId;
  /** The page the command runs on; the shell goes there first when needed. */
  page: DmPage;
  /** Palette name. */
  label: string;
  /** Palette and shortcut overlay description. */
  description: string;
  /** Per-page key (a single letter, no modifier), pressed on that page while no field has focus. Absent: palette only. */
  key?: string;
  /** True for a command that opens over whatever page is showing (the DM lookup overlay): the shell does not change page. */
  anyPage?: boolean;
}

/**
 * The commands, in palette order. Per-page letters never clash with the page keys (digits) or with browser
 * keys, which all need Ctrl, Alt or Command. The same letter may serve different pages (N).
 */
export const DM_COMMANDS: readonly DmCommandInfo[] = [
  { id: 'next-turn', page: 'encounter', label: 'Next turn', description: 'Move the open fight to the next turn.', key: 'n' },
  { id: 'add-combatants', page: 'encounter', label: 'Add combatants to the encounter', description: 'Open the Add combatants dialog.', key: 'a' },
  { id: 'show-order', page: 'encounter', label: 'Show the Initiative order to the table', description: 'Open a full-screen turn order for the players, with names only.', key: 't' },
  { id: 'new-session', page: 'journal', label: 'New session note', description: 'Start a new session entry in the journal.', key: 'n' },
  { id: 'quick-note', page: 'journal', label: 'Quick note', description: 'Type a line to add to the latest session note.', key: 'q' },
  { id: 'roll-npc', page: 'generators', label: 'Roll a quick NPC', description: 'Generate an NPC with the Quick NPC options.' },
  { id: 'copy-recap', page: 'campaign', label: 'Copy the Previously on recap', description: 'Copy the latest session recap, open quests and last encounter.', key: 'r' },
  { id: 'export-campaign', page: 'campaign', label: 'Export this campaign', description: 'Download the open campaign as its own file.', key: 'e' },
  { id: 'duplicate-campaign', page: 'campaign', label: 'Duplicate this campaign', description: 'Make a copy of the open campaign.' },
  { id: 'import-campaign-pack', page: 'campaign', label: 'Import campaign pack', description: 'Open the dialog that imports a campaign pack made by Claude.' },
  { id: 'export-campaign-pack', page: 'campaign', label: 'Export campaign pack', description: 'Download the open campaign as a campaign pack that Claude can read.' },
  { id: 'dm-lookup', page: 'play', label: 'DM lookup', description: 'Search places, NPCs, quests, factions, threads, encounters and tables in a window over the current page (Ctrl+Shift+K).', anyPage: true },
];

/** The browser event the App raises when the palette picks a command; the DM shell listens for it. */
export const DM_COMMAND_EVENT = 'dm-command';

/** Prefix of the palette action key that carries a command id. */
export const DM_ACTION_PREFIX = 'dm:';

export function dmCommandById(id: string): DmCommandInfo | undefined {
  return DM_COMMANDS.find((c) => c.id === id);
}

/** The command a letter runs on a page, if any. Case is ignored. */
export function dmCommandForKey(page: DmPage, key: string): DmCommandInfo | undefined {
  const k = key.toLowerCase();
  return DM_COMMANDS.find((c) => c.page === page && c.key === k);
}

/** A command waiting for its page. A new object each time, so the same command can run twice. */
export interface DmCommandRequest {
  id: DmCommandId;
}
