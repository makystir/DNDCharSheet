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
