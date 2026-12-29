/**
 * D&D 5.5e (2024) equipment catalog — adventuring gear, tools, ammunition, and
 * equipment packs from PHB 2024 Chapter 6 "Equipment".
 *
 * A flat, typed data module mirroring src/data/weapons.ts / armor.ts: one
 * exported record keyed by item id, plus the id/enum unions derived from the
 * data so a persisted InventoryItem.catalogId and the catalog cannot drift.
 *
 * SOURCING / RULES COMPLIANCE
 * ---------------------------
 * Every weight/cost is transcribed from the PHB 2024 equipment tables, and each
 * entry carries a PER-ENTRY `source` citation naming the exact table/section +
 * markdown line it came from (rules-compliance rule 7 / blueprint §2.2, §7.5),
 * because equipment is drawn from MANY individual tables rather than one.
 * NO item is invented (rules-compliance rule 1). The optional `description` is a SHORT paraphrase for
 * the content-tooltip resolver surfaced in a later stage, with the operative
 * action/range/DC/duration retained but no long verbatim PHB prose (rule 5).
 *
 * SCOPE — REPRESENTATIVE SET (flagged for extension)
 * --------------------------------------------------
 * The full PHB gear/tools tables are large. This catalog covers (a) EVERY item
 * referenced by the current class starting-equipment strings in
 * src/data/classes.ts (verified by a coverage test), (b) all ammunition types,
 * (c) all five standard equipment packs plus the Priest's and Scholar's packs
 * the classes grant, and (d) the Spellcasting-Focus and Musical-Instrument
 * variants the classes grant. The remaining long tail (every artisan's tool,
 * every gaming set, every one-off gear item) can be appended later without any
 * structural change. See the implementer summary for the included/omitted list.
 *
 * COST NORMALISATION: all costs are stored in GP (costGp) for later
 * weight/encumbrance math. PHB 2024 "Coins" (L9247-9272): 1 GP = 10 SP =
 * 100 CP, so 1 SP = 0.1 GP, 5 SP = 0.5 GP, 1 CP = 0.01 GP, 5 CP = 0.05 GP,
 * 4 CP = 0.04 GP, 2 CP = 0.02 GP. The conversion is noted inline where applied.
 *
 * WEIGHT NORMALISATION: PHB 'Varies' / '—' (no listed weight) → 0 with a
 * comment, per the blueprint. OCR weight glyphs ('216.' → 2 lb, '416.' → 4 lb,
 * '716.' → 7 lb, '616.' → 6 lb, '1/2 lb' → 0.5 lb, 'l lb.' → 1 lb,
 * 'l½ lb' → 1.5 lb, '58½ lb.' → 58.5 lb) were corrected against the printed
 * tables. OCR cost glyph 'S0GP'/'SOGP' → 50 GP.
 *
 * AMMUNITION PACKAGING: the PHB "Ammunition" table (L9958-9964) lists weight
 * AND cost PER BUNDLE (the Amount you buy: Arrows 20, Bolts 20, Firearm Bullets
 * 10, Sling Bullets 20, Needles 50), not per piece. So weightLb/costGp on an
 * ammunition entry are the BUNDLE values and `packageSize` records how many
 * pieces that bundle contains. A2's weight/value math must divide by
 * packageSize (or treat a quantity of N pieces as ceil(N / packageSize)
 * bundles) rather than multiplying the bundle weight by the piece count — see
 * the ammunition unit regression test.
 */

import { MOUNT_VEHICLE_ENTRIES } from './mounts-vehicles';
/** What kind of equipment an entry is (drives resolver routing + UI grouping). */
export type EquipmentKind = 'gear' | 'tool' | 'ammunition' | 'pack' | 'consumable';

/** A single equipment entry transcribed from the PHB 2024 equipment tables. */
export interface EquipmentData {
  /** Kebab-case catalog id, e.g. 'healers-kit'. */
  id: string;
  /** Name as printed in the PHB. */
  name: string;
  /** Category for routing/grouping. */
  kind: EquipmentKind;
  /** Weight in pounds; 0 where the PHB lists 'Varies'/'—' (see header). For
   *  ammunition this is the weight of ONE BUNDLE of `packageSize` pieces. */
  weightLb: number;
  /**
   * Cost normalised to gold pieces. For ammunition this is the BUNDLE price.
   *
   * OPTIONAL by design (rules-compliance rule 1, review finding #3): the PHB
   * lists some items with a weight but NO purchase price (the Wizard's
   * Spellbook is the current example). For those entries `costGp` is OMITTED
   * and `unpriced: true` is set, so downstream value/purchase logic can tell
   * "costs 0 GP" apart from "the PHB states no price" rather than treating an
   * invented `costGp: 0` as free. Every PRICED entry carries a numeric costGp.
   */
  costGp?: number;
  /**
   * True only for entries the PHB lists WITHOUT a purchase price (see `costGp`).
   * When true, `costGp` is absent and MUST NOT be substituted with 0. Absent
   * (falsy) on every priced entry.
   */
  unpriced?: boolean;
  /**
   * For ammunition only: how many individual pieces one purchased bundle holds
   * (PHB 2024 "Ammunition" table, L9958-9964). `weightLb`/`costGp` describe one
   * bundle of this many pieces, so per-piece weight = weightLb / packageSize.
   * Absent on all non-ammunition entries.
   */
  packageSize?: number;
  /** Short paraphrase for the content tooltip (never verbatim PHB prose). */
  description?: string;
  /**
   * Per-entry PHB 2024 citation: the exact table/section + markdown line the row
   * was transcribed from (rules-compliance rule 7 / blueprint §2.2, §7.5).
   */
  source: string;
}

// PHB 2024 Chapter 6 "Equipment". Declaration order groups by kind for
// readability: ammunition, then packs, then consumables, then common gear,
// focuses, then common tools.
export const EQUIPMENT_CATALOG: Record<string, EquipmentData> = {
  // ── Ammunition (PHB 2024 "Ammunition" table, L9958-9964) ──────────────────
  // weightLb/costGp are PER BUNDLE; packageSize is the Amount you buy.
  arrows: {
    id: 'arrows',
    name: 'Arrows',
    kind: 'ammunition',
    weightLb: 1, // per bundle of 20
    costGp: 1,
    packageSize: 20,
    description: 'A bundle of 20 arrows for a bow; typically stored in a Quiver (bought separately).',
    source: 'PHB 2024 "Ammunition" table (p. 222: Arrows, 20, 1 lb., 1 GP)',
  },
  bolts: {
    id: 'bolts',
    name: 'Bolts',
    kind: 'ammunition',
    weightLb: 1.5, // OCR 'l½ lb.' → 1.5 lb, per bundle of 20
    costGp: 1,
    packageSize: 20,
    description: 'A bundle of 20 crossbow bolts; typically stored in a Case (bought separately).',
    source: 'PHB 2024 "Ammunition" table (p. 222: Bolts, 20, 1½ lb., 1 GP)',
  },
  'bullets-firearm': {
    id: 'bullets-firearm',
    name: 'Bullets, Firearm',
    kind: 'ammunition',
    weightLb: 2, // per bundle of 10
    costGp: 3,
    packageSize: 10,
    description: 'A bundle of 10 firearm bullets; typically stored in a Pouch (bought separately).',
    source: 'PHB 2024 "Ammunition" table (p. 222: Bullets, Firearm, 10, 2 lb., 3 GP)',
  },
  'bullets-sling': {
    id: 'bullets-sling',
    name: 'Bullets, Sling',
    kind: 'ammunition',
    weightLb: 1.5, // OCR 'l½ lb.' → 1.5 lb, per bundle of 20
    costGp: 0.04, // 4 CP (per bundle of 20)
    packageSize: 20,
    description: 'A bundle of 20 sling bullets; typically stored in a Pouch (bought separately).',
    source: 'PHB 2024 "Ammunition" table (p. 222: Bullets, Sling, 20, 1½ lb., 4 CP)',
  },
  needles: {
    id: 'needles',
    name: 'Needles',
    kind: 'ammunition',
    weightLb: 1, // per bundle of 50
    costGp: 1,
    packageSize: 50,
    description: 'A bundle of 50 blowgun needles; typically stored in a Pouch (bought separately).',
    source: 'PHB 2024 "Ammunition" table (p. 222: Needles, 50, 1 lb., 1 GP)',
  },
  // ── Equipment Packs (PHB 2024 "Adventuring Gear" table + pack descriptions) ─
  'burglars-pack': {
    id: 'burglars-pack',
    name: "Burglar's Pack",
    kind: 'pack',
    weightLb: 42,
    costGp: 16,
    description: 'Backpack, Ball Bearings, Bell, 10 Candles, Crowbar, Hooded Lantern, 7 Oil, 5 Rations, Rope, Tinderbox, Waterskin.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Burglar\'s Pack" (p. 224)',
  },
  'diplomats-pack': {
    id: 'diplomats-pack',
    name: "Diplomat's Pack",
    kind: 'pack',
    weightLb: 39,
    costGp: 39,
    description: 'Chest, Fine Clothes, Ink, 5 Ink Pens, Lamp, 2 Map/Scroll Cases, 4 Oil, 5 Paper, 5 Parchment, Perfume, Tinderbox.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Diplomat\'s Pack"',
  },
  'dungeoneers-pack': {
    id: 'dungeoneers-pack',
    name: "Dungeoneer's Pack",
    kind: 'pack',
    weightLb: 55,
    costGp: 12,
    description: 'Backpack, Caltrops, Crowbar, 2 Oil, 10 Rations, Rope, Tinderbox, 10 Torches, Waterskin.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Dungeoneer\'s Pack" (p. 225)',
  },
  'entertainers-pack': {
    id: 'entertainers-pack',
    name: "Entertainer's Pack",
    kind: 'pack',
    weightLb: 58.5, // OCR '58½ lb.' → 58.5 lb
    costGp: 40,
    description: 'Backpack, Bedroll, Bell, Bullseye Lantern, 3 Costumes, Mirror, 8 Oil, 9 Rations, Tinderbox, Waterskin.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Entertainer\'s Pack" (p. 225)',
  },
  'explorers-pack': {
    id: 'explorers-pack',
    name: "Explorer's Pack",
    kind: 'pack',
    weightLb: 55,
    costGp: 10,
    description: 'Backpack, Bedroll, 2 Oil, 10 Rations, Rope, Tinderbox, 10 Torches, Waterskin.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Explorer\'s Pack"',
  },
  'priests-pack': {
    id: 'priests-pack',
    name: "Priest's Pack",
    kind: 'pack',
    weightLb: 29,
    costGp: 33,
    description: 'Backpack, Blanket, Holy Water, Lamp, 7 Rations, Robe, Tinderbox.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Priest\'s Pack" (p. 228)',
  },
  'scholars-pack': {
    id: 'scholars-pack',
    name: "Scholar's Pack",
    kind: 'pack',
    weightLb: 22,
    costGp: 40,
    description: 'Backpack, Book, Ink, Ink Pen, Lamp, 10 Oil, 10 Parchment, Tinderbox.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Scholar\'s Pack" (p. 228)',
  },
  // ── Throwable / drinkable consumables (PHB 2024 gear descriptions) ─────────
  acid: {
    id: 'acid',
    name: 'Acid',
    kind: 'consumable',
    weightLb: 1,
    costGp: 25,
    description: 'Replace one attack to throw it at a target within 20 ft; Dex save (DC 8 + Dex mod + PB) or 2d6 Acid damage.',
    source: 'PHB 2024 "Acid" (p. 222); weight/cost p. 223',
  },
  'alchemists-fire': {
    id: 'alchemists-fire',
    name: "Alchemist's Fire",
    kind: 'consumable',
    weightLb: 1,
    costGp: 50,
    description: 'Replace one attack to throw it at a target within 20 ft; Dex save (DC 8 + Dex mod + PB) or 1d4 Fire damage and start burning.',
    source: 'PHB 2024 "Alchemist\'s Fire" (p. 222); weight/cost p. 223',
  },
  antitoxin: {
    id: 'antitoxin',
    name: 'Antitoxin',
    kind: 'consumable',
    weightLb: 0, // PHB lists no weight for Antitoxin → 0
    costGp: 50,
    description: 'Drink as a Bonus Action to gain Advantage on saves to avoid or end the Poisoned condition for 1 hour.',
    source: 'PHB 2024 "Antitoxin" (p. 222); cost p. 223',
  },
  'holy-water': {
    id: 'holy-water',
    name: 'Holy Water',
    kind: 'consumable',
    weightLb: 1,
    costGp: 25,
    description: 'Replace one attack to throw it at a target within 20 ft; if a Fiend or Undead, Dex save (DC 8 + Dex mod + PB) or 2d8 Radiant damage.',
    source: 'PHB 2024 "Holy Water" (p. 226); weight/cost p. 223',
  },
  'potion-of-healing': {
    id: 'potion-of-healing',
    name: 'Potion of Healing',
    kind: 'consumable',
    weightLb: 0.5, // PHB '1/2 lb.'
    costGp: 50, // OCR 'S0GP' → 50 GP
    description: 'Bonus Action to drink it, or administer it to a creature within 5 feet; the drinker regains 2d4 + 2 Hit Points.',
    source: 'PHB 2024 "Potion of Healing" (p. 228); weight/cost p. 223',
  },
  // ── Common Adventuring Gear (PHB 2024 "Adventuring Gear" table, L9958+) ────
  backpack: {
    id: 'backpack',
    name: 'Backpack',
    kind: 'gear',
    weightLb: 5,
    costGp: 2,
    description: 'Holds up to 30 pounds within 1 cubic foot; can serve as a saddlebag.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Backpack" (p. 224)',
  },
  bedroll: {
    id: 'bedroll',
    name: 'Bedroll',
    kind: 'gear',
    weightLb: 7, // OCR '716.' → 7 lb
    costGp: 1,
    description: 'Sleeps one Small/Medium creature; auto-succeed on saves vs extreme cold.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Bedroll"',
  },
  blanket: {
    id: 'blanket',
    name: 'Blanket',
    kind: 'gear',
    weightLb: 3,
    costGp: 0.5, // 5 SP
    description: 'While wrapped in it, you have Advantage on saves vs extreme cold.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223: Blanket, 3 lb., 5 SP)',
  },
  'ball-bearings': {
    id: 'ball-bearings',
    name: 'Ball Bearings',
    kind: 'gear',
    weightLb: 2, // OCR '216.' → 2 lb
    costGp: 1,
    description: 'Utilize action to spill over a 10-ft square within 10 ft; a creature entering it makes a DC 10 Dex save or falls Prone (10 min to recover).',
    source: 'PHB 2024 "Ball Bearings" (p. 224); weight/cost p. 223',
  },
  caltrops: {
    id: 'caltrops',
    name: 'Caltrops',
    kind: 'gear',
    weightLb: 2, // OCR '216.' → 2 lb
    costGp: 1,
    description: 'Utilize action to spread over a 5-ft square within 5 ft; a creature entering it makes a DC 15 Dex save or takes 1 Piercing and has Speed 0 until its next turn (10 min to recover).',
    source: 'PHB 2024 "Caltrops" (p. 224); weight/cost p. 223',
  },
  candle: {
    id: 'candle',
    name: 'Candle',
    kind: 'gear',
    weightLb: 0, // PHB lists no weight → 0
    costGp: 0.01, // 1 CP
    description: 'Sheds Bright Light in a 5-foot radius (and Dim Light 5 more) for 1 hour.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223) + "Candle"',
  },
  crowbar: {
    id: 'crowbar',
    name: 'Crowbar',
    kind: 'gear',
    weightLb: 5,
    costGp: 2,
    description: 'Grants Advantage on Strength checks where its leverage applies.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223: Crowbar, 5 lb., 2 GP)',
  },
  'grappling-hook': {
    id: 'grappling-hook',
    name: 'Grappling Hook',
    kind: 'gear',
    weightLb: 4,
    costGp: 2,
    description: 'Utilize action to throw it at a catch within 50 ft; it holds on a successful DC 13 Dex (Acrobatics) check, then you can climb a tied Rope.',
    source: 'PHB 2024 "Grappling Hook" (p. 225); weight/cost p. 223',
  },
  'healers-kit': {
    id: 'healers-kit',
    name: "Healer's Kit",
    kind: 'gear',
    weightLb: 3,
    costGp: 5,
    description: 'Ten uses; expend one as a Utilize action to stabilize a creature at 0 HP without a Wisdom (Medicine) check.',
    source: 'PHB 2024 "Healer\'s Kit" (p. 225); weight/cost p. 223',
  },
  'hooded-lantern': {
    id: 'hooded-lantern',
    name: 'Lantern, Hooded',
    kind: 'gear',
    weightLb: 2, // OCR '216.' → 2 lb
    costGp: 5,
    description: 'Burns Oil for Bright Light 30 ft (Dim 30 more); as a Bonus Action you can lower the hood to Dim Light 5 ft, or raise it again.',
    source: 'PHB 2024 "Lantern, Hooded" (p. 226); weight/cost p. 223',
  },
  'bullseye-lantern': {
    id: 'bullseye-lantern',
    name: 'Lantern, Bullseye',
    kind: 'gear',
    weightLb: 2, // OCR '216.' → 2 lb
    costGp: 10,
    description: 'Burns Oil for Bright Light in a 60-foot Cone (Dim 60 more).',
    source: 'PHB 2024 "Lantern, Bullseye" (p. 226); weight/cost p. 223',
  },
  oil: {
    id: 'oil',
    name: 'Oil',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.1, // 1 SP
    description: 'Attack action: replace one attack to throw a flask at a target within 20 ft; Dex save (DC 8 + Dex mod + PB) or covered in oil (takes +5 Fire damage if it takes Fire damage before the oil dries after 1 min). Utilize action: pour on level ground over a 5-ft square within 5 ft; if lit, deals 5 Fire damage (once per turn) to a creature entering or ending there. As fuel, a flask burns 6 hours in a Lamp or Lantern.',
    source: 'PHB 2024 "Oil" (p. 227); weight/cost p. 223',
  },
  rations: {
    id: 'rations',
    name: 'Rations',
    kind: 'gear',
    weightLb: 2,
    costGp: 0.5, // 5 SP
    description: 'A day of dry travel food (jerky, dried fruit, hardtack, nuts).',
    source: 'PHB 2024 "Rations" (p. 228); weight/cost p. 223',
  },
  rope: {
    id: 'rope',
    name: 'Rope',
    kind: 'gear',
    weightLb: 5,
    costGp: 1,
    description: '50 feet of rope; tie a knot on a DC 10 Dex (Sleight of Hand) check, burst it on a DC 20 Str (Athletics) check.',
    source: 'PHB 2024 "Rope" (p. 228); weight/cost p. 223',
  },
  tinderbox: {
    id: 'tinderbox',
    name: 'Tinderbox',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.5, // 5 SP
    description: 'Flint, steel, and tinder. Lighting a Candle, Lamp, Lantern, or Torch takes a Bonus Action; lighting any other fire takes 1 minute.',
    source: 'PHB 2024 "Tinderbox" (p. 229); weight/cost p. 223',
  },
  torch: {
    id: 'torch',
    name: 'Torch',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.01, // 1 CP
    description: 'Burns for 1 hour, shedding Bright Light in a 20-foot radius (Dim 20 more). With the Attack action you can strike with it as a Simple Melee weapon, dealing 1 Fire damage on a hit.',
    source: 'PHB 2024 "Torch" (p. 229); weight/cost p. 223',
  },
  waterskin: {
    id: 'waterskin',
    name: 'Waterskin',
    kind: 'gear',
    weightLb: 5, // PHB '5 lb. (full)'
    costGp: 0.2, // 2 SP
    description: 'Holds 4 pints of liquid; weight is for a full skin.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223: Waterskin, 5 lb. (full), 2 SP)',
  },
  quiver: {
    id: 'quiver',
    name: 'Quiver',
    kind: 'gear',
    weightLb: 1,
    costGp: 1,
    description: 'Holds up to 20 arrows.',
    source: 'PHB 2024 "Quiver" (p. 228); weight/cost p. 223',
  },
  pouch: {
    id: 'pouch',
    name: 'Pouch',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.5, // 5 SP
    description: 'Holds up to 6 pounds within one-fifth of a cubic foot; used for bullets, needles, or small items.',
    source: 'PHB 2024 "Pouch" (p. 223); weight/cost p. 223',
  },
  'case-crossbow-bolt': {
    id: 'case-crossbow-bolt',
    name: 'Case, Crossbow Bolt',
    kind: 'gear',
    weightLb: 1,
    costGp: 1,
    description: 'Holds up to 20 crossbow bolts.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223: Case, Crossbow Bolt, 1 lb., 1 GP)',
  },
  robe: {
    id: 'robe',
    name: 'Robe',
    kind: 'gear',
    weightLb: 4, // OCR '416.' → 4 lb
    costGp: 1,
    description: 'A garment of vocational or ceremonial significance; some places admit only people wearing a Robe of certain colors or symbols.',
    source: 'PHB 2024 "Robe" (p. 228); weight/cost p. 223',
  },
  book: {
    id: 'book',
    name: 'Book',
    kind: 'gear',
    weightLb: 5,
    costGp: 25,
    description: 'Fiction or nonfiction; consulting an accurate nonfiction Book on its topic gives a +5 bonus to Intelligence (Arcana, History, Nature, or Religion) checks about that topic.',
    source: 'PHB 2024 "Book" (p. 224); weight/cost p. 223',
  },
  // ── Spellcasting Foci (PHB 2024 focus tables; granted by caster classes) ──
  'component-pouch': {
    id: 'component-pouch',
    name: 'Component Pouch',
    kind: 'gear',
    weightLb: 2, // OCR '216.' → 2 lb
    costGp: 25,
    description: 'A watertight pouch holding the free Material components of your spells.',
    source: 'PHB 2024 "Adventuring Gear" table (p. 223: Component Pouch, 2 lb., 25 GP)',
  },
  spellbook: {
    id: 'spellbook',
    name: 'Spellbook',
    kind: 'gear',
    weightLb: 3, // PHB 2024 "Wizard: Spellbook": a Tiny object weighing 3 lb.
    // The PHB gives the Spellbook a 3 lb. weight but NO purchase price (it is
    // granted to Wizards), so `costGp` is OMITTED and `unpriced` is set rather
    // than inventing `costGp: 0`, which would wrongly mean "free" (finding #3 /
    // rules-compliance rule 1).
    unpriced: true,
    description: 'A Wizard\u2019s unique 100-page book of scribed spells; usable as a Spellcasting Focus and readable only by you (or via Identify).',
    source: 'PHB 2024 "Wizard: Spellbook" (p. 165): Tiny object, weighs 3 lb.',
  },
  // Arcane Focus variants (PHB 2024 "Arcane Focuses" table, L10012-L10016).
  'arcane-focus-crystal': {
    id: 'arcane-focus-crystal',
    name: 'Arcane Focus (Crystal)',
    kind: 'gear',
    weightLb: 1,
    costGp: 10,
    description: 'A crystal carved to channel arcane magic; a Spellcasting Focus for Sorcerers, Warlocks, and Wizards.',
    source: 'PHB 2024 "Arcane Focuses" table (p. 224: Crystal, 1 lb., 10 GP)',
  },
  'arcane-focus-orb': {
    id: 'arcane-focus-orb',
    name: 'Arcane Focus (Orb)',
    kind: 'gear',
    weightLb: 3,
    costGp: 20,
    description: 'An orb carved to channel arcane magic; a Spellcasting Focus for Sorcerers, Warlocks, and Wizards.',
    source: 'PHB 2024 "Arcane Focuses" table (p. 224: Orb, 3 lb., 20 GP)',
  },
  'arcane-focus-rod': {
    id: 'arcane-focus-rod',
    name: 'Arcane Focus (Rod)',
    kind: 'gear',
    weightLb: 2,
    costGp: 10,
    description: 'A rod carved to channel arcane magic; a Spellcasting Focus for Sorcerers, Warlocks, and Wizards.',
    source: 'PHB 2024 "Arcane Focuses" table (p. 224: Rod, 2 lb., 10 GP)',
  },
  'arcane-focus-staff': {
    id: 'arcane-focus-staff',
    name: 'Arcane Focus (Staff)',
    kind: 'gear',
    weightLb: 4,
    costGp: 5,
    description: 'A staff (also a Quarterstaff) carved to channel arcane magic; a Spellcasting Focus for Sorcerers, Warlocks, and Wizards.',
    source: 'PHB 2024 "Arcane Focuses" table (p. 224: Staff, 4 lb., 5 GP)',
  },
  'arcane-focus-wand': {
    id: 'arcane-focus-wand',
    name: 'Arcane Focus (Wand)',
    kind: 'gear',
    weightLb: 1,
    costGp: 10,
    description: 'A wand carved to channel arcane magic; a Spellcasting Focus for Sorcerers, Warlocks, and Wizards.',
    source: 'PHB 2024 "Arcane Focuses" table (p. 224: Wand, 1 lb., 10 GP)',
  },
  // Druidic Focus variants (PHB 2024 "Druidic Focuses" table, L10130-L10133).
  'druidic-focus-sprig': {
    id: 'druidic-focus-sprig',
    name: 'Druidic Focus (Sprig of Mistletoe)',
    kind: 'gear',
    weightLb: 0, // PHB lists no weight → 0
    costGp: 1,
    description: 'A sprig of mistletoe to channel primal magic; a Spellcasting Focus for Druids and Rangers.',
    source: 'PHB 2024 "Druidic Focuses" table (p. 225: Sprig of mistletoe, —, 1 GP)',
  },
  'druidic-focus-staff': {
    id: 'druidic-focus-staff',
    name: 'Druidic Focus (Wooden Staff)',
    kind: 'gear',
    weightLb: 4,
    costGp: 5,
    description: 'A wooden staff (also a Quarterstaff) to channel primal magic; a Spellcasting Focus for Druids and Rangers.',
    source: 'PHB 2024 "Druidic Focuses" table (p. 225: Wooden staff, 4 lb., 5 GP)',
  },
  'druidic-focus-yew-wand': {
    id: 'druidic-focus-yew-wand',
    name: 'Druidic Focus (Yew Wand)',
    kind: 'gear',
    weightLb: 1,
    costGp: 10,
    description: 'A yew wand to channel primal magic; a Spellcasting Focus for Druids and Rangers.',
    source: 'PHB 2024 "Druidic Focuses" table (p. 225: Yew wand, 1 lb., 10 GP)',
  },
  // Holy Symbol variants (PHB 2024 "Holy Symbols" table, L10170-L10172).
  'holy-symbol-amulet': {
    id: 'holy-symbol-amulet',
    name: 'Holy Symbol (Amulet)',
    kind: 'gear',
    weightLb: 1,
    costGp: 5,
    description: 'A bejeweled or painted amulet (worn or held) to channel divine magic; a Spellcasting Focus for Clerics and Paladins.',
    source: 'PHB 2024 "Holy Symbols" table (p. 226: Amulet, 1 lb., 5 GP)',
  },
  'holy-symbol-emblem': {
    id: 'holy-symbol-emblem',
    name: 'Holy Symbol (Emblem)',
    kind: 'gear',
    weightLb: 0, // PHB lists no weight (borne on fabric or a Shield) → 0
    costGp: 5,
    description: 'An emblem borne on fabric or a Shield to channel divine magic; a Spellcasting Focus for Clerics and Paladins.',
    source: 'PHB 2024 "Holy Symbols" table (p. 226: Emblem, —, 5 GP)',
  },
  'holy-symbol-reliquary': {
    id: 'holy-symbol-reliquary',
    name: 'Holy Symbol (Reliquary)',
    kind: 'gear',
    weightLb: 2,
    costGp: 5,
    description: 'A held reliquary to channel divine magic; a Spellcasting Focus for Clerics and Paladins.',
    source: 'PHB 2024 "Holy Symbols" table (p. 226: Reliquary, 2 lb., 5 GP)',
  },
  // ── Common Tools (PHB 2024 "Tools" entries, L9662-L9918) ──────────────────
  'thieves-tools': {
    id: 'thieves-tools',
    name: "Thieves' Tools",
    kind: 'tool',
    weightLb: 1,
    costGp: 25,
    description: 'A Dexterity tool used to pick a lock (DC 15) or disarm a trap (DC 15).',
    source: 'PHB 2024 "Thieves\' Tools" (p. 221): 25 GP, Weight 1 lb.',
  },
  'herbalism-kit': {
    id: 'herbalism-kit',
    name: 'Herbalism Kit',
    kind: 'tool',
    weightLb: 3,
    costGp: 5,
    description: 'An Intelligence tool to identify plants and craft Antitoxin, Healer\u2019s Kits, and Potions of Healing.',
    source: 'PHB 2024 "Herbalism Kit" (p. 221): 5 GP, Weight 3 lb.',
  },
  'smiths-tools': {
    id: 'smiths-tools',
    name: "Smith's Tools",
    kind: 'tool',
    weightLb: 8,
    costGp: 20,
    description: "Artisan's Tools (Strength); Utilize: pry open a door or container (DC 20). Forges metal weapons and armor.",
    source: 'PHB 2024 "Smith\'s Tools" (p. 221): 20 GP, Weight 8 lb.',
  },
  'carpenters-tools': {
    id: 'carpenters-tools',
    name: "Carpenter's Tools",
    kind: 'tool',
    weightLb: 6,
    costGp: 8,
    description: "Artisan's Tools (Strength); Utilize: seal or pry open a door or container (DC 20).",
    source: 'PHB 2024 "Carpenter\'s Tools" (p. 220): 8 GP, Weight 6 lb.',
  },
  'navigators-tools': {
    id: 'navigators-tools',
    name: "Navigator's Tools",
    kind: 'tool',
    weightLb: 2,
    costGp: 25,
    description: 'A Wisdom tool to plot a course or determine position by stargazing.',
    source: 'PHB 2024 "Navigator\'s Tools" (p. 221): 25 GP, Weight 2 lb.',
  },
  // ── Artisan's Tools variants (PHB 2024 "Artisan's Tools", L9662-L9862) ─────
  // The full legal Artisan's Tools category, so a class/background grant of
  // "Artisan's Tools" resolves every option to a real catalog entry (finding
  // #3). Carpenter's/Smith's are declared above with the common tools; the rest
  // follow here. Each requires a separate proficiency (PHB L9664).
  'alchemists-supplies': {
    id: 'alchemists-supplies',
    name: "Alchemist's Supplies",
    kind: 'tool',
    weightLb: 8,
    costGp: 50,
    description: "Artisan's Tools (Intelligence); Utilize: identify a substance (DC 15) or start a fire (DC 15).",
    source: 'PHB 2024 "Alchemist\'s Supplies" (p. 220): 50 GP, Weight 8 lb.',
  },
  'brewers-supplies': {
    id: 'brewers-supplies',
    name: "Brewer's Supplies",
    kind: 'tool',
    weightLb: 9,
    costGp: 20,
    description: "Artisan's Tools (Intelligence); Utilize: detect poisoned drink (DC 15) or identify alcohol (DC 10).",
    source: 'PHB 2024 "Brewer\'s Supplies" (p. 220): 20 GP, Weight 9 lb.',
  },
  'calligraphers-supplies': {
    id: 'calligraphers-supplies',
    name: "Calligrapher's Supplies",
    kind: 'tool',
    weightLb: 5,
    costGp: 10,
    description: "Artisan's Tools (Dexterity); Utilize: write flourished text that guards against forgery (DC 15).",
    source: 'PHB 2024 "Calligrapher\'s Supplies" (p. 220): 10 GP, Weight 5 lb.',
  },
  'cartographers-tools': {
    id: 'cartographers-tools',
    name: "Cartographer's Tools",
    kind: 'tool',
    weightLb: 6,
    costGp: 15,
    description: "Artisan's Tools (Wisdom); Utilize: draft a map of a small area (DC 15).",
    source: 'PHB 2024 "Cartographer\'s Tools" (p. 220): 15 GP, Weight 6 lb.',
  },
  'cobblers-tools': {
    id: 'cobblers-tools',
    name: "Cobbler's Tools",
    kind: 'tool',
    weightLb: 5,
    costGp: 5,
    description: "Artisan's Tools (Dexterity); Utilize: modify footwear to give Advantage on the wearer's next Dexterity (Acrobatics) check (DC 10).",
    source: 'PHB 2024 "Cobbler\'s Tools" (p. 220): 5 GP, Weight 5 lb.',
  },
  'cooks-utensils': {
    id: 'cooks-utensils',
    name: "Cook's Utensils",
    kind: 'tool',
    weightLb: 8,
    costGp: 1,
    description: "Artisan's Tools (Wisdom); Utilize: improve food's flavor (DC 10) or detect spoiled or poisoned food (DC 15).",
    source: 'PHB 2024 "Cook\'s Utensils" (p. 220): 1 GP, Weight 8 lb.',
  },
  'glassblowers-tools': {
    id: 'glassblowers-tools',
    name: "Glassblower's Tools",
    kind: 'tool',
    weightLb: 5,
    costGp: 30,
    description: "Artisan's Tools (Intelligence); Utilize: discern what a glass object held in the past 24 hours (DC 15).",
    source: 'PHB 2024 "Glassblower\'s Tools" (p. 220): 30 GP, Weight 5 lb.',
  },
  'jewelers-tools': {
    id: 'jewelers-tools',
    name: "Jeweler's Tools",
    kind: 'tool',
    weightLb: 2,
    costGp: 25,
    description: "Artisan's Tools (Intelligence); Utilize: discern a gem's value (DC 15).",
    source: 'PHB 2024 "Jeweler\'s Tools" (p. 220): 25 GP, Weight 2 lb.',
  },
  'leatherworkers-tools': {
    id: 'leatherworkers-tools',
    name: "Leatherworker's Tools",
    kind: 'tool',
    weightLb: 5,
    costGp: 5,
    description: "Artisan's Tools (Dexterity); Utilize: add a design to a leather item (DC 10).",
    source: 'PHB 2024 "Leatherworker\'s Tools" (p. 220): 5 GP, Weight 5 lb.',
  },
  'masons-tools': {
    id: 'masons-tools',
    name: "Mason's Tools",
    kind: 'tool',
    weightLb: 8,
    costGp: 10,
    description: "Artisan's Tools (Strength); Utilize: chisel a symbol or hole in stone (DC 10).",
    source: 'PHB 2024 "Mason\'s Tools" (p. 221): 10 GP, Weight 8 lb.',
  },
  'painters-supplies': {
    id: 'painters-supplies',
    name: "Painter's Supplies",
    kind: 'tool',
    weightLb: 5,
    costGp: 10,
    description: "Artisan's Tools (Wisdom); Utilize: paint a recognizable image of something you've seen (DC 10).",
    source: 'PHB 2024 "Painter\'s Supplies" (p. 221): 10 GP, Weight 5 lb.',
  },
  'potters-tools': {
    id: 'potters-tools',
    name: "Potter's Tools",
    kind: 'tool',
    weightLb: 3,
    costGp: 10,
    description: "Artisan's Tools (Intelligence); Utilize: discern what a ceramic object held in the past 24 hours (DC 15).",
    source: 'PHB 2024 "Potter\'s Tools" (p. 221): 10 GP, Weight 3 lb.',
  },
  'tinkers-tools': {
    id: 'tinkers-tools',
    name: "Tinker's Tools",
    kind: 'tool',
    weightLb: 10,
    costGp: 50,
    description: "Artisan's Tools (Dexterity); Utilize: assemble a Tiny item of scrap that falls apart in 1 minute (DC 20).",
    source: 'PHB 2024 "Tinker\'s Tools" (p. 221): 50 GP, Weight 10 lb.',
  },
  'weavers-tools': {
    id: 'weavers-tools',
    name: "Weaver's Tools",
    kind: 'tool',
    weightLb: 5,
    costGp: 1,
    description: "Artisan's Tools (Dexterity); Utilize: mend a tear in clothing (DC 10) or sew a Tiny design (DC 10).",
    source: 'PHB 2024 "Weaver\'s Tools" (p. 221): 1 GP, Weight 5 lb.',
  },
  'woodcarvers-tools': {
    id: 'woodcarvers-tools',
    name: "Woodcarver's Tools",
    kind: 'tool',
    weightLb: 5,
    costGp: 1,
    description: "Artisan's Tools (Dexterity); Utilize: carve a pattern in wood (DC 10).",
    source: 'PHB 2024 "Woodcarver\'s Tools" (p. 221): 1 GP, Weight 5 lb.',
  },
  'disguise-kit': {
    id: 'disguise-kit',
    name: 'Disguise Kit',
    kind: 'tool',
    // 3 lb: the OCR interleaves "Weight: 3 lb." (Disguise) and "Weight: 5 lb."
    // (Forgery Kit) between the two entries. Verified against the official 2024
    // listing (D&D Beyond ≈ 1.5 kg): Disguise Kit = 3 lb,
    // Forgery Kit = 5 lb.
    weightLb: 3,
    costGp: 25,
    description: 'A Charisma tool used to apply makeup (DC 10) and craft costumes.',
    source: 'PHB 2024 "Disguise Kit" (p. 221): 25 GP, Weight 3 lb. (verified; see comment)',
  },
  // Musical Instrument variants (PHB 2024 "Musical Instrument" (L9890-L9896)).
  // A Bard can use any of these as a Spellcasting Focus.
  'instrument-bagpipes': {
    id: 'instrument-bagpipes',
    name: 'Bagpipes',
    kind: 'tool',
    weightLb: 6,
    costGp: 30,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: Bagpipes, 30 GP, 6 lb.)',
  },
  'instrument-drum': {
    id: 'instrument-drum',
    name: 'Drum',
    kind: 'tool',
    weightLb: 3,
    costGp: 6,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: drum, 6 GP, 3 lb.)',
  },
  'instrument-dulcimer': {
    id: 'instrument-dulcimer',
    name: 'Dulcimer',
    kind: 'tool',
    weightLb: 10,
    costGp: 25,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: dulcimer, 25 GP, 10 lb.)',
  },
  'instrument-flute': {
    id: 'instrument-flute',
    name: 'Flute',
    kind: 'tool',
    weightLb: 1,
    costGp: 2,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: flute, 2 GP, 1 lb.)',
  },
  'instrument-horn': {
    id: 'instrument-horn',
    name: 'Horn',
    kind: 'tool',
    weightLb: 2,
    costGp: 3,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: horn, 3 GP, 2 lb.)',
  },
  'instrument-lute': {
    id: 'instrument-lute',
    name: 'Lute',
    kind: 'tool',
    weightLb: 2,
    costGp: 35,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: lute, 35 GP, 2 lb.)',
  },
  'instrument-lyre': {
    id: 'instrument-lyre',
    name: 'Lyre',
    kind: 'tool',
    weightLb: 2,
    costGp: 30,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: lyre, 30 GP, 2 lb.)',
  },
  'instrument-pan-flute': {
    id: 'instrument-pan-flute',
    name: 'Pan Flute',
    kind: 'tool',
    weightLb: 2,
    costGp: 12,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: pan flute, 12 GP, 2 lb.)',
  },
  'instrument-shawm': {
    id: 'instrument-shawm',
    name: 'Shawm',
    kind: 'tool',
    weightLb: 1,
    costGp: 2,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: shawm, 2 GP, 1 lb.)',
  },
  'instrument-viol': {
    id: 'instrument-viol',
    name: 'Viol',
    kind: 'tool',
    weightLb: 1,
    costGp: 30,
    description: 'A musical instrument; a Bard can use it as a Spellcasting Focus.',
    source: 'PHB 2024 "Musical Instrument" variants (p. 221: viol, 30 GP, 1 lb.)',
  },
  'lamp': {
    id: 'lamp',
    name: 'Lamp',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.5,
    description: 'Burns Oil as fuel for Bright Light in a 15-foot radius and Dim Light for 30 feet more.',
    source: 'PHB 2024 Lamp (1 lb., 5 SP, p.223 table)',
  },
  'parchment': {
    id: 'parchment',
    name: 'Parchment',
    kind: 'gear',
    weightLb: 0,
    costGp: 0.1,
    description: 'One sheet holds about 250 handwritten words. Priced per sheet.',
    source: 'PHB 2024 Parchment (no weight, 1 SP, p.223 table)',
  },
  'costume': {
    id: 'costume',
    name: 'Costume',
    kind: 'gear',
    weightLb: 4,
    costGp: 5,
    description: 'While worn, you have Advantage on ability checks to impersonate the person or type of person it represents.',
    source: 'PHB 2024 Costume (4 lb., 5 GP, p.223 table)',
  },
  'clothes-fine': {
    id: 'clothes-fine',
    name: 'Clothes, Fine',
    kind: 'gear',
    weightLb: 6,
    costGp: 15,
    description: 'Expensive, well-made clothing.',
    source: 'PHB 2024 Clothes, Fine (6 lb., 15 GP, p.223 table)',
  },
  'clothes-travelers': {
    id: 'clothes-travelers',
    name: "Clothes, Traveler's",
    kind: 'gear',
    weightLb: 4,
    costGp: 2,
    description: 'Resilient garments designed for travel in various environments.',
    source: 'PHB 2024 Clothes, Traveler\'s (4 lb., 2 GP, p.223 table)',
  },
  'tent': {
    id: 'tent',
    name: 'Tent',
    kind: 'gear',
    weightLb: 20,
    costGp: 2,
    description: 'Sleeps up to two Small or Medium creatures.',
    source: 'PHB 2024 Tent (20 lb., 2 GP, p.223 table)',
  },
  'perfume': {
    id: 'perfume',
    name: 'Perfume',
    kind: 'gear',
    weightLb: 0,
    costGp: 5,
    description: 'Comes in a 4-ounce vial. For 1 hour after applying it, you have Advantage on Charisma (Persuasion) checks to influence an Indifferent Humanoid within 5 feet.',
    source: 'PHB 2024 Perfume (no weight, 5 GP, p.223 table)',
  },
  'mirror': {
    id: 'mirror',
    name: 'Mirror',
    kind: 'gear',
    weightLb: 0.5,
    costGp: 5,
    description: 'A handheld steel mirror, useful for cosmetics, peeking around corners and reflecting light as a signal.',
    source: 'PHB 2024 Mirror (1/2 lb., 5 GP, p.223 table)',
  },
  'shovel': {
    id: 'shovel',
    name: 'Shovel',
    kind: 'gear',
    weightLb: 5,
    costGp: 2,
    description: 'Working for 1 hour, you can dig a hole 5 feet on each side in soil or similar material.',
    source: 'PHB 2024 Shovel (5 lb., 2 GP, p.223 table)',
  },
  'pot-iron': {
    id: 'pot-iron',
    name: 'Pot, Iron',
    kind: 'gear',
    weightLb: 10,
    costGp: 2,
    description: 'Holds up to 1 gallon.',
    source: 'PHB 2024 Pot, Iron (10 lb., 2 GP, p.223 table)',
  },
  'manacles': {
    id: 'manacles',
    name: 'Manacles',
    kind: 'gear',
    weightLb: 6,
    costGp: 2,
    description: 'Utilize action: bind an unwilling Small or Medium creature within 5 feet that is Grappled, Incapacitated, or Restrained (DC 13 Dexterity (Sleight of Hand) check). A bound creature has Disadvantage on attack rolls.',
    source: 'PHB 2024 Manacles (6 lb., 2 GP, p.223 table)',
  },
  'forgery-kit': {
    id: 'forgery-kit',
    name: 'Forgery Kit',
    kind: 'tool',
    weightLb: 5,
    costGp: 15,
    description: 'Dexterity tool. Utilize: mimic 10 or fewer words of someone else\'s handwriting (DC 15), or duplicate a wax seal (DC 20).',
    source: 'PHB 2024 Forgery Kit (15 GP, 5 lb., p.221)',
  },
  'gaming-set-dice': {
    id: 'gaming-set-dice',
    name: 'Dice Set',
    kind: 'tool',
    weightLb: 0,
    costGp: 0.1,
    description: 'Gaming Set (Wisdom); Utilize: discern whether someone is cheating (DC 10), or win the game (DC 20).',
    source: 'PHB 2024 Gaming Set variants (dice 1 SP, no weight, p.221)',
  },
  'gaming-set-dragonchess': {
    id: 'gaming-set-dragonchess',
    name: 'Dragonchess Set',
    kind: 'tool',
    weightLb: 0,
    costGp: 1,
    description: 'Gaming Set (Wisdom); Utilize: discern whether someone is cheating (DC 10), or win the game (DC 20).',
    source: 'PHB 2024 Gaming Set variants (dragonchess 1 GP, no weight, p.221)',
  },
  'gaming-set-playing-cards': {
    id: 'gaming-set-playing-cards',
    name: 'Playing Cards',
    kind: 'tool',
    weightLb: 0,
    costGp: 0.5,
    description: 'Gaming Set (Wisdom); Utilize: discern whether someone is cheating (DC 10), or win the game (DC 20).',
    source: 'PHB 2024 Gaming Set variants (playing cards 5 SP, no weight, p.221)',
  },
  'gaming-set-three-dragon-ante': {
    id: 'gaming-set-three-dragon-ante',
    name: 'Three-Dragon Ante Set',
    kind: 'tool',
    weightLb: 0,
    costGp: 1,
    description: 'Gaming Set (Wisdom); Utilize: discern whether someone is cheating (DC 10), or win the game (DC 20).',
    source: 'PHB 2024 Gaming Set variants (three-dragon ante 1 GP, no weight, p.221)',
  },
  // Adventuring Gear the first pass left out (PHB 2024 Adventuring Gear table and item headings; Poisoner's Kit from Tools).
  'barrel': {
    id: 'barrel',
    name: 'Barrel',
    kind: 'gear',
    weightLb: 70,
    costGp: 2,
    description: 'Holds up to 40 gallons of liquid or 4 cubic feet of dry goods.',
    source: 'PHB 2024 Adventuring Gear table (Barrel, 70 lb., 2 GP)',
  },
  'basket': {
    id: 'basket',
    name: 'Basket',
    kind: 'gear',
    weightLb: 2,
    costGp: 0.4,
    description: 'Holds up to 40 pounds within 2 cubic feet.',
    source: 'PHB 2024 Adventuring Gear table (Basket, 2 lb., 4 SP)',
  },
  'bell': {
    id: 'bell',
    name: 'Bell',
    kind: 'gear',
    weightLb: 0,
    costGp: 1,
    description: 'Rung as a Utilize action, it can be heard up to 60 feet away.',
    source: 'PHB 2024 Adventuring Gear table (Bell, no weight, 1 GP)',
  },
  'block-and-tackle': {
    id: 'block-and-tackle',
    name: 'Block and Tackle',
    kind: 'gear',
    weightLb: 5,
    costGp: 1,
    description: 'Lets you hoist up to four times the weight you can normally lift.',
    source: 'PHB 2024 Adventuring Gear table (Block and Tackle, 5 lb., 1 GP)',
  },
  'bottle-glass': {
    id: 'bottle-glass',
    name: 'Bottle, Glass',
    kind: 'gear',
    weightLb: 2,
    costGp: 2,
    description: 'Holds up to 1 1/2 pints.',
    source: 'PHB 2024 Adventuring Gear table (Bottle, Glass, 2 lb., 2 GP)',
  },
  'bucket': {
    id: 'bucket',
    name: 'Bucket',
    kind: 'gear',
    weightLb: 2,
    costGp: 0.05,
    description: 'Holds up to half a cubic foot of contents.',
    source: 'PHB 2024 Adventuring Gear table (Bucket, 2 lb., 5 CP)',
  },
  'case-map-or-scroll': {
    id: 'case-map-or-scroll',
    name: 'Case, Map or Scroll',
    kind: 'gear',
    weightLb: 1,
    costGp: 1,
    description: 'Holds up to 10 sheets of paper or 5 sheets of parchment.',
    source: 'PHB 2024 Adventuring Gear table (Case, Map or Scroll, 1 lb., 1 GP)',
  },
  'chain': {
    id: 'chain',
    name: 'Chain',
    kind: 'gear',
    weightLb: 10,
    costGp: 5,
    description: 'Can bind a Grappled, Incapacitated or Restrained creature (DC 13 Strength (Athletics) to wrap; DC 18 Dexterity (Acrobatics) to escape; DC 20 Strength (Athletics) to burst).',
    source: 'PHB 2024 Adventuring Gear table (Chain, 10 lb., 5 GP)',
  },
  'chest': {
    id: 'chest',
    name: 'Chest',
    kind: 'gear',
    weightLb: 25,
    costGp: 5,
    description: 'Holds up to 12 cubic feet of contents.',
    source: 'PHB 2024 Adventuring Gear table (Chest, 25 lb., 5 GP)',
  },
  'climbers-kit': {
    id: 'climbers-kit',
    name: 'Climber\'s Kit',
    kind: 'gear',
    weightLb: 12,
    costGp: 25,
    description: 'Utilize to anchor yourself: you cannot fall more than 25 feet from the anchor point.',
    source: 'PHB 2024 Adventuring Gear table (Climber\'s Kit, 12 lb., 25 GP)',
  },
  'flask': {
    id: 'flask',
    name: 'Flask',
    kind: 'gear',
    weightLb: 1,
    costGp: 0.02,
    description: 'Holds up to 1 pint.',
    source: 'PHB 2024 Adventuring Gear table (Flask, 1 lb., 2 CP)',
  },
  'hunting-trap': {
    id: 'hunting-trap',
    name: 'Hunting Trap',
    kind: 'gear',
    weightLb: 25,
    costGp: 5,
    description: 'Utilize to set it. A creature stepping on it makes a DC 13 Dexterity save or takes 1d4 Piercing damage and has Speed 0 until the start of its next turn.',
    source: 'PHB 2024 Adventuring Gear table (Hunting Trap, 25 lb., 5 GP)',
  },
  'ink': {
    id: 'ink',
    name: 'Ink',
    kind: 'gear',
    weightLb: 0,
    costGp: 10,
    description: 'A 1-ounce bottle, enough to write about 500 pages.',
    source: 'PHB 2024 Adventuring Gear table (Ink, no weight, 10 GP)',
  },
  'ink-pen': {
    id: 'ink-pen',
    name: 'Ink Pen',
    kind: 'gear',
    weightLb: 0,
    costGp: 0.02,
    description: 'Used with Ink to write or draw.',
    source: 'PHB 2024 Adventuring Gear table (Ink Pen, no weight, 2 CP)',
  },
  'jug': {
    id: 'jug',
    name: 'Jug',
    kind: 'gear',
    weightLb: 4,
    costGp: 0.02,
    description: 'Holds up to 1 gallon.',
    source: 'PHB 2024 Adventuring Gear table (Jug, 4 lb. (OCR 416.), 2 CP)',
  },
  'ladder': {
    id: 'ladder',
    name: 'Ladder',
    kind: 'gear',
    weightLb: 25,
    costGp: 0.1,
    description: '10 feet tall. You must climb to move up or down it.',
    source: 'PHB 2024 Adventuring Gear table (Ladder, 25 lb., 1 SP)',
  },
  'lock': {
    id: 'lock',
    name: 'Lock',
    kind: 'gear',
    weightLb: 1,
    costGp: 10,
    description: 'Comes with a key. Without it, Thieves\' Tools pick it with a DC 15 Dexterity (Sleight of Hand) check.',
    source: 'PHB 2024 Adventuring Gear table (Lock, 1 lb., 10 GP)',
  },
  'magnifying-glass': {
    id: 'magnifying-glass',
    name: 'Magnifying Glass',
    kind: 'gear',
    weightLb: 0,
    costGp: 100,
    description: 'Advantage on ability checks to appraise or inspect a highly detailed item.',
    source: 'PHB 2024 Adventuring Gear table (Magnifying Glass, no weight, 100 GP)',
  },
  'map': {
    id: 'map',
    name: 'Map',
    kind: 'gear',
    weightLb: 0,
    costGp: 1,
    description: '+5 bonus to Wisdom (Survival) checks to find your way in the place it shows.',
    source: 'PHB 2024 Adventuring Gear table (Map, no weight, 1 GP)',
  },
  'net': {
    id: 'net',
    name: 'Net',
    kind: 'gear',
    weightLb: 3,
    costGp: 1,
    description: 'Thrown in place of an attack at a creature within 15 feet: DC 8 + Dexterity modifier + Proficiency Bonus Dexterity save or Restrained (Huge or larger succeed automatically). Escape DC 10 Strength (Athletics). AC 10, 5 HP.',
    source: 'PHB 2024 Adventuring Gear table (Net, 3 lb., 1 GP)',
  },
  'paper': {
    id: 'paper',
    name: 'Paper',
    kind: 'gear',
    weightLb: 0,
    costGp: 0.2,
    description: 'One sheet holds about 250 handwritten words. Priced per sheet.',
    source: 'PHB 2024 Adventuring Gear table (Paper, no weight, 2 SP)',
  },
  'poison-basic': {
    id: 'poison-basic',
    name: 'Poison, Basic',
    kind: 'consumable',
    weightLb: 0,
    costGp: 100,
    description: 'Bonus Action to coat one weapon or up to three pieces of ammunition: extra 1d4 Poison damage on a Piercing or Slashing hit, for 1 minute or until the damage is dealt.',
    source: 'PHB 2024 Adventuring Gear table (Poison, Basic, no weight, 100 GP)',
  },
  'pole': {
    id: 'pole',
    name: 'Pole',
    kind: 'gear',
    weightLb: 7,
    costGp: 0.05,
    description: '10 feet long. Touch something up to 10 feet away, or vault for Advantage on a High or Long Jump Strength (Athletics) check.',
    source: 'PHB 2024 Adventuring Gear table (Pole, 7 lb. (OCR 716.), 5 CP)',
  },
  'ram-portable': {
    id: 'ram-portable',
    name: 'Ram, Portable',
    kind: 'gear',
    weightLb: 35,
    costGp: 4,
    description: '+4 bonus to the Strength check to break down a door; one helper gives Advantage.',
    source: 'PHB 2024 Adventuring Gear table (Ram, Portable, 35 lb. (OCR 3516.), 4 GP)',
  },
  'sack': {
    id: 'sack',
    name: 'Sack',
    kind: 'gear',
    weightLb: 0.5,
    costGp: 0.01,
    description: 'Holds up to 30 pounds within 1 cubic foot.',
    source: 'PHB 2024 Adventuring Gear table (Sack, 1/2 lb., 1 CP)',
  },
  'signal-whistle': {
    id: 'signal-whistle',
    name: 'Signal Whistle',
    kind: 'gear',
    weightLb: 0,
    costGp: 0.05,
    description: 'Blown as a Utilize action, it can be heard up to 600 feet away.',
    source: 'PHB 2024 Adventuring Gear table (Signal Whistle, no weight, 5 CP)',
  },
  'spell-scroll-cantrip': {
    id: 'spell-scroll-cantrip',
    name: 'Spell Scroll (Cantrip)',
    kind: 'consumable',
    weightLb: 0,
    costGp: 30,
    description: 'Magic item. Bears a cantrip chosen by its creator; cast it if it is on your class list. Save DC 13, attack bonus +5. The scroll disintegrates when cast.',
    source: 'PHB 2024 Adventuring Gear table (Spell Scroll (Cantrip), no weight, 30 GP)',
  },
  'spell-scroll-level-1': {
    id: 'spell-scroll-level-1',
    name: 'Spell Scroll (Level 1)',
    kind: 'consumable',
    weightLb: 0,
    costGp: 50,
    description: 'Magic item. Bears a level 1 spell chosen by its creator; cast it if it is on your class list. Save DC 13, attack bonus +5. The scroll disintegrates when cast.',
    source: 'PHB 2024 Adventuring Gear table (Spell Scroll (Level 1), no weight, 50 GP (OCR S0GP))',
  },
  'spikes-iron': {
    id: 'spikes-iron',
    name: 'Spikes, Iron',
    kind: 'gear',
    weightLb: 5,
    costGp: 1,
    description: 'Sold in bundles of ten. Hammer one into wood or earth to jam a door or anchor a Rope or Chain.',
    source: 'PHB 2024 Adventuring Gear table (Spikes, Iron, 5 lb., 1 GP)',
  },
  'spyglass': {
    id: 'spyglass',
    name: 'Spyglass',
    kind: 'gear',
    weightLb: 1,
    costGp: 1000,
    description: 'Objects viewed through it are magnified to twice their size.',
    source: 'PHB 2024 Adventuring Gear table (Spyglass, 1 lb., 1,000 GP)',
  },
  'string': {
    id: 'string',
    name: 'String',
    kind: 'gear',
    weightLb: 0,
    costGp: 0.1,
    description: '10 feet long. Tie a knot in it as a Utilize action.',
    source: 'PHB 2024 Adventuring Gear table (String, no weight, 1 SP)',
  },
  'vial': {
    id: 'vial',
    name: 'Vial',
    kind: 'gear',
    weightLb: 0,
    costGp: 1,
    description: 'Holds up to 4 ounces.',
    source: 'PHB 2024 Adventuring Gear table (Vial, no weight, 1 GP)',
  },
  'poisoners-kit': {
    id: 'poisoners-kit',
    name: 'Poisoner\'s Kit',
    kind: 'tool',
    weightLb: 2,
    costGp: 50,
    description: 'An Intelligence tool. Craft: Basic Poison. Utilize: detect a poisoned object (DC 10).',
    source: 'PHB 2024 Adventuring Gear table (Poisoner\'s Kit, 50 GP; weight 2 lb. read from an out-of-order OCR line, unverified)',
  },
  // Mounts, tack and vehicles (B1): PHB 2024 "Mounts and Vehicles", pp. 229-230.
  ...MOUNT_VEHICLE_ENTRIES,
};

/** All equipment as a flat array, in declaration order. */
export const EQUIPMENT_LIST: EquipmentData[] = Object.values(EQUIPMENT_CATALOG);

/** A catalog key for a known equipment item. */
export type EquipmentId = keyof typeof EQUIPMENT_CATALOG;

/** Look up an equipment item by id (undefined if unknown). */
export function getEquipment(id: string): EquipmentData | undefined {
  return Object.prototype.hasOwnProperty.call(EQUIPMENT_CATALOG, id)
    ? EQUIPMENT_CATALOG[id]
    : undefined;
}

/**
 * AMMUNITION UNIT CONTRACT (review finding #1 — pinned ONCE here for A2).
 * -----------------------------------------------------------------------
 * The persisted unit model is: `InventoryItem.quantity` on an ammunition stack
 * counts INDIVIDUAL PIECES (e.g. 20 Arrows → quantity 20), NOT bundles. The
 * catalog stores `weightLb` and `costGp` PER BUNDLE of `packageSize` pieces
 * (PHB 2024 "Ammunition" table, L9962-9966: Arrows 20 @ 1 lb / 1 GP, etc.).
 *
 * This single helper is the ONE sanctioned way to turn a piece count into the
 * effective weight and value of the stack, so A2's encumbrance/currency math
 * never multiplies a bundle weight by the piece count. The model is
 * PROPORTIONAL (per-piece = bundle ÷ packageSize), so a 20-arrow grant weighs
 * exactly 1 lb and is worth exactly 1 GP (not 20×). For a non-ammunition item
 * (no `packageSize`), weight/value are simply the per-item value × quantity,
 * and an `unpriced` item contributes 0 value (its price is unknown, not free —
 * callers that need to distinguish can read `data.unpriced`).
 */
export interface EffectiveStack {
  /** Total weight in pounds for the given piece count. */
  weightLb: number;
  /** Total value in gold pieces; 0 for an unpriced item (price unknown). */
  valueGp: number;
}

export function effectiveStack(data: EquipmentData, quantity: number): EffectiveStack {
  const qty = quantity > 0 ? quantity : 0;
  if (data.packageSize && data.packageSize > 0) {
    // Ammunition: proportional per-piece weight/value = bundle ÷ packageSize.
    const perPieceWeight = data.weightLb / data.packageSize;
    const perPieceValue = (data.costGp ?? 0) / data.packageSize;
    return {
      weightLb: perPieceWeight * qty,
      valueGp: perPieceValue * qty,
    };
  }
  // Non-ammunition: per-item weight/value × quantity (unpriced → 0 value).
  return {
    weightLb: data.weightLb * qty,
    valueGp: (data.costGp ?? 0) * qty,
  };
}
