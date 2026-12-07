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
    cite: 'PHB L2424-2444',
    note: 'Extend each turn (attack, Bonus Action, or force a save); ends if you don Heavy armor or are Incapacitated. The timer shows the 10 minute maximum.',
  },
  {
    featureId: 'barbarian/rage-of-the-gods',
    classId: 'barbarian',
    featureName: 'Rage of the Gods',
    duration: { rounds: 10 },
    pool: 'rage-of-the-gods',
    cite: 'PHB L2667',
    note: 'Divine form lasts 1 minute or until you drop to 0 Hit Points.',
  },
  {
    featureId: 'druid/wild-shape',
    classId: 'druid',
    featureName: 'Wild Shape',
    duration: { halfClassLevelHours: true },
    pool: 'wild-shape',
    cite: 'PHB L3672-3678',
    note: 'Ends early if you use Wild Shape again, are Incapacitated, or die. You can leave the form early as a Bonus Action.',
  },
  {
    featureId: 'paladin/sacred-weapon',
    classId: 'paladin',
    featureName: 'Sacred Weapon',
    duration: { rounds: 100 },
    pool: 'channel-divinity',
    cite: 'PHB L5125',
    note: '10 minutes, or until you use this feature again.',
  },
  {
    featureId: 'paladin/peerless-athlete',
    classId: 'paladin',
    featureName: 'Peerless Athlete',
    duration: { rounds: 600 },
    pool: 'channel-divinity',
    cite: 'PHB L5185',
    note: '1 hour.',
  },
  {
    featureId: 'sorcerer/dragon-wings',
    classId: 'sorcerer',
    featureName: 'Dragon Wings',
    duration: { rounds: 600 },
    pool: 'dragon-wings',
    cite: 'PHB L6685',
    note: '1 hour or until you dismiss the wings (no action required).',
  },
  {
    featureId: 'sorcerer/innate-sorcery',
    classId: 'sorcerer',
    featureName: 'Innate Sorcery',
    duration: { rounds: 10 },
    pool: 'innate-sorcery',
    cite: 'PHB L6308-6315 (printed p.140)',
    note: 'Sorcerer spell save DC +1 and Advantage on Sorcerer spell attacks for 1 minute. Sorcery Incarnate (no uses left, 2 Sorcery Points) is not modelled.',
  },
  {
    featureId: 'bard/mantle-of-majesty',
    classId: 'bard',
    featureName: 'Mantle of Majesty',
    duration: { rounds: 10 },
    pool: 'mantle-of-majesty',
    cite: 'PHB L3037',
    note: '1 minute or until your Concentration ends.',
  },
  {
    featureId: 'bard/unbreakable-majesty',
    classId: 'bard',
    featureName: 'Unbreakable Majesty',
    duration: { rounds: 10 },
    pool: 'unbreakable-majesty',
    cite: 'PHB L3047',
    note: '1 minute or until you are Incapacitated.',
  },
];

export function getFeatureActive(featureId: string): FeatureActiveEntry | undefined {
  return FEATURE_ACTIVE.find((e) => e.featureId === featureId);
}
