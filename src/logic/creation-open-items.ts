/**
 * Everything the character creation wizard still needs from the player, in one
 * model. The wizard (Next on Species, Finish, inline step warnings), the Review
 * "Still open" list and the Overview "Finish setting up" card all read it, so
 * they always agree.
 *
 * Nothing here is a game rule: each count comes from the logic module that owns
 * it (species data, class choices, weapon mastery, starting choices, starting
 * equipment). What the model adds is the split between items that block Finish
 * (`required`) and items that only warn (`warning`).
 *
 * PHB 2024 "Creating a Character" (steps 1-5): every choice a class, species and
 * background offers is made at creation, so a missing one is required. Spells and
 * equipment picks are warnings only (decision Q1: spell and equipment-choice gaps
 * do not block, they stay visible).
 */

import type { Character } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { pendingCreationChoices } from './class-choices';
import { BACKGROUND_PICK_PREFIX, backgroundPickEntries } from './backgrounds';
import { fightingStyleSlots } from './feats';
import { pendingFeaturePicks, pendingSetupChoices } from './starting-choices';
import type { ClassOptionId } from './starting-equipment';
import { classEquipmentOptions, resolveOptionItems } from './starting-equipment';
import { backgroundFeatOwnChoices } from './origin-feats';
import { backgroundOpenItems, speciesOpenItems } from './origin-open-items';
import type { CreationOpenItem, ReviewEditTarget, VersatileState } from './origin-open-items';
import { masteryChoices } from './weapon-mastery';
import { PACT_TOME_CANTRIPS, PACT_TOME_RITUALS, pactTomePicks, pactTomeProgress } from './pact-tome';

export { backgroundOpenItems, speciesOpenItems };
export type { CreationOpenItem, ReviewEditTarget, VersatileState };

/** Wizard-only state the built character does not show yet. */
export interface CreationDraftExtras {
  /** The class equipment option chosen on the Equipment step. */
  classOption?: ClassOptionId;
  /** The picks made for "choose a type" entries of that option, keyed by entry. */
  classPicks?: Record<string, string>;
}

/**
 * Every open item for a character as the wizard would create it now. Required
 * items come first, in step order; warnings follow.
 */
export function creationOpenItems(character: Character, extras: CreationDraftExtras = {}): CreationOpenItem[] {
  const required: CreationOpenItem[] = [];
  const warnings: CreationOpenItem[] = [];

  required.push(
    ...backgroundOpenItems(
      character.backgroundSelection?.id,
      character.backgroundSelection?.toolProficiency,
      backgroundFeatOwnChoices(character),
    ),
  );
  required.push(
    ...speciesOpenItems(
      character.species?.id,
      (character.species ?? {}) as unknown as Record<string, string | undefined>,
      character.languages?.chosen ?? [],
      {
        featId: character.species?.versatileFeat,
        picks: character.species?.versatileFeatChoices,
        backgroundFeatId: getBackground(character.backgroundSelection?.id)?.originFeatId,
      },
    ),
  );

  const setup = pendingSetupChoices(character);
  for (const item of setup) {
    if (item.kind === 'class-skills') {
      required.push({
        id: `class-skills-${item.classId ?? ''}`,
        kind: 'required',
        label: 'Class skills',
        reason: `pick ${item.need - item.have} more class ${item.need - item.have === 1 ? 'skill' : 'skills'}`,
        editTarget: 'skills',
        have: item.have,
        need: item.need,
      });
    }
  }

  // Class features (PHB 2024 level 1 features): Fighting Style, Divine / Primal Order, Invocations.
  for (const slot of fightingStyleSlots(character).filter((s) => s.filled === undefined)) {
    required.push({
      id: `fighting-style-${slot.key}`,
      kind: 'required',
      label: 'Fighting Style',
      reason: `choose a ${slot.className} Fighting Style`,
      editTarget: 'features',
      have: 0,
      need: 1,
    });
  }
  for (const choice of pendingCreationChoices(character)) {
    required.push({
      id: `choice-${choice.key}`,
      kind: 'required',
      label: choice.label,
      reason: `pick ${choice.remaining} more ${choice.label}`,
      editTarget: 'features',
      have: choice.chosen,
      need: choice.owed,
    });
  }
  const mastery = masteryChoices(character);
  if (mastery.cap > 0 && mastery.chosen.length < mastery.cap) {
    const left = mastery.cap - mastery.chosen.length;
    required.push({
      id: 'weapon-mastery',
      kind: 'required',
      label: 'Weapon Mastery',
      reason: `pick ${left} more Weapon Mastery ${left === 1 ? 'weapon' : 'weapons'}`,
      editTarget: 'features',
      have: mastery.chosen.length,
      need: mastery.cap,
      sheetHref: '#character/build',
    });
  }
  for (const pick of pendingFeaturePicks(character)) {
    const left = pick.need - pick.have;
    required.push({
      id: `feature-${pick.kind}-${pick.classId ?? ''}`,
      kind: 'required',
      label: pick.kind === 'expertise' ? 'Expertise' : 'Feature languages',
      reason:
        pick.kind === 'expertise'
          ? `pick ${left} more ${left === 1 ? 'skill' : 'skills'} for Expertise`
          : `pick ${left} more feature ${left === 1 ? 'language' : 'languages'}`,
      editTarget: 'features',
      have: pick.have,
      need: pick.need,
    });
  }

  // Pact of the Tome (PHB 2024 p.156): three cantrips and two level 1 Ritual spells are chosen when
  // the book appears, so a missing one is a required pick (WARL-07).
  const tome = pactTomeProgress(character);
  if (tome && tome.have < tome.need) {
    const picks = pactTomePicks(character);
    const parts: string[] = [];
    if (picks.cantrips.length < PACT_TOME_CANTRIPS) {
      const n = PACT_TOME_CANTRIPS - picks.cantrips.length;
      parts.push(`${n} ${n === 1 ? 'cantrip' : 'cantrips'}`);
    }
    if (picks.rituals.length < PACT_TOME_RITUALS) {
      const n = PACT_TOME_RITUALS - picks.rituals.length;
      parts.push(`${n} level 1 Ritual ${n === 1 ? 'spell' : 'spells'}`);
    }
    required.push({
      id: 'pact-of-the-tome',
      kind: 'required',
      label: 'Pact of the Tome',
      reason: `pick ${parts.join(' and ')} for your Book of Shadows`,
      editTarget: 'spells',
      have: tome.have,
      need: tome.need,
    });
  }

  // Warnings: spells and equipment choices never block (decision Q1).
  const spellLabel = { cantrips: 'cantrips', spellbook: 'spellbook spells', prepared: 'prepared spells' } as const;
  for (const item of setup) {
    if (item.kind === 'class-skills') continue;
    warnings.push({
      id: `${item.kind}-${item.classId ?? ''}`,
      kind: 'warning',
      label: `${item.className ? `${item.className} ` : ''}${spellLabel[item.kind]}`,
      reason: `${item.have} of ${item.need} ${spellLabel[item.kind]} chosen`,
      editTarget: 'spells',
      have: item.have,
      need: item.need,
    });
  }
  const classId = character.classes?.[0]?.id;
  if (classId && extras.classOption) {
    const option = classEquipmentOptions(classId).find((o) => o.id === extras.classOption);
    if (option) {
      for (const entry of resolveOptionItems(option, extras.classPicks ?? {}).missing) {
        warnings.push({
          id: `equipment-${entry}`,
          kind: 'warning',
          label: entry,
          reason: `you have not picked your ${entry} (you would start without it)`,
          editTarget: 'equipment',
        });
      }
    }
  }
  // A background package entry that offers a pick (Acolyte Holy Symbol, Wayfarer Gaming Set).
  const bgSel = character.backgroundSelection;
  const bg = getBackground(bgSel?.id);
  if (bg && bgSel?.equipmentChoice === 'A') {
    for (const entry of backgroundPickEntries(bg)) {
      if (extras.classPicks?.[BACKGROUND_PICK_PREFIX + entry]) continue;
      warnings.push({
        id: `background-equipment-${entry}`,
        kind: 'warning',
        label: entry,
        reason: `you have not picked your ${entry} (you would start without it)`,
        editTarget: 'equipment',
      });
    }
  }
  return [...required, ...warnings];
}
