/**
 * GOLDEN (data only): the sixteen 2024 backgrounds, transcribed independently from
 * the PHB "Background Descriptions" (Docs/PlayersHandbook.md L7842-7993). Do NOT
 * edit to match the code. 	ool is the printed tool proficiency: a tool name, or a
 * category the player picks from (Artisan's Tools, Gaming Set, Musical Instrument).
 * gpA is the GP printed with option A; option B is always 50 GP (L7820).
 */
export interface GoldenBackground {
  id: string;
  abilities: readonly [string, string, string];
  feat: string;
  skills: readonly [string, string];
  /** A fixed tool's name, or the category the player chooses from. */
  tool: { fixed: string } | { category: 'artisans-tools' | 'gaming-set' | 'musical-instrument' };
  gpA: number;
}
export const BACKGROUNDS_GOLDEN: readonly GoldenBackground[] = [
  { id: 'acolyte', abilities: ['int', 'wis', 'cha'], feat: 'magic-initiate-cleric', skills: ['insight', 'religion'], tool: { fixed: "Calligrapher's Supplies" }, gpA: 8 },
  { id: 'artisan', abilities: ['str', 'dex', 'int'], feat: 'crafter', skills: ['investigation', 'persuasion'], tool: { category: 'artisans-tools' }, gpA: 32 },
  { id: 'charlatan', abilities: ['dex', 'con', 'cha'], feat: 'skilled', skills: ['deception', 'sleightOfHand'], tool: { fixed: 'Forgery Kit' }, gpA: 15 },
  { id: 'criminal', abilities: ['dex', 'con', 'int'], feat: 'alert', skills: ['sleightOfHand', 'stealth'], tool: { fixed: "Thieves' Tools" }, gpA: 16 },
  { id: 'entertainer', abilities: ['str', 'dex', 'cha'], feat: 'musician', skills: ['acrobatics', 'performance'], tool: { category: 'musical-instrument' }, gpA: 11 },
  { id: 'farmer', abilities: ['str', 'con', 'wis'], feat: 'tough', skills: ['animalHandling', 'nature'], tool: { fixed: "Carpenter's Tools" }, gpA: 30 },
  { id: 'guard', abilities: ['str', 'int', 'wis'], feat: 'alert', skills: ['athletics', 'perception'], tool: { category: 'gaming-set' }, gpA: 12 },
  { id: 'guide', abilities: ['dex', 'con', 'wis'], feat: 'magic-initiate-druid', skills: ['stealth', 'survival'], tool: { fixed: "Cartographer's Tools" }, gpA: 3 },
  { id: 'hermit', abilities: ['con', 'wis', 'cha'], feat: 'healer', skills: ['medicine', 'religion'], tool: { fixed: 'Herbalism Kit' }, gpA: 16 },
  { id: 'merchant', abilities: ['con', 'int', 'cha'], feat: 'lucky', skills: ['animalHandling', 'persuasion'], tool: { fixed: "Navigator's Tools" }, gpA: 22 },
  { id: 'noble', abilities: ['str', 'int', 'cha'], feat: 'skilled', skills: ['history', 'persuasion'], tool: { category: 'gaming-set' }, gpA: 29 },
  { id: 'sage', abilities: ['con', 'int', 'wis'], feat: 'magic-initiate-wizard', skills: ['arcana', 'history'], tool: { fixed: "Calligrapher's Supplies" }, gpA: 8 },
  { id: 'sailor', abilities: ['str', 'dex', 'wis'], feat: 'tavern-brawler', skills: ['acrobatics', 'perception'], tool: { fixed: "Navigator's Tools" }, gpA: 20 },
  { id: 'scribe', abilities: ['dex', 'int', 'wis'], feat: 'skilled', skills: ['investigation', 'perception'], tool: { fixed: "Calligrapher's Supplies" }, gpA: 23 },
  { id: 'soldier', abilities: ['str', 'dex', 'con'], feat: 'savage-attacker', skills: ['athletics', 'intimidation'], tool: { category: 'gaming-set' }, gpA: 14 },
  { id: 'wayfarer', abilities: ['dex', 'wis', 'cha'], feat: 'lucky', skills: ['insight', 'stealth'], tool: { fixed: "Thieves' Tools" }, gpA: 16 },
];
/** Feats a background gives that ask for proficiency picks (Crafter, Musician, Skilled). */
// Crafter, Musician, Skilled (proficiency picks) and Magic Initiate (spell picks, PHB 2024 p.201: Acolyte, Guide, Sage).
export const BACKGROUNDS_WITH_FEAT_PICKS = ['acolyte', 'artisan', 'charlatan', 'entertainer', 'guide', 'noble', 'sage', 'scribe'] as const;