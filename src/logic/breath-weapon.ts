import type { Character } from '../types/character';
import { getSpecies } from '../data/species';
import { abilityModifier, proficiencyBonus } from './abilities';
import type { Breakdown } from './breakdown';
import { effectiveAbilityScores } from './feats';
import { characterResources, type ResourceState } from './resources';

/** Resource tracker id of the Dragonborn Breath Weapon (logic/resources.ts species-trait.<slug>). */
export const BREATH_WEAPON_RESOURCE_ID = 'species-trait.breath-weapon';

export type BreathWeaponProfile =
  | { status: 'todo'; reason: string }
  | {
      status: 'ready';
      ancestry: string;
      damageType: string;
      /** e.g. "2d10". */
      dice: string;
      diceCount: number;
      damage: Breakdown;
      saveDc: Breakdown;
      shapes: string;
      /** The shared uses tracker (Proficiency Bonus per Long Rest), when present. */
      resource?: ResourceState;
    };

/**
 * Dragonborn Breath Weapon as an attack entry, or undefined for other species.
 * PHB 2024 "Dragonborn Traits: Breath Weapon": replaces one Attack-action attack;
 * 15-foot Cone or 30-foot Line (5 feet wide), chosen each time; Dexterity save,
 * DC 8 + Constitution modifier + Proficiency Bonus; 1d10 of the Draconic Ancestry
 * damage type on a failed save (half on a success), +1d10 at character levels
 * 5 (2d10), 11 (3d10) and 17 (4d10). Uses: Proficiency Bonus per Long Rest.
 */
export function breathWeaponProfile(character: Character): BreathWeaponProfile | undefined {
  if (character.species?.id !== 'dragonborn') return undefined;
  const species = getSpecies('dragonborn');
  const chosen = species?.choices
    ?.find((c) => c.kind === 'draconicAncestry')
    ?.options.find((o) => o.id === character.species?.draconicAncestry);
  if (!chosen?.note) {
    return { status: 'todo', reason: 'Choose your Draconic Ancestry to set the Breath Weapon damage type.' };
  }
  const level = character.level;
  const diceCount = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  const conMod = abilityModifier(effectiveAbilityScores(character).con);
  const pb = proficiencyBonus(level);
  const levelStep = (n: number) => (level >= n ? 1 : 0);
  return {
    status: 'ready',
    ancestry: chosen.label,
    damageType: chosen.note,
    dice: `${diceCount}d10`,
    diceCount,
    damage: {
      total: diceCount,
      components: [
        { label: 'Base 1d10', value: 1 },
        { label: 'Level 5', value: levelStep(5) },
        { label: 'Level 11', value: levelStep(11) },
        { label: 'Level 17', value: levelStep(17) },
      ],
      note: `Number of d10 dice, ${chosen.note} damage (${chosen.label} ancestry); half damage on a successful save.`,
    },
    saveDc: {
      total: 8 + conMod + pb,
      components: [
        { label: 'Base', value: 8 },
        { label: 'Con mod', value: conMod },
        { label: 'Proficiency', value: pb },
      ],
    },
    shapes: '15-foot Cone or 30-foot Line (5 feet wide)',
    resource: characterResources(character).find((r) => r.id === BREATH_WEAPON_RESOURCE_ID),
  };
}
