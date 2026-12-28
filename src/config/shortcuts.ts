import { NAV_ITEMS } from '../components/layout/navItems';
import { DM_MOVED_KEYS, DM_NAV_GROUPS, DM_PAGE_INFO, DM_RULE_GATED_PAGES, dmPageLabel } from '../logic/dm-mode';
import { DM_COMMANDS } from '../logic/dm-actions';

/**
 * Single source of truth for the app's keyboard shortcuts, surfaced by the
 * ShortcutsHelp overlay.
 *
 * FRAMEWORK ported from PWACharSheet's config/shortcuts.ts, re-themed to the
 * D&D app's actual bindings. Each entry mirrors a REAL handler wired elsewhere:
 * - Page-switch number keys come from `NAV_ITEMS` in
 *   `components/layout/navItems.ts` — the SAME array the keydown listener in
 *   `components/layout/Navigation.tsx` matches `event.key` against. Deriving
 *   them here guarantees the overlay stays in sync with the real bindings and
 *   does NOT register a second handler (integration point 2, approach (a):
 *   Navigation remains the sole owner of the number-key handler; this registry
 *   only DOCUMENTS those keys).
 * - Ctrl/Cmd+K opens the command palette (see command-palette/useCommandPalette.ts)
 *   — a NEW, non-conflicting binding.
 * - The shortcuts overlay itself is reachable via visible affordances (the nav
 *   Shortcuts button + the palette footer), so it is documented, not key-bound.
 *
 * If a handler's binding changes, update it here (or in `NAV_ITEMS`) so the
 * help overlay reflects reality.
 */

export interface KeyboardShortcut {
  /** Human-readable key combination, e.g. "1", "Ctrl / ⌘ + K". */
  keys: string;
  /** What the shortcut does. */
  description: string;
}

export interface ShortcutGroup {
  /** Section heading in the help overlay. */
  title: string;
  shortcuts: KeyboardShortcut[];
}

/** Page-switch shortcuts, derived from the navigation items themselves. */
const PAGE_SHORTCUTS: KeyboardShortcut[] = NAV_ITEMS.map((item) => ({
  keys: item.shortcut,
  description: `Go to ${item.label}${item.predicate || item.showInNav ? ' (only while it shows in the navigation)' : ''}`,
})).sort((a, b) => a.keys.localeCompare(b.keys, undefined, { numeric: true })); // display order only: by key (FI-6)

/** Global action shortcuts handled outside the navigation. */
const GLOBAL_SHORTCUTS: KeyboardShortcut[] = [
  // Ctrl/Cmd+K → toggles the command palette (see useCommandPalette.ts).
  { keys: 'Ctrl / ⌘ + K', description: 'Open search' },
  // Ctrl/Cmd+Z undoes the last recorded change (App.tsx keydown handler; stack depth 10, same as the Undo toast).
  { keys: 'Ctrl / \u2318 + Z', description: 'Undo the last change (not while typing in a field)' },
  { keys: '?', description: 'Show this list of shortcuts (not while typing in a field)' },
];

/** Dungeon Master page shortcuts, derived from DM_PAGE_INFO and listed under the navigation headings (the list DmShell's key handler matches against). */
const DM_PAGE_SHORTCUTS: KeyboardShortcut[] = DM_NAV_GROUPS.flatMap((group) =>
  group.pages.flatMap((id) => {
    const info = DM_PAGE_INFO.find((p) => p.id === id);
    if (!info) return [];
    return [
      {
        keys: info.shortcut,
        description: `Go to ${info.label}${DM_RULE_GATED_PAGES[info.id] ? ' (while its optional rule is on)' : ''}`,
      },
    ];
  }),
);
/** Number keys that moved when the DM pages were grouped, said once so an old habit does not open the wrong page unnoticed. */
const DM_MOVED_KEY_SHORTCUTS: KeyboardShortcut[] = DM_MOVED_KEYS.map((m) => ({
  keys: m.key,
  description: `Now ${dmPageLabel(m.now)} (it used to open ${dmPageLabel(m.was)})`,
}));/** Per-page keys, derived from DM_COMMANDS (the list DmShell's key handler matches against). Palette-only commands are left out. */
const DM_COMMAND_SHORTCUTS: KeyboardShortcut[] = DM_COMMANDS.flatMap((cmd) => {
  if (!cmd.key) return [];
  const page = DM_PAGE_INFO.find((p) => p.id === cmd.page)?.label ?? cmd.page;
  return [{ keys: cmd.key.toUpperCase(), description: `${page}: ${cmd.label.charAt(0).toLowerCase()}${cmd.label.slice(1)}` }];
});

/** Keys handled by the Play page itself (PlayPage.tsx, PlaySearch.tsx). */
const PLAY_SHORTCUTS: KeyboardShortcut[] = [
  { keys: '/', description: 'Play: focus the search' },
  { keys: '\u2191 / \u2193, Enter', description: 'Play: move through the results and open one as a card' },
  { keys: 'Alt + \u2190', description: 'Play: back to the previous scene' },
  { keys: 'Escape', description: 'Play: clear the search, then close the top card' },
  { keys: 'Alt + 1 \u2013 6', description: 'Play: choose the Places, NPCs, Encounters, Quests, Factions or Threads tab' },
];

/** Shortcut groups shown by the overlay while in the Dungeon Master workspace. */
export const DM_SHORTCUT_GROUPS: ShortcutGroup[] = [
  { title: 'Dungeon Master pages', shortcuts: DM_PAGE_SHORTCUTS },
  { title: 'Number keys that moved', shortcuts: DM_MOVED_KEY_SHORTCUTS },
  { title: 'On a page (not while typing in a field)', shortcuts: DM_COMMAND_SHORTCUTS },
  { title: 'On the Play page', shortcuts: PLAY_SHORTCUTS },
  {
    title: 'Actions',
    shortcuts: [
      { keys: 'Ctrl / \u2318 + K', description: 'Search your journal, tables, creatures, pages and actions' },
      { keys: 'Ctrl + Shift + K', description: 'DM lookup: find a place, NPC, quest or table over any page' },
      { keys: '?', description: 'Show this list of shortcuts (not while typing in a field)' },
    ],
  },
];

/** Grouped shortcut definitions consumed by the ShortcutsHelp overlay. */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  { title: 'Navigation', shortcuts: PAGE_SHORTCUTS },
  { title: 'Actions', shortcuts: GLOBAL_SHORTCUTS },
];
