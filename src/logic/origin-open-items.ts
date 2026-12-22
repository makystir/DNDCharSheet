/**
 * The origin-side open items of the creation wizard: species sub-choices, creation
 * languages, Human Versatile, the background tool and the background feat's picks.
 * Split out of creation-open-items.ts so the completeness model can use them without
 * an import cycle; creation-open-items.ts re-exports everything here.
 *
 * PHB 2024 "Creating a Character" (steps 1-5) and chapter 4 (Species, Backgrounds).
 */

import type { FeatSelection } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { getFeat } from '../data/feats';
import { getSpecies } from '../data/species';
import type { SpeciesChoiceSpec } from '../data/species';
import { CREATION_LANGUAGE_CHOICES, creationLanguagesPicked } from './languages';
import { originFeatNeeds, originFeatProgress, versatileFeatAllowed } from './origin-feats';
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

/** The Species step's own required items: every sub-choice and the creation languages. */
/** Human Versatile as the wizard or a built character holds it. */
export interface VersatileState {
  featId?: string;
  /** The feat's own picks (tools, skills). */
  picks?: FeatSelection['choices'];
  /** The background's Origin feat, which Versatile may not repeat unless the feat is Repeatable. */
  backgroundFeatId?: string;
  /** Tools other sources grant (lowercase names, the Versatile picks left out), for an exhausted Crafter or Musician list. */
  heldTools?: Readonly<Record<string, string>>;
  /** House rule "Replacement proficiency when a list is exhausted" (default on). */
  replacementRule?: boolean;
}

/** The open item for an Origin feat's proficiency picks (Crafter, Musician, Skilled), or none when complete. */
function originFeatPickItem(
  id: string,
  featId: string,
  picks: FeatSelection['choices'] | undefined,
  editTarget: ReviewEditTarget,
  source: string,
  heldTools?: Readonly<Record<string, string>>,
  replacementRule = true,
): CreationOpenItem[] {
  const { have, need } = originFeatProgress(featId, picks, heldTools, replacementRule);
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
  const picked = creationLanguagesPicked(creationLanguages);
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
      items.push(...originFeatPickItem('species-versatile-picks', feat.id, versatile.picks, 'species', 'Versatile', versatile.heldTools, versatile.replacementRule));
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
  /** Tools other sources grant (lowercase names, the background feat picks left out), for an exhausted Crafter or Musician list. */
  heldTools?: Readonly<Record<string, string>>,
  replacementRule = true,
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
    items.push(...originFeatPickItem('background-feat-picks', background.originFeatId, featPicks, 'background', 'background feat', heldTools, replacementRule));
  }
  return items;
}

