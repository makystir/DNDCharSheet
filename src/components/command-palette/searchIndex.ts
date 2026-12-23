import type { Character } from '../../types/character';
import { NAV_ITEMS, visibleNavItems } from '../../components/layout/navItems';
import type { PageSection } from '../../components/layout/navItems';
import { CONDITIONS } from '../../data/conditions';
import { fuzzyMatch } from './fuzzyMatch';
import { DM_PAGE_INFO, DM_RULE_GATED_PAGES } from '../../logic/dm-mode';
import type { DmPage } from '../../logic/dm-mode';
import { DM_ACTION_PREFIX, DM_COMMANDS } from '../../logic/dm-actions';
import { ADD_COMPANION_TEXT } from '../../logic/companion-presence';

// ─── Search Index (D&D 5.5e / 2024) ───────────────────────────────────────────
//
// FRAMEWORK ported from PWACharSheet's command-palette/searchIndex.ts (the
// SearchableEntity / scoring / grouping machinery is system-agnostic); the
// ENTRIES are D&D-specific:
//   - a "Go to <page>" navigation command per visible PageSection (Spells is
//     gated on isSpellcaster via visibleNavItems — the same filter the nav
//     uses, so no dead 'spells' command is offered to a non-caster), and
//   - a small set of app actions, and
//   - D&D condition reference entries (paraphrased content already in the repo;
//     no verbatim rulebook transcription — this is app-level search).

// ─── Entity Types ────────────────────────────────────────────────────────────

export type EntityType =
  | 'page'
  | 'action'
  | 'condition'
  | 'journal'
  | 'creature'
  | 'table'
  | 'thread'
  | 'encounter'
  | 'spell'
  | 'feature'
  | 'feat'
  | 'item'
  | 'note';

/** The entity types built from the open character's own sheet (FEAT-007): spells, features, feats, items, notes. */
export const CHARACTER_ENTITY_TYPES: readonly EntityType[] = ['spell', 'feature', 'feat', 'item', 'note'];


/** The entity types built from the Dungeon Master's own data (journal, tables, Library creatures). */
export const DM_ENTITY_TYPES: readonly EntityType[] = ['journal', 'table', 'thread', 'encounter', 'creature'];

/** At most this many results of each journal, table, creature or character type, so one type cannot fill the list. */
export const MAX_DM_RESULTS_PER_TYPE = 8;

/** Types matched by whole words (substrings) in their full text rather than by scattered letters. */
const TEXT_ENTITY_TYPES: readonly EntityType[] = [...DM_ENTITY_TYPES, ...CHARACTER_ENTITY_TYPES];

// ─── Display Data Interfaces ─────────────────────────────────────────────────

export interface PageDisplayData {
  type: 'page';
  /** The page this command navigates to. */
  page: PageSection;
  hint?: string;
}

export interface DmPageDisplayData {
  type: 'dm-page';
  /** The Dungeon Master page this command navigates to. */
  page: DmPage;
  hint: string;
}

export interface ActionDisplayData {
  type: 'action';
  /** A stable action key the palette consumer dispatches. */
  action: string;
  description: string;
}

export interface ConditionDisplayData {
  type: 'condition';
  description: string;
  effects: string;
  endsWhen: string;
}

/** A journal entry, table or Library creature in the Dungeon Master's data; selecting it opens it. */
export interface DmEntityDisplayData {
  type: 'dm-entity';
  entityType: 'journal' | 'creature' | 'table' | 'thread' | 'encounter';
  /** Journal note id, Library key, table id, story thread id, or encounter id. */
  target: string;
  /** One line shown under the name. */
  summary: string;
  /** A longer excerpt for the detail view. */
  detail: string;
}

/** A spell, feature, feat, item or note of the open character; selecting it opens its full text in the detail view. */
export interface CharacterEntityDisplayData {
  type: 'character-entity';
  entityType: 'spell' | 'feature' | 'feat' | 'item' | 'note';
  /** One line shown under the name. */
  summary: string;
  /** The full labelled text, the same as the content tooltip shows. */
  sections: { label: string; text: string }[];
}

export type EntityDisplayData =
  | PageDisplayData
  | DmPageDisplayData
  | ActionDisplayData
  | ConditionDisplayData
  | DmEntityDisplayData
  | CharacterEntityDisplayData;

// ─── Searchable Entity ───────────────────────────────────────────────────────

export interface SearchableEntity {
  id: string;
  name: string;
  type: EntityType;
  searchText: string; // pre-computed: name + description concatenated, lowercased
  displayData: EntityDisplayData;
}

// ─── Mapper Helpers ────────────────────────────────────────────────────────

function safe(value: string | undefined | null): string {
  return value ?? '';
}

// ─── Page navigation commands ────────────────────────────────────────────────

/**
 * The "Go to <page>" commands for the character currently loaded. Built from
 * the SAME visibleNavItems filter the Navigation uses, so a non-caster is never
 * offered a dead 'spells' command (integration point 1). When no character is
 * loaded, every unconditional page is still offered.
 */
function buildPageEntries(character: Character | undefined): SearchableEntity[] {
  const items = visibleNavItems(character);
  return items.map((item) => ({
    id: `page-${item.id}`,
    name: `Go to ${item.label}`,
    type: 'page' as const,
    searchText: `go to ${item.label} ${safe(item.subTabHint)} ${safe(item.searchAliases)}`.toLowerCase(),
    displayData: {
      type: 'page',
      page: item.id,
      hint: item.subTabHint,
    },
  }));
}

// ─── App action commands ──────────────────────────────────────────────────────

interface ActionDef {
  action: string;
  name: string;
  description: string;
}

/**
 * App-level actions the palette can run. Kept small and app-appropriate (no
 * rules math). The palette consumer maps `action` to the real handler.
 */
const ACTION_DEFS: ActionDef[] = [
  {
    action: 'toggle-theme',
    name: 'Toggle theme',
    description: 'Switch between the dark and light colour themes.',
  },
  {
    action: 'manage-characters',
    name: 'Manage characters',
    description: 'Open the character manager to switch, rename, duplicate, or create a character.',
  },
  {
    action: 'open-settings',
    name: 'Open settings',
    description: 'Go to the Settings page for theme, sharing with your DM, saving to a file, and restoring from a file.',
  },
  {
    action: 'open-help',
    name: 'Open help',
    description: 'Start here: short answers for using the sheet, the words the app uses, and the full user guide.',
  },
];
/**
 * Player actions that act on the active character (UX report P9, P10, P14). They need a character, so they are
 * left out when none is loaded. The shell maps each key to the same handler the action sheet uses.
 */
const CHARACTER_ACTION_DEFS: ActionDef[] = [
  {
    action: 'short-rest',
    name: 'Take a short rest',
    description: 'Open the Short Rest dialog: spend Hit Dice and see what recovers.',
  },
  {
    action: 'long-rest',
    name: 'Take a long rest',
    description: 'Open the Long Rest dialog: see what resets before you confirm.',
  },
  {
    action: 'undo',
    name: 'Undo last change',
    description: 'Revert the most recent edit to the character (Hit Points, slots, resources, conditions).',
  },
  {
    action: 'redeem-code',
    name: 'Redeem a code from your DM',
    description: 'Paste an item, handout or award code from your Dungeon Master.',
  },
  {
    action: 'roll-check',
    name: 'Roll a check',
    description: 'Open the d20 roller with Advantage, Disadvantage and an optional DC.',
  },
  {
    action: 'add-note',
    name: 'Add a note',
    description: 'Jot down an NPC name, clue or loot. It is saved with this character.',
  },
  {
    action: 'add-companion',
    name: ADD_COMPANION_TEXT,
    description: 'Open the Companions page to add a pet, familiar, steed, hireling, NPC party member or sidekick.',
  },
  {
    action: 'roll-history',
    name: 'Roll history',
    description: 'Open the log of your recent rolls.',
  },
];


/** The palette entry that goes to one DM page (the Dungeon Master workspace's "Go to <page>" commands). */
export function buildDmPageEntry(info: (typeof DM_PAGE_INFO)[number]): SearchableEntity {
  return {
    id: `dm-page-${info.id}`,
    name: `Go to ${info.label}`,
    type: 'page' as const,
    searchText: `go to ${info.label} dungeon master dm`.toLowerCase(),
    displayData: {
      type: 'dm-page',
      page: info.id,
      hint: `Press ${info.shortcut}`,
    },
  };
}
/** Pages tied to an optional rule are left out: they are added with the Dungeon Master entries while the rule is on. */
function buildDmPageEntries(): SearchableEntity[] {
  return DM_PAGE_INFO.filter((info) => !DM_RULE_GATED_PAGES[info.id]).map(buildDmPageEntry);
}

/** The Dungeon Master's in-session commands (next turn, quick note, ...), run through the palette's action path. */
function buildDmCommandEntries(): SearchableEntity[] {
  return DM_COMMANDS.map((cmd) => {
    const pageLabel = DM_PAGE_INFO.find((p) => p.id === cmd.page)?.label ?? cmd.page;
    const description = cmd.anyPage ? cmd.description : `${cmd.description} On the ${pageLabel} page${cmd.key ? `, press ${cmd.key.toUpperCase()}` : ''}.`;
    return {
      id: `dm-command-${cmd.id}`,
      name: cmd.label,
      type: 'action' as const,
      searchText: `${cmd.label} ${description} dungeon master dm`.toLowerCase(),
      displayData: { type: 'action' as const, action: `${DM_ACTION_PREFIX}${cmd.id}`, description },
    };
  });
}

/** Actions that make sense in the Dungeon Master workspace (no character is loaded there). */
const DM_ACTIONS = new Set(['toggle-theme']);

function buildActionEntries(dmMode: boolean, hasCharacter: boolean): SearchableEntity[] {
  const defs = hasCharacter && !dmMode ? [...ACTION_DEFS, ...CHARACTER_ACTION_DEFS] : ACTION_DEFS;
  return defs.filter((def) => !dmMode || DM_ACTIONS.has(def.action)).map((def) => ({
    id: `action-${def.action}`,
    name: def.name,
    type: 'action' as const,
    searchText: `${def.name} ${def.description}`.toLowerCase(),
    displayData: {
      type: 'action',
      action: def.action,
      description: def.description,
    },
  }));
}

// ─── Condition reference entries ──────────────────────────────────────────────

function buildConditionEntries(): SearchableEntity[] {
  return CONDITIONS.map((condition) => {
    const name = safe(condition.name);
    const description = safe(condition.description);
    const effects = condition.effects.join(' ');
    return {
      id: `condition-${condition.id}`,
      name,
      type: 'condition' as const,
      searchText: `${name} ${description} ${effects}`.toLowerCase(),
      displayData: {
        type: 'condition',
        description,
        effects,
        endsWhen: safe(condition.endsWhen),
      },
    };
  });
}

// ─── Search Result Types ─────────────────────────────────────────────────────

export interface SearchResultEntry {
  entity: SearchableEntity;
  score: number;
  nameMatchRanges: [number, number][];
}

export interface GroupedResults {
  groups: ResultGroup[];
  totalCount: number;
}

export interface ResultGroup {
  type: EntityType;
  label: string;
  entries: SearchResultEntry[];
}

// ─── Build Search Index ──────────────────────────────────────────────────────

/**
 * Build the full searchable index. The page commands depend on the active
 * character (Spells is gated on isSpellcaster), so the character is threaded in;
 * actions and conditions are character-independent.
 */
export function buildSearchIndex(
  character?: Character,
  dmMode = false,
  dmEntities: SearchableEntity[] = [],
  characterEntities: SearchableEntity[] = [],
): SearchableEntity[] {
  return [
    ...(dmMode ? buildDmPageEntries() : buildPageEntries(character)),
    ...(dmMode ? buildDmCommandEntries() : []),
    ...buildActionEntries(dmMode, character !== undefined),
    ...buildConditionEntries(),
    // Dungeon Master entries (journal, tables, creatures) only exist in the DM workspace.
    ...(dmMode ? dmEntities : []),
    // The open character's own spells, features, feats, items and notes (player workspace only).
    ...(dmMode ? [] : characterEntities),
  ];
}

// ─── Search Execution ────────────────────────────────────────────────────────

const GROUP_ORDER: { type: EntityType; label: string }[] = [
  { type: 'page', label: 'Pages' },
  { type: 'action', label: 'Actions' },
  { type: 'spell', label: 'Your spells' },
  { type: 'feature', label: 'Your features' },
  { type: 'feat', label: 'Your feats' },
  { type: 'item', label: 'Your items' },
  { type: 'note', label: 'Your notes' },
  { type: 'journal', label: 'Journal' },
  { type: 'table', label: 'My tables' },
  { type: 'thread', label: 'Story threads' },
  { type: 'encounter', label: 'Encounters' },
  { type: 'creature', label: 'Creatures' },
  { type: 'condition', label: 'Conditions' },
];

/**
 * A match for a Dungeon Master entry: every word of the query must appear in its name or text (plain substrings, so a
 * word in a long journal body does not match by scattered letters). A name hit outranks a body hit.
 */
function dmEntityMatch(query: string, entity: SearchableEntity): { score: number; ranges: [number, number][] } | null {
  const words = query.split(/\s+/).filter(Boolean);
  if (words.length === 0 || !words.every((w) => entity.searchText.includes(w))) return null;
  const name = entity.name.toLowerCase();
  const inName = words.every((w) => name.includes(w));
  const ranges: [number, number][] = [];
  if (inName) {
    for (const w of words) {
      const at = name.indexOf(w);
      ranges.push([at, at + w.length]);
    }
  }
  const prefix = name.startsWith(words[0]) ? 20 : 0;
  return { score: inName ? 100 + prefix : 10, ranges };
}

export function searchEntities(
  index: SearchableEntity[],
  query: string,
  maxResults = 50,
): GroupedResults {
  const normalizedQuery = query.toLowerCase().trim();

  if (normalizedQuery.length === 0) {
    return { groups: [], totalCount: 0 };
  }

  // Score all entries against the query
  const scored: SearchResultEntry[] = [];

  for (const entity of index) {
    if (TEXT_ENTITY_TYPES.includes(entity.type)) {
      const hit = dmEntityMatch(normalizedQuery, entity);
      if (hit) scored.push({ entity, score: hit.score, nameMatchRanges: hit.ranges });
      continue;
    }
    // Match against name with 2x score multiplier
    const nameMatch = fuzzyMatch(normalizedQuery, entity.name.toLowerCase());
    // Match against searchText (which already includes name + description, lowercased)
    const textMatch = fuzzyMatch(normalizedQuery, entity.searchText);

    // Take the higher score
    let bestScore: number | null = null;
    let nameMatchRanges: [number, number][] = [];

    if (nameMatch && textMatch) {
      const nameScore = nameMatch.score * 2;
      if (nameScore >= textMatch.score) {
        bestScore = nameScore;
        nameMatchRanges = nameMatch.ranges;
      } else {
        bestScore = textMatch.score;
        // If text match is better, still try to get name ranges for highlighting
        nameMatchRanges = nameMatch.ranges;
      }
    } else if (nameMatch) {
      bestScore = nameMatch.score * 2;
      nameMatchRanges = nameMatch.ranges;
    } else if (textMatch) {
      bestScore = textMatch.score;
      nameMatchRanges = [];
    }

    if (bestScore !== null) {
      scored.push({ entity, score: bestScore, nameMatchRanges });
    }
  }

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  // Cap at maxResults, and each Dungeon Master type at its own limit
  const perType = new Map<EntityType, number>();
  const capped: SearchResultEntry[] = [];
  for (const entry of scored) {
    if (capped.length >= maxResults) break;
    const t = entry.entity.type;
    if (TEXT_ENTITY_TYPES.includes(t)) {
      const n = perType.get(t) ?? 0;
      if (n >= MAX_DM_RESULTS_PER_TYPE) continue;
      perType.set(t, n + 1);
    }
    capped.push(entry);
  }

  // Group by entity type in fixed order
  const groups: ResultGroup[] = [];

  for (const { type, label } of GROUP_ORDER) {
    const entries = capped.filter((entry) => entry.entity.type === type);
    if (entries.length > 0) {
      groups.push({ type, label, entries });
    }
  }

  return { groups, totalCount: capped.length };
}

// Re-export NAV_ITEMS consumers may want alongside the index.
export { NAV_ITEMS };
