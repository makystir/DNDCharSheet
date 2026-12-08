/**
 * The single completeness model: everything a character still owes, in one list.
 *
 * The Level Up badge, the creation wizard (Finish gating, step notices, Review
 * "Still open"), the Overview "Finish setting up" card and, later, the Assistant
 * all read this list, so they always agree. Nothing here is a game rule: each
 * item comes from the logic module that owns the rule (class choices, starting
 * choices, weapon mastery, expertise, feat slots, spell picks, ...). What this
 * module adds is the severity, the citation, the fix target and the split
 * between what blocks the wizard and what only counts in the badge.
 *
 * Severity rules (decisions of the assistant-fixes plan):
 * - `countsInBadge` is true exactly when `severity !== 'info'`.
 * - `required` and `recommended` items can only be snoozed in the Assistant;
 *   `info` items can be dismissed.
 * - In `mode: 'wizard'` the wizard-only items (creation languages, Human
 *   Versatile, background tool, background feat picks) are `required` and block
 *   Finish. In `mode: 'sheet'` they are `recommended` and never block.
 * - Spell picks are `required` and equipment gaps are `recommended`, but neither
 *   blocks Finish (wizard audit decision Q1).
 */

import type { PageSection } from '../components/layout/navItems';
import type { Character } from '../types/character';
import type { CreationDraftExtras, ReviewEditTarget } from './creation-open-items';

export type CompletenessArea = 'origin' | 'class' | 'level' | 'spells' | 'proficiency' | 'equipment';

export type CompletenessSeverity = 'required' | 'recommended' | 'info';

/** Where the player fixes an item: a page, an optional sub-tab and an optional anchor (anchors arrive with FEAT-003). */
export interface CompletenessFix {
  page: PageSection;
  subTab?: string;
  anchor?: string;
}

export interface CompletenessItem {
  /** Stable id, unique within one result: `choice:<key>`, `slot:feat:<level>:<classId>`, `subclass:<classId>`, `mastery`, ... */
  id: string;
  area: CompletenessArea;
  severity: CompletenessSeverity;
  /** Short name of the open item, e.g. "Weapon Mastery". */
  label: string;
  /** What is missing and why, in words that complete "To finish: ...". */
  reason: string;
  /** The rule behind the item, as a book and section. */
  citation: string;
  /** Picks made and picks owed, for counted items. */
  have?: number;
  need?: number;
  /** The class the item belongs to, when it belongs to one. */
  classId?: string;
  /** One-tap fix target on the sheet. */
  fix: CompletenessFix;
  /** Whether the item adds to the Level Up badge (true exactly when severity is not `info`). */
  countsInBadge: boolean;
  /** Whether the wizard refuses Finish while the item is open (only in `mode: 'wizard'`). */
  blocksWizardFinish: boolean;
  /** The wizard step that owns the choice (the Review Edit button target). */
  wizardStep?: ReviewEditTarget;
  /** Whether the choice can be made on the sheet once the character exists. */
  sheetEditable: boolean;
  /** The id the wizard's open-items list used before this model existed (kept so wizard test ids do not change). */
  wizardId?: string;
}

export interface CompletenessOptions {
  /** `wizard` judges a character as the wizard would create it; `sheet` (default) judges a saved character. */
  mode?: 'wizard' | 'sheet';
  /** Wizard-only state the built character does not show yet (equipment option and picks). */
  wizardExtras?: CreationDraftExtras;
}

/**
 * Every open item for a character, required first. Pure. (Stub: the implementation lands with the
 * golden tests in FEAT-002 step 2.3.)
 */
export function characterCompleteness(_character: Character, _opts: CompletenessOptions = {}): CompletenessItem[] {
  return [];
}
