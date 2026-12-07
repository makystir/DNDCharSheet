/**
 * GOLDEN TABLE: species spells (FEAT-007; SPEC-03, SPEC-04, SPEC-08). Data only.
 *
 * Read from the PHB 2024 page images (printed pages):
 *  - p.186 Aasimar Light Bearer: you know Light; Charisma is the spellcasting ability.
 *  - p.190 Elven Lineages table: Drow Dancing Lights / Faerie Fire (3) / Darkness (5);
 *    High Elf Prestidigitation (swappable for a Wizard cantrip) / Detect Magic / Misty Step;
 *    Wood Elf Druidcraft / Longstrider / Pass without Trace. Int, Wis or Cha chosen with the lineage.
 *  - p.191 Gnomish Lineage: Forest Gnome Minor Illusion + Speak with Animals always prepared
 *    (free casts = Proficiency Bonus per Long Rest); Rock Gnome Mending + Prestidigitation.
 *  - p.197 Fiendish Legacies table + Otherworldly Presence (Thaumaturgy): Abyssal Poison Spray /
 *    Ray of Sickness / Hold Person; Chthonic Chill Touch / False Life / Ray of Enfeeblement;
 *    Infernal Fire Bolt / Hellish Rebuke / Darkness.
 *
 * Each row is at character level 5 with the chosen ability score 16 (PB 3, mod +3):
 * DC 14 and attack +6 (PHB 2024 ch.7 "Spellcasting"). FEAT-009 completes the other species rows.
 */
export interface SpeciesSpellRow {
  name: string;
  species: Record<string, string>;
  ability: 'int' | 'wis' | 'cha';
  cantrips: string[];
  /** Spells at level 5 (level 3 and 5 spells, or Speak with Animals). */
  spells: string[];
  /** Spells at level 1. */
  spellsAtLevel1: string[];
  /** Free casts per Long Rest at level 5, by spell id. */
  freeCasts: Record<string, number>;
  dc: number;
  attack: number;
}

export const SPECIES_SPELL_ROWS: SpeciesSpellRow[] = [
  { name: 'Aasimar', species: { id: 'aasimar', size: 'medium' }, ability: 'cha', cantrips: ['light'], spells: [], spellsAtLevel1: [], freeCasts: {}, dc: 14, attack: 6 },
  { name: 'Drow', species: { id: 'elf', elvenLineage: 'drow', spellcastingAbility: 'cha' }, ability: 'cha', cantrips: ['dancing-lights'], spells: ['faerie-fire', 'darkness'], spellsAtLevel1: [], freeCasts: { 'faerie-fire': 1, darkness: 1 }, dc: 14, attack: 6 },
  { name: 'High Elf', species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' }, ability: 'int', cantrips: ['prestidigitation'], spells: ['detect-magic', 'misty-step'], spellsAtLevel1: [], freeCasts: { 'detect-magic': 1, 'misty-step': 1 }, dc: 14, attack: 6 },
  { name: 'Wood Elf', species: { id: 'elf', elvenLineage: 'woodElf', spellcastingAbility: 'wis' }, ability: 'wis', cantrips: ['druidcraft'], spells: ['longstrider', 'pass-without-trace'], spellsAtLevel1: [], freeCasts: { longstrider: 1, 'pass-without-trace': 1 }, dc: 14, attack: 6 },
  { name: 'Forest Gnome', species: { id: 'gnome', gnomishLineage: 'forest', spellcastingAbility: 'int' }, ability: 'int', cantrips: ['minor-illusion'], spells: ['speak-with-animals'], spellsAtLevel1: ['speak-with-animals'], freeCasts: { 'speak-with-animals': 3 }, dc: 14, attack: 6 },
  { name: 'Rock Gnome', species: { id: 'gnome', gnomishLineage: 'rock', spellcastingAbility: 'int' }, ability: 'int', cantrips: ['mending', 'prestidigitation'], spells: [], spellsAtLevel1: [], freeCasts: {}, dc: 14, attack: 6 },
  { name: 'Abyssal Tiefling', species: { id: 'tiefling', fiendishLegacy: 'abyssal', spellcastingAbility: 'cha', size: 'medium' }, ability: 'cha', cantrips: ['thaumaturgy', 'poison-spray'], spells: ['ray-of-sickness', 'hold-person'], spellsAtLevel1: [], freeCasts: { 'ray-of-sickness': 1, 'hold-person': 1 }, dc: 14, attack: 6 },
  { name: 'Chthonic Tiefling', species: { id: 'tiefling', fiendishLegacy: 'chthonic', spellcastingAbility: 'wis', size: 'small' }, ability: 'wis', cantrips: ['thaumaturgy', 'chill-touch'], spells: ['false-life', 'ray-of-enfeeblement'], spellsAtLevel1: [], freeCasts: { 'false-life': 1, 'ray-of-enfeeblement': 1 }, dc: 14, attack: 6 },
  { name: 'Infernal Tiefling', species: { id: 'tiefling', fiendishLegacy: 'infernal', spellcastingAbility: 'int', size: 'medium' }, ability: 'int', cantrips: ['thaumaturgy', 'fire-bolt'], spells: ['hellish-rebuke', 'darkness'], spellsAtLevel1: [], freeCasts: { 'hellish-rebuke': 1, darkness: 1 }, dc: 14, attack: 6 },
];
/**
 * GOLDEN TABLE: species traits (FEAT-009; SPEC-05, SPEC-07, SPEC-09). Data only. All ten species,
 * every lineage, ancestry and legacy variant, read from the PHB 2024 page images (printed pages):
 *  - Resistances: Aasimar Celestial Resistance Necrotic and Radiant (p.186); Dragonborn by the
 *    Draconic Ancestors table (p.187, Black = Acid); Dwarf Dwarven Resilience Poison (p.188);
 *    Tiefling Fiendish Legacies table, level 1 column (p.197): Abyssal Poison, Chthonic Necrotic,
 *    Infernal Fire.
 *  - Limited uses: Aasimar Healing Hands once per Long Rest and Celestial Revelation (level 3) once
 *    per Long Rest (p.186); Dragonborn Breath Weapon Proficiency Bonus times per Long Rest and
 *    Draconic Flight (level 5) once per Long Rest (p.187); Dwarf Stonecunning PB per Long Rest
 *    (p.188); Goliath Giant Ancestry PB per Long Rest and Large Form (level 5) once per Long Rest
 *    (p.192); Orc Adrenaline Rush PB per Short or Long Rest and Relentless Endurance once per Long
 *    Rest (p.195). Forest Gnome Speak with Animals is in SPECIES_SPELL_ROWS above.
 *  - Human Resourceful: Heroic Inspiration after every Long Rest (p.194).
 *
 * Level 1 has Proficiency Bonus 2, level 5 has Proficiency Bonus 3. Each tracker is `[max, recharge]`.
 */
export type SpeciesTrackerTable = Record<string, [number, string]>;
export interface SpeciesTraitRow {
  name: string;
  species: Record<string, string>;
  resistances: string[];
  trackersLevel1: SpeciesTrackerTable;
  trackersLevel5: SpeciesTrackerTable;
  resourceful: boolean;
}
export const SPECIES_TRAIT_ROWS: SpeciesTraitRow[] = [
  { name: 'Aasimar', species: { id: 'aasimar', size: 'medium' }, resistances: ['Necrotic', 'Radiant'], trackersLevel1: { 'healing-hands': [1, 'long-rest'] }, trackersLevel5: { 'healing-hands': [1, 'long-rest'], 'celestial-revelation': [1, 'long-rest'] }, resourceful: false },
  { name: 'Black Dragonborn', species: { id: 'dragonborn', draconicAncestry: 'black' }, resistances: ['Acid'], trackersLevel1: { 'breath-weapon': [2, 'long-rest'] }, trackersLevel5: { 'breath-weapon': [3, 'long-rest'], 'draconic-flight': [1, 'long-rest'] }, resourceful: false },
  { name: 'Silver Dragonborn', species: { id: 'dragonborn', draconicAncestry: 'silver' }, resistances: ['Cold'], trackersLevel1: { 'breath-weapon': [2, 'long-rest'] }, trackersLevel5: { 'breath-weapon': [3, 'long-rest'], 'draconic-flight': [1, 'long-rest'] }, resourceful: false },
  { name: 'Dwarf', species: { id: 'dwarf' }, resistances: ['Poison'], trackersLevel1: { stonecunning: [2, 'long-rest'] }, trackersLevel5: { stonecunning: [3, 'long-rest'] }, resourceful: false },
  { name: 'Drow', species: { id: 'elf', elvenLineage: 'drow', spellcastingAbility: 'cha' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'High Elf', species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Wood Elf', species: { id: 'elf', elvenLineage: 'woodElf', spellcastingAbility: 'wis' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Forest Gnome', species: { id: 'gnome', gnomishLineage: 'forest', spellcastingAbility: 'int' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Rock Gnome', species: { id: 'gnome', gnomishLineage: 'rock', spellcastingAbility: 'int' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Goliath', species: { id: 'goliath', giantAncestry: 'stone' }, resistances: [], trackersLevel1: { 'giant-ancestry': [2, 'long-rest'] }, trackersLevel5: { 'giant-ancestry': [3, 'long-rest'], 'large-form': [1, 'long-rest'] }, resourceful: false },
  { name: 'Halfling', species: { id: 'halfling' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Human', species: { id: 'human', size: 'medium', skillfulSkill: 'insight' }, resistances: [], trackersLevel1: {}, trackersLevel5: {}, resourceful: true },
  { name: 'Orc', species: { id: 'orc' }, resistances: [], trackersLevel1: { 'adrenaline-rush': [2, 'short-or-long-rest'], 'relentless-endurance': [1, 'long-rest'] }, trackersLevel5: { 'adrenaline-rush': [3, 'short-or-long-rest'], 'relentless-endurance': [1, 'long-rest'] }, resourceful: false },
  { name: 'Abyssal Tiefling', species: { id: 'tiefling', fiendishLegacy: 'abyssal', spellcastingAbility: 'cha', size: 'medium' }, resistances: ['Poison'], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Chthonic Tiefling', species: { id: 'tiefling', fiendishLegacy: 'chthonic', spellcastingAbility: 'wis', size: 'small' }, resistances: ['Necrotic'], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
  { name: 'Infernal Tiefling', species: { id: 'tiefling', fiendishLegacy: 'infernal', spellcastingAbility: 'int', size: 'medium' }, resistances: ['Fire'], trackersLevel1: {}, trackersLevel5: {}, resourceful: false },
];