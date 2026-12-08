/**
 * Everything the character creation wizard still needs from the player, in one
 * model. The wizard (Next on Species, Finish, inline step warnings) and the Review
 * "Still open" list read it, so they always agree with the Overview card, the Level
 * Up badge and the Assistant.
 *
 * It is a view over the completeness model (logic/completeness.ts, mode `wizard`):
 * the items the wizard owns (those with a `wizardStep`), under the ids the wizard has
 * always used, split by `blocksWizardFinish` into `required` (blocks Finish) and
 * `warning` (shown, never blocks).
 *
 * Nothing here is a game rule: each count comes from the logic module that owns
 * it (species data, class choices, weapon mastery, starting choices, starting
 * equipment).
 *
 * PHB 2024 "Creating a Character" (steps 1-5): every choice a class, species and
 * background offers is made at creation, so a missing one is required. Spells and
 * equipment picks are warnings only (decision Q1: spell and equipment-choice gaps
 * do not block, they stay visible).
 */

import type { Character } from '../types/character';
import { characterCompleteness } from './completeness';
import type { CompletenessItem } from './completeness';
import { formatHash } from './hash-route';
import type { ClassOptionId } from './starting-equipment';
import { backgroundOpenItems, speciesOpenItems } from './origin-open-items';
import type { CreationOpenItem, ReviewEditTarget, VersatileState } from './origin-open-items';

export { backgroundOpenItems, speciesOpenItems };
export type { CreationOpenItem, ReviewEditTarget, VersatileState };

/** Wizard-only state the built character does not show yet. */
export interface CreationDraftExtras {
  /** The class equipment option chosen on the Equipment step. */
  classOption?: ClassOptionId;
  /** The picks made for "choose a type" entries of that option, keyed by entry. */
  classPicks?: Record<string, string>;
}

/** The sheet link old callers read: species sub-choices and Weapon Mastery can be made on the sheet. */
function sheetHrefFor(item: CompletenessItem): string | undefined {
  const onSheet = item.id === 'mastery' || (item.area === 'origin' && item.sheetEditable);
  return onSheet ? formatHash(item.fix.page, item.fix.subTab) : undefined;
}

type WizardItem = CompletenessItem & { wizardStep: ReviewEditTarget };

/**
 * Every open item for a character as the wizard would create it now. Required
 * items come first, in step order; warnings follow.
 */
export function creationOpenItems(character: Character, extras: CreationDraftExtras = {}): CreationOpenItem[] {
  const items = characterCompleteness(character, { mode: 'wizard', wizardExtras: extras }).filter(
    (item): item is WizardItem => item.wizardStep !== undefined,
  );
  const toOpenItem = (item: WizardItem): CreationOpenItem => {
    const sheetHref = sheetHrefFor(item);
    return {
      id: item.wizardId ?? item.id,
      kind: item.blocksWizardFinish ? 'required' : 'warning',
      label: item.label,
      reason: item.reason,
      editTarget: item.wizardStep,
      ...(item.have !== undefined ? { have: item.have } : {}),
      ...(item.need !== undefined ? { need: item.need } : {}),
      ...(sheetHref ? { sheetHref } : {}),
    };
  };
  return [...items.filter((i) => i.blocksWizardFinish), ...items.filter((i) => !i.blocksWizardFinish)].map(toOpenItem);
}
