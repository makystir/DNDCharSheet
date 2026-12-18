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
 * Label and number-key shortcut for each DM page. The single source for the DM
 * navigation (listed in this order, with keys 1-9, then P for Play, F for Reference, B for Bastions, then 0), its shortcut handler, the command palette entries and the
 * shortcuts overlay, so they cannot drift apart.
 */
export const DM_PAGE_INFO: ReadonlyArray<{ id: DmPage; label: string; shortcut: string }> = [
  { id: 'campaign', label: 'Campaign', shortcut: '1' },
  { id: 'play', label: 'Play', shortcut: 'p' },
  { id: 'party', label: 'Party', shortcut: '2' },
  { id: 'encounter', label: 'Encounter', shortcut: '3' },
  { id: 'library', label: 'Library', shortcut: '4' },
  { id: 'journal', label: 'Journal', shortcut: '5' },
  { id: 'generators', label: 'Generators', shortcut: '6' },
  { id: 'treasure', label: 'Treasure', shortcut: '7' },
  { id: 'xp', label: 'Party XP', shortcut: '8' },
  { id: 'prices', label: 'Prices', shortcut: '9' },
  { id: 'reference', label: 'Reference', shortcut: 'f' },
  { id: 'bastion', label: 'Bastions', shortcut: 'b' },
  { id: 'settings', label: 'Settings', shortcut: '0' },
];

/**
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
