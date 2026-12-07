/**
 * The starting spells the Player's Handbook recommends in each class's description. The wizard's
 * Spells step tags them "Recommended" in the pickers; they are a suggestion only and never a rule.
 *
 * Source: PHB 2024 class descriptions, "Spellcasting" feature of each class, verified on the page
 * images (printed pages in the `source` fields).
 *  - Bard p.59: cantrips Dancing Lights, Vicious Mockery; spells Charm Person, Color Spray,
 *    Dissonant Whispers, Healing Word.
 *  - Cleric p.69: Guidance, Sacred Flame, Thaumaturgy; Bless, Cure Wounds, Guiding Bolt, Shield of Faith.
 *  - Druid p.79: Druidcraft, Produce Flame; Animal Friendship, Cure Wounds, Faerie Fire, Thunderwave.
 *  - Paladin p.109: Heroism, Searing Smite (no cantrips at level 1).
 *  - Ranger p.119: Cure Wounds, Ensnaring Strike (no cantrips at level 1).
 *  - Sorcerer p.139: Light, Prestidigitation, Shocking Grasp, Sorcerous Burst; Burning Hands, Detect Magic.
 *  - Warlock p.153-154: Eldritch Blast, Prestidigitation; Charm Person, Hex.
 *  - Wizard p.165: Light, Mage Hand, Ray of Frost; spellbook Detect Magic, Feather Fall, Mage Armor,
 *    Magic Missile, Sleep, Thunderwave.
 *  - Eldritch Knight (Fighter subclass) p.97: Ray of Frost, Shocking Grasp; Burning Hands, Jump, Shield.
 *  - Arcane Trickster (Rogue subclass) p.132: Mind Sliver, Minor Illusion; Charm Person, Disguise Self,
 *    Fog Cloud.
 */
import type { SpellId } from './spells';

export interface RecommendedSpells {
  /** Recommended cantrips. */
  cantrips: SpellId[];
  /** Recommended level 1 spells (a Wizard's are for the spellbook). */
  level1: SpellId[];
  /** Where the book says so, for the tag's tooltip. */
  source: string;
}

/** Recommendations by class id. */
export const RECOMMENDED_SPELLS: Record<string, RecommendedSpells> = {
  bard: {
    cantrips: ['dancing-lights', 'vicious-mockery'],
    level1: ['charm-person', 'color-spray', 'dissonant-whispers', 'healing-word'],
    source: "Player's Handbook, Bard, Spellcasting (p.59)",
  },
  cleric: {
    cantrips: ['guidance', 'sacred-flame', 'thaumaturgy'],
    level1: ['bless', 'cure-wounds', 'guiding-bolt', 'shield-of-faith'],
    source: "Player's Handbook, Cleric, Spellcasting (p.69)",
  },
  druid: {
    cantrips: ['druidcraft', 'produce-flame'],
    level1: ['animal-friendship', 'cure-wounds', 'faerie-fire', 'thunderwave'],
    source: "Player's Handbook, Druid, Spellcasting (p.79)",
  },
  paladin: {
    cantrips: [],
    level1: ['heroism', 'searing-smite'],
    source: "Player's Handbook, Paladin, Spellcasting (p.109)",
  },
  ranger: {
    cantrips: [],
    level1: ['cure-wounds', 'ensnaring-strike'],
    source: "Player's Handbook, Ranger, Spellcasting (p.119)",
  },
  sorcerer: {
    cantrips: ['light', 'prestidigitation', 'shocking-grasp', 'sorcerous-burst'],
    level1: ['burning-hands', 'detect-magic'],
    source: "Player's Handbook, Sorcerer, Spellcasting (p.139)",
  },
  warlock: {
    cantrips: ['eldritch-blast', 'prestidigitation'],
    level1: ['charm-person', 'hex'],
    source: "Player's Handbook, Warlock, Pact Magic (pp.153-154)",
  },
  wizard: {
    cantrips: ['light', 'mage-hand', 'ray-of-frost'],
    level1: ['detect-magic', 'feather-fall', 'mage-armor', 'magic-missile', 'sleep', 'thunderwave'],
    source: "Player's Handbook, Wizard, Spellcasting and Spellbook (p.165)",
  },
};

/** Recommendations of the subclasses that cast (level 3), by subclass id. */
export const RECOMMENDED_SUBCLASS_SPELLS: Record<string, RecommendedSpells> = {
  eldritchKnight: {
    cantrips: ['ray-of-frost', 'shocking-grasp'],
    level1: ['burning-hands', 'jump', 'shield'],
    source: "Player's Handbook, Eldritch Knight, Spellcasting (p.97)",
  },
  arcaneTrickster: {
    cantrips: ['mind-sliver', 'minor-illusion'],
    level1: ['charm-person', 'disguise-self', 'fog-cloud'],
    source: "Player's Handbook, Arcane Trickster, Spellcasting (p.132)",
  },
};

/** The book's recommendations for a class, or undefined when it has none. */
export function recommendedSpellsFor(classId: string): RecommendedSpells | undefined {
  return RECOMMENDED_SPELLS[classId];
}
