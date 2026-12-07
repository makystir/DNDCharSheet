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

import type { Character, FeatSelection } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { getFeat } from '../data/feats';
import { getSpecies } from '../data/species';
import type { SpeciesChoiceSpec } from '../data/species';
import { pendingCreationChoices } from './class-choices';
import { BACKGROUND_PICK_PREFIX, backgroundPickEntries } from './backgrounds';
import { fightingStyleSlots } from './feats';
import { CREATION_LANGUAGE_CHOICES } from './languages';
import { pendingFeaturePicks, pendingSetupChoices } from './starting-choices';
import type { ClassOptionId } from './starting-equipment';
import { classEquipmentOptions, resolveOptionItems } from './starting-equipment';
import { backgroundFeatOwnChoices, originFeatNeeds, originFeatProgress, versatileFeatAllowed } from './origin-feats';
import { masteryChoices } from './weapon-mastery';
import { PACT_TOME_CANTRIPS, PACT_TOME_RITUALS, pactTomePicks, pactTomeProgress } from './pact-tome';

/** The wizard steps an open item can send the player back to. */
export type ReviewEditTarget =
  | 'class'
  | 'background'
  | 'species'
  | 'skills'
  | 'features'
  | 'abilities'
  | 'spells'
  | 'details'
  | 'equipment';

export interface CreationOpenItem {
  /** Stable id, unique within one result (used as a React key and a test id). */
  id: string;
  /** `required` blocks Finish; `warning` is shown but never blocks. */
  kind: 'required' | 'warning';
  /** Short name of the open choice, e.g. "Elven Lineage". */
  label: string;
  /** What to do, in words that complete "To finish: ...". */
  reason: string;
  /** The wizard step that owns the choice (the Edit button target). */
  editTarget: ReviewEditTarget;
  /** Picks made and picks owed, for counted items. */
  have?: number;
  need?: number;
  /**
   * Where the same choice can be made on the sheet once the character exists.
   * Absent for choices that can only be made in the wizard (creation languages,
   * a background's tool).
   */
  sheetHref?: string;
}

/** Wizard-only state the built character does not show yet. */
export interface CreationDraftExtras {
  /** The class equipment option chosen on the Equipment step. */
  classOption?: ClassOptionId;
  /** The picks made for "choose a type" entries of that option, keyed by entry. */
  classPicks?: Record<string, string>;
}

/** The Species step's own required items: every sub-choice and the creation languages. */
/** Human Versatile as the wizard or a built character holds it. */
export interface VersatileState {
  featId?: string;
  /** The feat's own picks (tools, skills). */
  picks?: FeatSelection['choices'];
  /** The background's Origin feat, which Versatile may not repeat unless the feat is Repeatable. */
  backgroundFeatId?: string;
}

/** The open item for an Origin feat's proficiency picks (Crafter, Musician, Skilled), or none when complete. */
function originFeatPickItem(
  id: string,
  featId: string,
  picks: FeatSelection['choices'] | undefined,
  editTarget: ReviewEditTarget,
  source: string,
): CreationOpenItem[] {
  const { have, need } = originFeatProgress(featId, picks);
  if (have >= need) return [];
  const feat = getFeat(featId);
  const needs = originFeatNeeds(featId);
  if (needs.spellList) {
    // Magic Initiate (PHB 2024 p.201): two cantrips, one level 1 spell, a spellcasting ability.
    const s = picks?.spells;
    const missing: string[] = [];
    const cantrips = 2 - Math.min(2, s?.cantrips.length ?? 0);
    if (cantrips > 0) missing.push(`${cantrips} ${needs.spellList} ${cantrips === 1 ? 'cantrip' : 'cantrips'}`);
    if ((s?.level1.length ?? 0) < 1) missing.push(`1 level 1 ${needs.spellList} spell`);
    if (!s?.ability) missing.push('the spellcasting ability');
    return [
      {
        id,
        kind: 'required',
        label: `${feat?.name ?? featId} (${source})`,
        reason: `pick ${missing.join(', ')} for ${feat?.name ?? featId}`,
        editTarget,
        have,
        need,
      },
    ];
  }
  const kind =
    needs.skillsOrTools > 0 ? 'skills or tools' : featId === 'musician' ? 'Musical Instruments' : "Artisan's Tools";
  return [
    {
      id,
      kind: 'required',
      label: `${feat?.name ?? featId} (${source})`,
      reason: `pick ${need - have} more ${kind} for ${feat?.name ?? featId}`,
      editTarget,
      have,
      need,
    },
  ];
}

export function speciesOpenItems(
  speciesId: string | undefined,
  chosen: Readonly<Record<string, string | undefined>>,
  creationLanguages: readonly string[],
  versatile: VersatileState = {},
): CreationOpenItem[] {
  const species = getSpecies(speciesId);
  if (!species) return [];
  const items: CreationOpenItem[] = [];
  for (const spec of species.choices ?? ([] as SpeciesChoiceSpec[])) {
    if (chosen[spec.field]) continue;
    items.push({
      id: `species-${spec.field}`,
      kind: 'required',
      label: spec.label,
      reason: `choose your ${spec.label.toLowerCase()}`,
      editTarget: 'species',
      sheetHref: '#character/identity',
    });
  }
  // PHB 2024 "Choose Languages": Common plus exactly two more.
  const picked = new Set(creationLanguages).size;
  if (picked < CREATION_LANGUAGE_CHOICES) {
    const left = CREATION_LANGUAGE_CHOICES - picked;
    items.push({
      id: 'creation-languages',
      kind: 'required',
      label: 'Languages',
      reason: `choose ${left} more ${left === 1 ? 'language' : 'languages'} (Common plus ${CREATION_LANGUAGE_CHOICES})`,
      editTarget: 'species',
      have: picked,
      need: CREATION_LANGUAGE_CHOICES,
    });
  }
  // PHB 2024 "Human": Versatile, an Origin feat of the player's choice (L8252). No sheetHref:
  // the pick is made in the wizard (an older Human save is not asked again on the Overview).
  if (species.id === 'human') {
    const feat = versatile.featId ? getFeat(versatile.featId) : undefined;
    if (!feat || feat.category !== 'origin') {
      items.push({
        id: 'species-versatile',
        kind: 'required',
        label: 'Versatile (Origin feat)',
        reason: 'choose your Versatile Origin feat',
        editTarget: 'species',
      });
    } else if (!versatileFeatAllowed(feat.id, versatile.backgroundFeatId)) {
      // PHB 2024 "Parts of a Feat" (L8364): a feat that is not Repeatable is taken only once.
      items.push({
        id: 'species-versatile',
        kind: 'required',
        label: 'Versatile (Origin feat)',
        reason: `choose a different Versatile feat (your background already gives ${feat.name}, which is not Repeatable)`,
        editTarget: 'species',
      });
    } else {
      items.push(...originFeatPickItem('species-versatile-picks', feat.id, versatile.picks, 'species', 'Versatile'));
    }
  }
  return items;
}

/** The Background step's required item: the tool, when the background lets the player pick its kind. */
export function backgroundOpenItems(
  backgroundId: string | undefined,
  toolProficiency: string | undefined,
  /** The background feat's own picks (not the background's skills and tool). */
  featPicks?: FeatSelection['choices'],
): CreationOpenItem[] {
  const background = getBackground(backgroundId);
  const items: CreationOpenItem[] = [];
  // PHB 2024 "Backgrounds": Artisan, Entertainer, Guard, Noble and Soldier give a tool of the player's choice.
  if (background?.tool.category && !toolProficiency) {
    items.push({
      id: 'background-tool',
      kind: 'required',
      label: 'Background tool',
      reason: `choose your tool proficiency (${background.tool.label})`,
      editTarget: 'background',
    });
  }
  // Crafter (Artisan), Musician (Entertainer) and Skilled (Charlatan, Noble, Scribe) ask for picks (PHB 2024 ch.5).
  if (background) {
    items.push(...originFeatPickItem('background-feat-picks', background.originFeatId, featPicks, 'background', 'background feat'));
  }
  return items;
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
