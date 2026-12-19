/**
 * The picks a feat in a feat slot still owes (assistant nudge audit G-02), apart from spells, a weapon kind, a damage
 * type and Boon resistances, which have their own completeness items.
 *
 * The Level Up feat dialog (FeatAllocationDialog) refuses to apply a feat until these are made, but an import, an old save or
 * an edited file can hold a slot feat without them. What is judged, from the feat's own data (data/feats.ts `mechanics`):
 * - the ability increase: the Ability Score Improvement feat (+2 to one ability or +1 to two) and every "increase one of"
 *   feat (Athlete, Resilient, Speedy, ...) and Epic Boon (PHB 2024 "Ability Score Improvement" and "Parts of a Feat");
 * - Skill Expert: one skill proficiency and one Expertise; Skilled-style any-three picks, Crafter and Musician tools;
 *   Boon of Skill: one Expertise;
 * - Keen Mind and Observant: one skill, as proficiency if the character lacks it or as Expertise if it already has it.
 * Pure: it only reads the stored selections.
 */

import type { Character } from '../types/character';
import { getFeat } from '../data/feats';
import { validateFeatIncrease } from './feats';

export interface OwedSlotFeatPicks {
  /** The feat slot level the feat fills. */
  level: number;
  featId: string;
  featName: string;
  /** Picks made and picks owed, counting the ability increase as one pick. */
  have: number;
  need: number;
  /** What is still missing, in words that complete "pick ...". */
  parts: string[];
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** Every slot feat that still owes a pick, in the order the feats are stored. */
export function pendingSlotFeatPicks(character: Character): OwedSlotFeatPicks[] {
  const owed: OwedSlotFeatPicks[] = [];
  for (const selection of character.advancement?.feats ?? []) {
    // Background, Versatile and class-feature feats (level 0 or granted) are not slot feats.
    if (selection.level <= 0 || selection.grantedBy !== undefined) continue;
    const feat = getFeat(selection.featId);
    if (!feat) continue;
    const grants = feat.mechanics.grants;
    const choices = selection.choices ?? {};
    const parts: string[] = [];
    let have = 0;
    let need = 0;

    const kind = feat.abilityIncrease?.kind;
    if (kind === 'asi' || kind === 'choose-one' || kind === 'epic-boon') {
      need += 1;
      if (validateFeatIncrease(selection.featId, selection.abilityIncreases).valid) have += 1;
      else parts.push(kind === 'asi' ? 'the ability score increase (+2 to one ability or +1 to two)' : 'the ability to increase');
    }

    const skills = choices.skills?.length ?? 0;
    const tools = choices.tools?.length ?? 0;
    const expertise = choices.expertise?.length ?? 0;
    const proficiencyNeed = grants.skills + grants.tools + grants.skillsOrTools;
    if (proficiencyNeed > 0) {
      const made = Math.min(proficiencyNeed, skills + tools);
      need += proficiencyNeed;
      have += made;
      const left = proficiencyNeed - made;
      if (left > 0) {
        const noun = grants.skillsOrTools > 0 ? 'skill or tool' : grants.tools > 0 ? 'tool' : 'skill';
        parts.push(`${left} ${plural(left, `${noun} proficiency`, `${noun} proficiencies`)}`);
      }
    }
    if (grants.expertise > 0) {
      const made = Math.min(grants.expertise, expertise);
      need += grants.expertise;
      have += made;
      const left = grants.expertise - made;
      if (left > 0) parts.push(`${left} ${plural(left, 'skill', 'skills')} for Expertise`);
    }
    // Keen Mind and Observant: the one chosen skill is stored as a proficiency or as Expertise.
    if (feat.mechanics.choices.some((c) => c.key === 'skill-proficiency-or-expertise')) {
      need += 1;
      if (skills + expertise > 0) have += 1;
      else parts.push('the skill (proficiency, or Expertise if you already have it)');
    }

    if (need > 0 && have < need) {
      owed.push({ level: selection.level, featId: feat.id, featName: feat.name, have, need, parts });
    }
  }
  return owed;
}
