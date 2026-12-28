/**
 * Spell damage data: dice, damage type, upcast dice per slot level and cantrip
 * tiers, exactly as the PHB 2024 spell text states them. No effects, saves,
 * healing or riders.
 *
 * GENERATED FILE, DO NOT HAND-EDIT. Produced by scripts/extract-spell-damage.ts
 * from the verbatim `effect` prose in src/data/spells.ts. Run
 * `npm run gen:spell-damage`; `npm run gen:spell-damage:check` fails if this
 * file drifts. Spells whose damage text is not unambiguous are listed in
 * SPELL_DAMAGE_UNPARSED with a reason and are never guessed.
 *
 * Source: PHB 2024 "Spell Descriptions" (Docs/PlayersHandbook.md).
 */
import type { DamageType } from './damage-types';

export interface SpellDamageHit {
  dice: string;
  type: DamageType;
  label?: string;
}

export interface SpellDamageData {
  hits: SpellDamageHit[];
  /** Extra dice per spell slot level above the spell's level (fromLevel is the first slot level that gains it). */
  /** With several damage hits, type names the one hit the extra dice are added to. */
  upcast?: { perSlotLevel: string; fromLevel: number; type?: DamageType };
  /** Cantrip tiers: dicePerStep is added at each of atLevels (character levels). */
  cantripScaling?: { atLevels: number[]; dicePerStep: string };
  cite: string;
}

export interface SpellDamageUnparsedEntry {
  spellId: string;
  reason: string;
}

export const SPELL_DAMAGE: Record<string, SpellDamageData> = {
  'acid-splash': {
    hits: [{ dice: '1d6', type: 'Acid' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Acid Splash',
  },
  'arms-of-hadar': {
    hits: [{ dice: '2d6', type: 'Necrotic' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Arms of Hadar',
  },
  'banishing-smite': {
    hits: [{ dice: '5d10', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Banishing Smite',
  },
  'befuddlement': {
    hits: [{ dice: '10d12', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Befuddlement',
  },
  'bestow-curse': {
    hits: [{ dice: '1d8', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Bestow Curse',
  },
  'blade-barrier': {
    hits: [{ dice: '6d10', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Blade Barrier',
  },
  'blight': {
    hits: [{ dice: '8d8', type: 'Necrotic' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 5 },
    cite: 'PHB 2024 "Spell Descriptions": Blight',
  },
  'blinding-smite': {
    hits: [{ dice: '3d8', type: 'Radiant' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Blinding Smite',
  },
  'burning-hands': {
    hits: [{ dice: '3d6', type: 'Fire' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Burning Hands',
  },
  'call-lightning': {
    hits: [{ dice: '3d10', type: 'Lightning' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Call Lightning',
  },
  'chain-lightning': {
    hits: [{ dice: '10d8', type: 'Lightning' }],
    cite: 'PHB 2024 "Spell Descriptions": Chain Lightning',
  },
  'chill-touch': {
    hits: [{ dice: '1d10', type: 'Necrotic' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d10' },
    cite: 'PHB 2024 "Spell Descriptions": Chill Touch',
  },
  'circle-of-death': {
    hits: [{ dice: '8d8', type: 'Necrotic' }],
    upcast: { perSlotLevel: '2d8', fromLevel: 7 },
    cite: 'PHB 2024 "Spell Descriptions": Circle of Death',
  },
  'cloud-of-daggers': {
    hits: [{ dice: '4d4', type: 'Slashing' }],
    upcast: { perSlotLevel: '2d4', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Cloud of Daggers',
  },
  'cloudkill': {
    hits: [{ dice: '5d8', type: 'Poison' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 6 },
    cite: 'PHB 2024 "Spell Descriptions": Cloudkill',
  },
  'cone-of-cold': {
    hits: [{ dice: '8d8', type: 'Cold' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 6 },
    cite: 'PHB 2024 "Spell Descriptions": Cone of Cold',
  },
  'conjure-animals': {
    hits: [{ dice: '3d10', type: 'Slashing' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Conjure Animals',
  },
  'conjure-barrage': {
    hits: [{ dice: '5d8', type: 'Force' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Conjure Barrage',
  },
  'conjure-volley': {
    hits: [{ dice: '8d8', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Conjure Volley',
  },
  'conjure-woodland-beings': {
    hits: [{ dice: '5d8', type: 'Force' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 6 },
    cite: 'PHB 2024 "Spell Descriptions": Conjure Woodland Beings',
  },
  'contact-other-plane': {
    hits: [{ dice: '6d6', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Contact Other Plane',
  },
  'control-water': {
    hits: [{ dice: '2d8', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Control Water',
  },
  'cordon-of-arrows': {
    hits: [{ dice: '2d4', type: 'Piercing' }],
    cite: 'PHB 2024 "Spell Descriptions": Cordon of Arrows',
  },
  'crusader-s-mantle': {
    hits: [{ dice: '1d4', type: 'Radiant' }],
    cite: 'PHB 2024 "Spell Descriptions": Crusader\'s Mantle',
  },
  'destructive-wave': {
    hits: [{ dice: '5d6', type: 'Thunder' }],
    cite: 'PHB 2024 "Spell Descriptions": Destructive Wave',
  },
  'dimension-door': {
    hits: [{ dice: '4d6', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Dimension Door',
  },
  'disintegrate': {
    hits: [{ dice: '10d6+40', type: 'Force' }],
    upcast: { perSlotLevel: '3d6', fromLevel: 7 },
    cite: 'PHB 2024 "Spell Descriptions": Disintegrate',
  },
  'dissonant-whispers': {
    hits: [{ dice: '3d6', type: 'Psychic' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Dissonant Whispers',
  },
  'divine-favor': {
    hits: [{ dice: '1d4', type: 'Radiant' }],
    cite: 'PHB 2024 "Spell Descriptions": Divine Favor',
  },
  'divine-smite': {
    hits: [{ dice: '2d8', type: 'Radiant' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Divine Smite',
  },
  'dream': {
    hits: [{ dice: '3d6', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Dream',
  },
  'earthquake': {
    hits: [{ dice: '12d6', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Earthquake',
  },
  'ensnaring-strike': {
    hits: [{ dice: '1d6', type: 'Piercing' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Ensnaring Strike',
  },
  'evard-s-black-tentacles': {
    hits: [{ dice: '3d6', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Evard\'s Black Tentacles',
  },
  'finger-of-death': {
    hits: [{ dice: '7d8+30', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Finger of Death',
  },
  'fire-bolt': {
    hits: [{ dice: '1d10', type: 'Fire' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d10' },
    cite: 'PHB 2024 "Spell Descriptions": Fire Bolt',
  },
  'fire-shield': {
    hits: [{ dice: '2d8', type: 'Fire' }, { dice: '2d8', type: 'Cold' }],
    cite: 'PHB 2024 "Spell Descriptions": Fire Shield',
  },
  'fire-storm': {
    hits: [{ dice: '7d10', type: 'Fire' }],
    cite: 'PHB 2024 "Spell Descriptions": Fire Storm',
  },
  'fireball': {
    hits: [{ dice: '8d6', type: 'Fire' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Fireball',
  },
  'flaming-sphere': {
    hits: [{ dice: '2d6', type: 'Fire' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Flaming Sphere',
  },
  'fount-of-moonlight': {
    hits: [{ dice: '2d6', type: 'Radiant' }],
    cite: 'PHB 2024 "Spell Descriptions": Fount of Moonlight',
  },
  'geas': {
    hits: [{ dice: '5d10', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Geas',
  },
  'grasping-vine': {
    hits: [{ dice: '4d8', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Grasping Vine',
  },
  'guiding-bolt': {
    hits: [{ dice: '4d6', type: 'Radiant' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Guiding Bolt',
  },
  'hail-of-thorns': {
    hits: [{ dice: '1d10', type: 'Piercing' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Hail of Thorns',
  },
  'harm': {
    hits: [{ dice: '14d6', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Harm',
  },
  'heat-metal': {
    hits: [{ dice: '2d8', type: 'Fire' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Heat Metal',
  },
  'hellish-rebuke': {
    hits: [{ dice: '2d10', type: 'Fire' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Hellish Rebuke',
  },
  'hex': {
    hits: [{ dice: '1d6', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Hex',
  },
  'hunter-s-mark': {
    hits: [{ dice: '1d6', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Hunter\'s Mark',
  },
  'ice-knife': {
    hits: [{ dice: '1d10', type: 'Piercing' }, { dice: '2d6', type: 'Cold' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2, type: 'Cold' },
    cite: 'PHB 2024 "Spell Descriptions": Ice Knife',
  },
  'ice-storm': {
    hits: [{ dice: '2d10', type: 'Bludgeoning' }, { dice: '4d6', type: 'Cold' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 5, type: 'Bludgeoning' },
    cite: 'PHB 2024 "Spell Descriptions": Ice Storm',
  },
  'incendiary-cloud': {
    hits: [{ dice: '10d8', type: 'Fire' }],
    cite: 'PHB 2024 "Spell Descriptions": Incendiary Cloud',
  },
  'inflict-wounds': {
    hits: [{ dice: '2d10', type: 'Necrotic' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Inflict Wounds',
  },
  'insect-plague': {
    hits: [{ dice: '4d10', type: 'Piercing' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 6 },
    cite: 'PHB 2024 "Spell Descriptions": Insect Plague',
  },
  'lightning-bolt': {
    hits: [{ dice: '8d6', type: 'Lightning' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Lightning Bolt',
  },
  'meteor-swarm': {
    hits: [{ dice: '20d6', type: 'Fire' }, { dice: '20d6', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Meteor Swarm',
  },
  'mind-sliver': {
    hits: [{ dice: '1d6', type: 'Psychic' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Mind Sliver',
  },
  'mind-spike': {
    hits: [{ dice: '3d8', type: 'Psychic' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Mind Spike',
  },
  'moonbeam': {
    hits: [{ dice: '2d10', type: 'Radiant' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Moonbeam',
  },
  'mordenkainen-s-faithful-hound': {
    hits: [{ dice: '4d8', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Mordenkainen\'s Faithful Hound',
  },
  'otiluke-s-freezing-sphere': {
    hits: [{ dice: '10d6', type: 'Cold' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 7 },
    cite: 'PHB 2024 "Spell Descriptions": Otiluke\'s Freezing Sphere',
  },
  'phantasmal-force': {
    hits: [{ dice: '2d8', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Phantasmal Force',
  },
  'phantasmal-killer': {
    hits: [{ dice: '4d10', type: 'Psychic' }],
    upcast: { perSlotLevel: '1d10', fromLevel: 5 },
    cite: 'PHB 2024 "Spell Descriptions": Phantasmal Killer',
  },
  'poison-spray': {
    hits: [{ dice: '1d12', type: 'Poison' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d12' },
    cite: 'PHB 2024 "Spell Descriptions": Poison Spray',
  },
  'power-word-kill': {
    hits: [{ dice: '12d12', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Power Word Kill',
  },
  'produce-flame': {
    hits: [{ dice: '1d8', type: 'Fire' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Produce Flame',
  },
  'ray-of-frost': {
    hits: [{ dice: '1d8', type: 'Cold' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Ray of Frost',
  },
  'ray-of-sickness': {
    hits: [{ dice: '2d8', type: 'Poison' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Ray of Sickness',
  },
  'sacred-flame': {
    hits: [{ dice: '1d8', type: 'Radiant' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Sacred Flame',
  },
  'searing-smite': {
    hits: [{ dice: '1d6', type: 'Fire' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Searing Smite',
  },
  'shatter': {
    hits: [{ dice: '3d8', type: 'Thunder' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Shatter',
  },
  'shining-smite': {
    hits: [{ dice: '2d6', type: 'Radiant' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 3 },
    cite: 'PHB 2024 "Spell Descriptions": Shining Smite',
  },
  'shocking-grasp': {
    hits: [{ dice: '1d8', type: 'Lightning' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Shocking Grasp',
  },
  'spike-growth': {
    hits: [{ dice: '2d4', type: 'Piercing' }],
    cite: 'PHB 2024 "Spell Descriptions": Spike Growth',
  },
  'staggering-smite': {
    hits: [{ dice: '4d6', type: 'Psychic' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 5 },
    cite: 'PHB 2024 "Spell Descriptions": Staggering Smite',
  },
  'starry-wisp': {
    hits: [{ dice: '1d8', type: 'Radiant' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d8' },
    cite: 'PHB 2024 "Spell Descriptions": Starry Wisp',
  },
  'steel-wind-strike': {
    hits: [{ dice: '6d10', type: 'Force' }],
    cite: 'PHB 2024 "Spell Descriptions": Steel Wind Strike',
  },
  'storm-of-vengeance': {
    hits: [{ dice: '2d6', type: 'Thunder' }, { dice: '10d6', type: 'Lightning' }, { dice: '4d6', type: 'Acid' }, { dice: '2d6', type: 'Bludgeoning' }, { dice: '1d6', type: 'Cold' }],
    cite: 'PHB 2024 "Spell Descriptions": Storm of Vengeance',
  },
  'sunbeam': {
    hits: [{ dice: '6d8', type: 'Radiant' }],
    cite: 'PHB 2024 "Spell Descriptions": Sunbeam',
  },
  'sunburst': {
    hits: [{ dice: '12d6', type: 'Radiant' }],
    cite: 'PHB 2024 "Spell Descriptions": Sunburst',
  },
  'symbol': {
    hits: [{ dice: '10d10', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Symbol',
  },
  'synaptic-static': {
    hits: [{ dice: '8d6', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Synaptic Static',
  },
  'thorn-whip': {
    hits: [{ dice: '1d6', type: 'Piercing' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Thorn Whip',
  },
  'thunderclap': {
    hits: [{ dice: '1d6', type: 'Thunder' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Thunderclap',
  },
  'thunderous-smite': {
    hits: [{ dice: '2d6', type: 'Thunder' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Thunderous Smite',
  },
  'thunderwave': {
    hits: [{ dice: '2d8', type: 'Thunder' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Thunderwave',
  },
  'tsunami': {
    hits: [{ dice: '6d10', type: 'Bludgeoning' }, { dice: '5d10', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Tsunami',
  },
  'vampiric-touch': {
    hits: [{ dice: '3d6', type: 'Necrotic' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 4 },
    cite: 'PHB 2024 "Spell Descriptions": Vampiric Touch',
  },
  'vicious-mockery': {
    hits: [{ dice: '1d6', type: 'Psychic' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Vicious Mockery',
  },
  'wall-of-fire': {
    hits: [{ dice: '5d8', type: 'Fire' }],
    upcast: { perSlotLevel: '1d8', fromLevel: 5 },
    cite: 'PHB 2024 "Spell Descriptions": Wall of Fire',
  },
  'web': {
    hits: [{ dice: '2d4', type: 'Fire' }],
    cite: 'PHB 2024 "Spell Descriptions": Web',
  },
  'weird': {
    hits: [{ dice: '10d10', type: 'Psychic' }, { dice: '5d10', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Weird',
  },
  'wind-wall': {
    hits: [{ dice: '4d8', type: 'Bludgeoning' }],
    cite: 'PHB 2024 "Spell Descriptions": Wind Wall',
  },
  'wish': {
    hits: [{ dice: '1d10', type: 'Necrotic' }],
    cite: 'PHB 2024 "Spell Descriptions": Wish',
  },
  'word-of-radiance': {
    hits: [{ dice: '1d6', type: 'Radiant' }],
    cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d6' },
    cite: 'PHB 2024 "Spell Descriptions": Word of Radiance',
  },
  'wrathful-smite': {
    hits: [{ dice: '1d6', type: 'Necrotic' }],
    upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    cite: 'PHB 2024 "Spell Descriptions": Wrathful Smite',
  },
  'yolande-s-regal-presence': {
    hits: [{ dice: '4d6', type: 'Psychic' }],
    cite: 'PHB 2024 "Spell Descriptions": Yolande\'s Regal Presence',
  },
};

export const SPELL_DAMAGE_UNPARSED: SpellDamageUnparsedEntry[] = [
  { spellId: 'alter-self', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'armor-of-agathys', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'bigby-s-hand', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'chromatic-orb', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'conjure-celestial', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'conjure-elemental', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'conjure-fey', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'conjure-minor-elementals', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'delayed-blast-fireball', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'dragon-s-breath', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'eldritch-blast', reason: 'each dart, ray or beam deals the stated dice and the projectile count scales; not modelled' },
  { spellId: 'elemental-weapon', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'enlarge-reduce', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'flame-blade', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'flame-strike', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'glyph-of-warding', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'hunger-of-hadar', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'jallarzi-s-storm-of-radiance', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'lightning-arrow', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'magic-missile', reason: 'each dart, ray or beam deals the stated dice and the projectile count scales; not modelled' },
  { spellId: 'meld-into-stone', reason: 'the stated damage is conditional (dealt to the caster if the stone is destroyed), not from casting' },
  { spellId: 'melf-s-acid-arrow', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'prismatic-spray', reason: 'each target is hit by one ray chosen by a d8 roll (Prismatic Rays table); not modelled' },
  { spellId: 'scorching-ray', reason: 'each dart, ray or beam deals the stated dice and the projectile count scales; not modelled' },
  { spellId: 'shillelagh', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'sorcerous-burst', reason: 'damage dice are stated without a fixed damage type (type chosen or not named)' },
  { spellId: 'spirit-guardians', reason: 'upcast dice apply to one of several damage hits; which one is not stated plainly' },
  { spellId: 'spiritual-weapon', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'toll-the-dead', reason: 'cantrip upgrade text is not the plain "increases by NdM when you reach levels 5, 11, 17" form' },
  { spellId: 'true-strike', reason: 'scaling text mentions damage but no "NdM <Type> damage" is stated' },
  { spellId: 'vitriolic-sphere', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'wall-of-ice', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'wall-of-thorns', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
  { spellId: 'witch-bolt', reason: 'higher-level damage text is not a plain "increases by NdM for each slot level above N"' },
];
