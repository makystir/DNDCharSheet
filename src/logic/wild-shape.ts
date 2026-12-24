/**
 * Wild Shape Beast forms and their attacks (attack-entries audit, decision A5, group G8).
 *
 * RULES (PHB 2024 "Druid: Wild Shape", Docs/PlayersHandbook.md L3676-3698, and "Circle of the Moon", L3937-3980):
 *  - Beast Shapes table: Druid level 2 = Challenge Rating 1/4, level 4 = 1/2, level 8 = 1 (the PHB scan loses the "1";
 *    the SRD 5.2.1 table prints it), and a form with a Fly Speed from level 8. There is no swimming limit.
 *  - Circle of the Moon, Circle Forms (L3937): the maximum Challenge Rating equals your Druid level divided by 3,
 *    rounded down; your AC equals 13 plus your Wisdom modifier when that total is higher than the Beast's AC; you gain
 *    Temporary Hit Points equal to three times your Druid level.
 *  - Everyone else gains Temporary Hit Points equal to the Druid level (L3696).
 *  - Game statistics are replaced by the Beast's stat block (L3698), so the stat block's attack bonus and damage
 *    are used as printed. The app never adds the Druid's own Proficiency Bonus or ability modifiers to them.
 *
 * The player picks the form shown (Character.wildShapeForm). Bookkeeping only: the app does not enforce the number
 * of known forms.
 */
import type { Character } from '../types/character';
import { BEASTS, getBeast } from '../data/beasts';
import type { BeastAttack, BeastRecord } from '../data/beasts';
import { abilityModifier } from './abilities';
import type { Breakdown } from './breakdown';
import { entrySubclass, resolveClasses } from './classes';
import { trackedEffects } from './combat-effects';
import { effectiveAbilityScores } from './feats';
import type { WeaponDamage } from './attacks';

/** featureId of the Wild Shape timed effect (data/feature-active.ts). */
export const WILD_SHAPE_FEATURE_ID = 'druid/wild-shape';

export interface WildShapeState {
  druidLevel: number;
  moon: boolean;
  /** True while a Wild Shape timer is running. */
  active: boolean;
  /** Highest Challenge Rating allowed, with how it was reached. */
  maxCr: Breakdown;
  /** A form with a Fly Speed needs Druid level 8. */
  flyAllowed: boolean;
  /** Beasts in the data set the Druid may assume at this level. */
  eligible: BeastRecord[];
  /** The chosen form, when it is still eligible. */
  form?: BeastRecord;
}

/** Beast Shapes table (PHB L3684-3688): [Druid level reached, Challenge Rating limit]. */
const BEAST_SHAPES_CR: ReadonlyArray<readonly [number, number]> = [
  [2, 0.25],
  [4, 0.5],
  [8, 1],
];

const crText = (cr: number): string => (cr === 0.25 ? '1/4' : cr === 0.5 ? '1/2' : cr === 0.125 ? '1/8' : String(cr));

/** The Druid class entry (level and whether the subclass is the Circle of the Moon), or undefined for a non-Druid. */
function druidEntry(character: Character): { level: number; moon: boolean } | undefined {
  for (const { entry, data } of resolveClasses(character)) {
    if (data.id === 'druid') return { level: entry.level, moon: entry.level >= 3 && entrySubclass(entry)?.id === 'moon' };
  }
  return undefined;
}

export function wildShapeState(character: Character): WildShapeState | undefined {
  const druid = druidEntry(character);
  if (!druid || druid.level < 2) return undefined;
  const { level, moon } = druid;
  let cr = 0;
  for (const [from, limit] of BEAST_SHAPES_CR) if (level >= from) cr = limit;
  let maxCr: Breakdown = { total: cr, components: [{ label: `Beast Shapes table at Druid level ${level} (Challenge Rating ${crText(cr)})`, value: cr }] };
  if (moon) {
    const moonCr = Math.floor(level / 3);
    maxCr = {
      total: moonCr,
      components: [{ label: `Circle of the Moon: Druid level ${level} divided by 3, rounded down`, value: moonCr }],
      note: `The Beast Shapes table would allow Challenge Rating ${crText(cr)}; the Circle of the Moon limit replaces it.`,
    };
  }
  const flyAllowed = level >= 8;
  const eligible = BEASTS.filter((b) => b.crValue <= maxCr.total && (flyAllowed || b.speeds.fly === undefined));
  const chosen = getBeast(character.wildShapeForm);
  const form = chosen && eligible.some((b) => b.id === chosen.id) ? chosen : undefined;
  const active = trackedEffects(character).some((e) => e.featureId === WILD_SHAPE_FEATURE_ID);
  return { druidLevel: level, moon, active, maxCr, flyAllowed, eligible, ...(form ? { form } : {}) };
}

/** Save the chosen form (undefined clears it). */
export function setWildShapeForm(character: Character, beastId: string | undefined): Character {
  if (beastId === undefined || !getBeast(beastId)) {
    const { wildShapeForm: _removed, ...rest } = character;
    void _removed;
    return rest;
  }
  return { ...character, wildShapeForm: beastId };
}

/** Temporary Hit Points gained on assuming a form: Druid level, or three times it for the Circle of the Moon (L3696, L3941). */
export function wildShapeTempHp(state: WildShapeState): Breakdown {
  const factor = state.moon ? 3 : 1;
  return {
    total: state.druidLevel * factor,
    components: [
      { label: `Druid level ${state.druidLevel}`, value: state.druidLevel },
      ...(state.moon ? [{ label: 'Circle of the Moon: two more times the Druid level', value: state.druidLevel * 2 }] : []),
    ],
  };
}

/** Armor Class in the form: the Beast's AC, or 13 + Wisdom modifier for the Circle of the Moon when higher (L3940). */
export function wildShapeAc(character: Character, state: WildShapeState, beast: BeastRecord): Breakdown {
  if (state.moon) {
    const wisMod = abilityModifier(effectiveAbilityScores(character).wis);
    const moonAc = 13 + wisMod;
    if (moonAc > beast.ac) {
      return {
        total: moonAc,
        components: [
          { label: 'Circle of the Moon base', value: 13 },
          { label: 'Wisdom modifier', value: wisMod },
        ],
        note: `Higher than the ${beast.name}'s own AC of ${beast.ac}.`,
      };
    }
  }
  return {
    total: beast.ac,
    components: [{ label: `${beast.name} stat block (Monster Manual p. ${beast.page})`, value: beast.ac }],
    ...(state.moon ? { note: `13 + Wisdom modifier is not higher than the ${beast.name}'s AC.` } : {}),
  };
}

export interface BeastAttackProfile {
  id: string;
  /** Row name, e.g. 'Wolf: Bite'. */
  name: string;
  attack: Breakdown;
  damage: WeaponDamage;
  reach: number;
  note?: string;
  /** Printed Multiattack text of the stat block, shown on the first row only. */
  multiattack?: string;
}

/** One row per attack of the chosen form, using the stat block's own numbers. */
export function beastAttackProfiles(beast: BeastRecord): BeastAttackProfile[] {
  return beast.attacks.map((a: BeastAttack, i) => ({
    id: `${beast.id}-${a.name.toLowerCase()}`,
    name: `${beast.name}: ${a.name}`,
    reach: a.reach,
    attack: {
      total: a.bonus,
      components: [{ label: `${beast.name} ${a.name} attack bonus (Monster Manual p. ${beast.page})`, value: a.bonus }],
      note: "Printed in the stat block. It already includes the Beast's Strength or Dexterity modifier and its Proficiency Bonus of +2. Wild Shape replaces your own statistics with the stat block.",
    },
    damage: {
      dice: a.dice,
      flat: a.flat,
      breakdown: {
        total: a.flat,
        components: [{ label: `${beast.name} ${a.name} damage bonus (Monster Manual p. ${beast.page})`, value: a.flat }],
      },
      damageType: a.damageType.toLowerCase() as WeaponDamage['damageType'],
    },
    ...(a.note ? { note: a.note } : {}),
    ...(i === 0 && beast.multiattack ? { multiattack: beast.multiattack } : {}),
  }));
}
