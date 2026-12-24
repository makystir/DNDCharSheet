/**
 * Class and subclass features that have a PRINTED duration and that the player can start as a
 * timed effect (O04). Starting one spends a use of the pool named in `pool` and adds a tracked
 * effect (logic/combat-effects.ts) with that duration. Nothing here applies what the feature does.
 *
 * Only features whose duration the PHB prints are listed. 1 round = 6 seconds, so 1 minute = 10
 * rounds, 10 minutes = 100 rounds and 1 hour = 600 rounds (PHB "The Order of Combat" and the
 * existing logic/combat-effects.ts assumption).
 *
 * Features with NO printed duration (so no entry): Action Surge, Second Wind, Lay On Hands,
 * Channel Divinity (Divine Spark, Turn Undead and the other instant options), Bardic Inspiration
 * (the die is held by ANOTHER creature for 1 hour, PHB L2735, so it is not an effect on you),
 * Sneak Attack, Cunning Action, Reckless Attack, Wild Companion and every feature that only
 * casts a spell (the spell cast offers its own Track button).
 */

/** How long the timed effect lasts. */
export type FeatureActiveDuration =
  /** A fixed number of rounds. */
  | { rounds: number }
  /** Hours equal to half the level of the owning class, rounded down (PHB "Round Down" L255-257), 600 rounds per hour. */
  | { halfClassLevelHours: true };

export interface FeatureActiveEntry {
  /** Stable id: `<classId>/<feature slug>`. */
  featureId: string;
  /** The class that owns the feature (class or subclass feature). */
  classId: string;
  /** The feature name exactly as in data/classes.ts. */
  featureName: string;
  duration: FeatureActiveDuration;
  /** Pool id (on the same class, see logic/resources.ts) of which starting the feature spends one use. */
  pool: string;
  /** PHB citation of the duration text (Docs/PlayersHandbook.md, 1-based lines). */
  cite: string;
  /** Printed rule the player must still apply by hand (extensions, early ends). */
  note: string;
}

/** The Innate Sorcery entry's feature id (spellcasting.ts reads the tracked effect to add +1 to the spell save DC). */
export const INNATE_SORCERY_FEATURE_ID = 'sorcerer/innate-sorcery';

export const FEATURE_ACTIVE: readonly FeatureActiveEntry[] = [
  {
    featureId: 'barbarian/rage',
    classId: 'barbarian',
    featureName: 'Rage',
    duration: { rounds: 100 },
    pool: 'rage',
    cite: 'PHB p. 51',
    note: 'Extend each turn (attack, Bonus Action, or force a save); ends if you don Heavy armor or are Incapacitated. The timer shows the 10 minute maximum.',
  },
  {
    featureId: 'barbarian/rage-of-the-gods',
    classId: 'barbarian',
    featureName: 'Rage of the Gods',
    duration: { rounds: 10 },
    pool: 'rage-of-the-gods',
    cite: 'PHB p. 57',
    note: 'Divine form lasts 1 minute or until you drop to 0 Hit Points.',
  },
  {
    featureId: 'druid/wild-shape',
    classId: 'druid',
    featureName: 'Wild Shape',
    duration: { halfClassLevelHours: true },
    pool: 'wild-shape',
    cite: 'PHB p. 80',
    note: 'Ends early if you use Wild Shape again, are Incapacitated, or die. You can leave the form early as a Bonus Action.',
  },
  {
    featureId: 'paladin/sacred-weapon',
    classId: 'paladin',
    featureName: 'Sacred Weapon',
    duration: { rounds: 100 },
    pool: 'channel-divinity',
    cite: 'PHB p. 113',
    note: '10 minutes, or until you use this feature again.',
  },
  {
    featureId: 'paladin/peerless-athlete',
    classId: 'paladin',
    featureName: 'Peerless Athlete',
    duration: { rounds: 600 },
    pool: 'channel-divinity',
    cite: 'PHB p. 115',
    note: '1 hour.',
  },
  {
    featureId: 'sorcerer/dragon-wings',
    classId: 'sorcerer',
    featureName: 'Dragon Wings',
    duration: { rounds: 600 },
    pool: 'dragon-wings',
    cite: 'PHB p. 148',
    note: '1 hour or until you dismiss the wings (no action required).',
  },
  {
    featureId: 'sorcerer/innate-sorcery',
    classId: 'sorcerer',
    featureName: 'Innate Sorcery',
    duration: { rounds: 10 },
    pool: 'innate-sorcery',
    cite: 'PHB p. 140',
    note: 'Sorcerer spell save DC +1 and Advantage on Sorcerer spell attacks for 1 minute. Sorcery Incarnate (no uses left, 2 Sorcery Points) is not modelled.',
  },
  {
    featureId: 'bard/mantle-of-majesty',
    classId: 'bard',
    featureName: 'Mantle of Majesty',
    duration: { rounds: 10 },
    pool: 'mantle-of-majesty',
    cite: 'PHB p. 65',
    note: '1 minute or until your Concentration ends.',
  },
  {
    featureId: 'bard/unbreakable-majesty',
    classId: 'bard',
    featureName: 'Unbreakable Majesty',
    duration: { rounds: 10 },
    pool: 'unbreakable-majesty',
    cite: 'PHB p. 66',
    note: '1 minute or until you are Incapacitated.',
  },
];

export function getFeatureActive(featureId: string): FeatureActiveEntry | undefined {
  return FEATURE_ACTIVE.find((e) => e.featureId === featureId);
}

/**
 * A timed effect started from a species trait (same bookkeeping as FEATURE_ACTIVE: spends one use of the
 * trait's tracker `species-trait.<pool>` in logic/resources.ts and adds a tracked effect).
 */
export interface SpeciesFeatureActiveEntry {
  /** Stable id: `<speciesId>/<form slug>`. */
  featureId: string;
  speciesId: string;
  /** The species trait that grants it, exactly as in data/species.ts. */
  traitName: string;
  /** The effect's name, e.g. 'Necrotic Shroud'. */
  featureName: string;
  duration: { rounds: number };
  /** Tracker pool: the resource id is `species-trait.<pool>`. */
  pool: string;
  cite: string;
  /** What the form does, shown in the tooltip. */
  effect: string;
  note: string;
}

/**
 * Aasimar Celestial Revelation (PHB 2024 p. 186, Docs/PlayersHandbook.md L8018-8030): one transformation
 * per Long Rest, "choose the option each time you transform", lasting 1 minute (10 rounds) or until you end it.
 * Each form is its own entry so the tracked effect records which form is active (the extra damage type
 * depends on it, see data/damage-riders.ts).
 */
export const SPECIES_FEATURE_ACTIVE: readonly SpeciesFeatureActiveEntry[] = [
  {
    featureId: 'aasimar/heavenly-wings',
    speciesId: 'aasimar',
    traitName: 'Celestial Revelation',
    featureName: 'Heavenly Wings',
    duration: { rounds: 10 },
    pool: 'celestial-revelation',
    cite: 'PHB p. 186',
    effect: 'A Fly Speed equal to your Speed. Once on each of your turns you add Radiant damage equal to your Proficiency Bonus.',
    note: '1 minute or until you end it (no action required). Fly Speed equal to your Speed.',
  },
  {
    featureId: 'aasimar/inner-radiance',
    speciesId: 'aasimar',
    traitName: 'Celestial Revelation',
    featureName: 'Inner Radiance',
    duration: { rounds: 10 },
    pool: 'celestial-revelation',
    cite: 'PHB p. 186',
    effect:
      'Bright Light in 10 feet and Dim Light for 10 more. At the end of each of your turns, each creature within 10 feet takes Radiant damage equal to your Proficiency Bonus. Once on each of your turns you add Radiant damage equal to your Proficiency Bonus.',
    note: '1 minute or until you end it (no action required). End of each of your turns: creatures within 10 feet take Radiant damage equal to your Proficiency Bonus.',
  },
  {
    featureId: 'aasimar/necrotic-shroud',
    speciesId: 'aasimar',
    traitName: 'Celestial Revelation',
    featureName: 'Necrotic Shroud',
    duration: { rounds: 10 },
    pool: 'celestial-revelation',
    cite: 'PHB p. 186',
    effect:
      'Creatures other than your allies within 10 feet must succeed on a Charisma saving throw (DC 8 + Charisma modifier + Proficiency Bonus) or have the Frightened condition until the end of your next turn. Once on each of your turns you add Necrotic damage equal to your Proficiency Bonus.',
    note: '1 minute or until you end it (no action required). Other creatures within 10 feet save against DC 8 + your Charisma modifier + your Proficiency Bonus or are Frightened until the end of your next turn.',
  },
];