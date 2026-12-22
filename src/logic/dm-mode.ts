/**
 * Dungeon Master mode: the on/off setting and the DM hash routes.
 *
 * DM mode is an app-level setting (like the theme), stored on this device. When
 * it is on, the app opens to the DM workspace and the player sheet becomes a
 * secondary area reached from the DM navigation.
 */
export const DM_MODE_KEY = 'dnd-dm-mode';

export function readDmMode(): boolean {
  try {
    return localStorage.getItem(DM_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeDmMode(on: boolean): void {
  try {
    localStorage.setItem(DM_MODE_KEY, String(on));
  } catch {
    // Private browsing or storage full: the in-memory state still applies.
  }
}

/** The current time in ms, for event handlers (a component cannot call Date.now while rendering). */
export function clockNow(): number {
  return Date.now();
}

import type { OptionalRuleId } from './dm-rules';

export const DM_PAGES = ['campaign', 'play', 'party', 'encounter', 'library', 'journal', 'generators', 'treasure', 'xp', 'prices', 'reference', 'bastion', 'settings'] as const;
export type DmPage = (typeof DM_PAGES)[number];
export const DEFAULT_DM_PAGE: DmPage = 'party';
/** The pages that only show while an optional rule is on, and the rule that shows them. */
export const DM_RULE_GATED_PAGES: Partial<Record<DmPage, OptionalRuleId>> = { bastion: 'bastions' };
/** True when a page is available given which optional rules are on (pages without a rule always are). */
export function isDmPageVisible(page: DmPage, rules: Partial<Record<OptionalRuleId, boolean>>): boolean {
  const rule = DM_RULE_GATED_PAGES[page];
  return rule === undefined || rules[rule] === true;
}

/**
 * Label and key shortcut for each DM page, in navigation order (the order of the groups in DM_NAV_GROUPS). The single
 * source for the DM navigation, its shortcut handler, the command palette entries and the shortcuts overlay, so they
 * cannot drift apart. The number keys 1-9 and 0 follow that order and skip the pages that keep a letter (P for Play,
 * B for Bastions, F for Reference); DM_MOVED_KEYS lists the keys that changed when the navigation was grouped.
 */
export const DM_PAGE_INFO: ReadonlyArray<{ id: DmPage; label: string; shortcut: string }> = [
  { id: 'campaign', label: 'Campaign', shortcut: '1' },
  { id: 'journal', label: 'Journal', shortcut: '2' },
  { id: 'generators', label: 'Generators', shortcut: '3' },
  { id: 'treasure', label: 'Treasure', shortcut: '4' },
  { id: 'play', label: 'Play', shortcut: 'p' },
  { id: 'encounter', label: 'Encounter', shortcut: '5' },
  { id: 'party', label: 'Party', shortcut: '6' },
  { id: 'xp', label: 'Party XP', shortcut: '7' },
  { id: 'bastion', label: 'Bastions', shortcut: 'b' },
  { id: 'library', label: 'Library', shortcut: '8' },
  { id: 'prices', label: 'Prices', shortcut: '9' },
  { id: 'reference', label: 'Reference', shortcut: 'f' },
  { id: 'settings', label: 'Settings', shortcut: '0' },
];
/** The DM navigation headings over the same routes (no URL changes). Bastions shows only while its rule is on. */
export const DM_NAV_GROUPS: ReadonlyArray<{ id: string; label: string; pages: readonly DmPage[] }> = [
  { id: 'prep', label: 'Prep', pages: ['campaign', 'journal', 'generators', 'treasure'] },
  { id: 'run', label: 'Run', pages: ['play', 'encounter', 'party', 'xp', 'bastion'] },
  { id: 'lookup', label: 'Look up', pages: ['library', 'prices', 'reference'] },
  { id: 'manage', label: 'Manage', pages: ['settings'] },
];
/** Number keys that open a different page than before the navigation was grouped. The shortcuts overlay says so once. */
export const DM_MOVED_KEYS: ReadonlyArray<{ key: string; was: DmPage; now: DmPage }> = [
  { key: '2', was: 'party', now: 'journal' },
  { key: '3', was: 'encounter', now: 'generators' },
  { key: '4', was: 'library', now: 'treasure' },
  { key: '5', was: 'journal', now: 'encounter' },
  { key: '6', was: 'generators', now: 'party' },
  { key: '7', was: 'treasure', now: 'xp' },
  { key: '8', was: 'xp', now: 'library' },
];
/** The label of a DM page. */
export function dmPageLabel(page: DmPage): string {
  return DM_PAGE_INFO.find((p) => p.id === page)?.label ?? page;
}/**
 * Where the current hash points while DM mode is on. `#dm/<page>` is a DM page,
 * an empty hash is the DM home, and any player page hash (`#character`,
 * `#combat`, ...) is the player area. A `#view/...` link is handled before this.
 */
export type DmRoute = { area: 'dm'; page: DmPage } | { area: 'player' };

export function parseDmRoute(hash: string): DmRoute {
  const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
  if (stripped === '' || stripped === 'dm') return { area: 'dm', page: DEFAULT_DM_PAGE };
  const [first, second] = stripped.split('/');
  if (first?.toLowerCase() === 'dm') {
    const page = (second ?? '').toLowerCase();
    return { area: 'dm', page: (DM_PAGES as readonly string[]).includes(page) ? (page as DmPage) : DEFAULT_DM_PAGE };
  }
  return { area: 'player' };
}

export function formatDmHash(page: DmPage): string {
  return `#dm/${page}`;
}
