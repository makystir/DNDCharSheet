/**
 * Pure logic for hash-based routing. Parses and formats URL hash strings for
 * page navigation. Ported from the WFRP shell, narrowed to the D&D tab set.
 */

export const VALID_PAGES = [
  'character',
  'combat',
  'inventory',
  'spells',
  'advancement',
  'companions',
  'settings',
] as const;

/**
 * The set of valid top-level pages. Identical union to `PageSection` (the nav
 * source of truth); the parser returns `ValidPage` and callers cast to
 * `PageSection` where a component prop requires it.
 */
export type ValidPage = (typeof VALID_PAGES)[number];

/**
 * Per-page default sub-tab, for callers that want to normalise a bare page hash
 * to its default sub-tab. Only the Character page has sub-tabs this stage; the
 * page itself owns the actual resolution, so this map is advisory.
 */
export const PAGE_DEFAULT_SUBTABS: Partial<Record<ValidPage, string>> = {
  character: 'identity',
  spells: 'summary',
  companions: 'companions',
};

/**
 * Parse a URL hash string into a page, an optional sub-tab and an optional anchor.
 * - Strips a leading '#', lowercases the first path segment, and validates it
 *   against VALID_PAGES.
 * - The second `/subtab` segment is returned verbatim (or `null` when absent);
 *   sub-tab validity is the owning page's concern, not the parser's.
 * - The third `/anchor` segment names an element `fix-<anchor>` to scroll to
 *   (`#page/subTab/anchor`, or `#page//anchor` when there is no sub-tab). Old
 *   hashes without it parse exactly as before with `anchor: null`.
 * - An empty or unknown hash falls back to the default page ('character') with
 *   a `null` sub-tab and anchor (an invalid page discards the other segments).
 */
export function parseHash(hash: string): { page: ValidPage; subTab: string | null; anchor: string | null } {
  const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!stripped) {
    return { page: 'character', subTab: null, anchor: null };
  }
  const segments = stripped.split('/');
  const rawPage = segments[0]?.toLowerCase() ?? '';
  const rawSubTab = segments[1] ?? null;
  const rawAnchor = segments[2] ?? null;
  // Invalid page: fall back to character and discard the other segments.
  if (!VALID_PAGES.includes(rawPage as ValidPage)) {
    return { page: 'character', subTab: null, anchor: null };
  }
  // An empty-string segment (e.g. trailing slash) coerces to null.
  return { page: rawPage as ValidPage, subTab: rawSubTab || null, anchor: rawAnchor || null };
}
/**
 * Format a page, optional sub-tab and optional anchor into a URL hash string.
 * - `#<page>` with neither, `#<page>/<subtab>` with a sub-tab,
 *   `#<page>/<subtab>/<anchor>` with both and `#<page>//<anchor>` with an anchor only.
 */
export function formatHash(page: string, subTab?: string | null, anchor?: string | null): string {
  if (anchor) {
    return `#${page}/${subTab ?? ''}/${anchor}`;
  }
  if (subTab) {
    return `#${page}/${subTab}`;
  }
  return `#${page}`;
}