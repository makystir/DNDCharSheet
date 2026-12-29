/**
 * Tool checks for the Roll a check list (improvement program A6).
 *
 * PHB 2024 chapter 6 "Tools" (Docs/PlayersHandbook.md, "TOOLS" and "TOOL PROFICIENCY"): each tool entry gives an
 * Ability, and "if you have proficiency with a tool, add your Proficiency Bonus to any ability check you make that
 * uses the tool. If you have proficiency in a skill that's used with that check, you have Advantage on the check
 * too." The Utilize entry lists what the tool does and its DC. The table below transcribes Ability and Utilize from
 * the tool entries (PHB 2024 pp. 220-222, "Artisan's Tools" and "Other Tools"); every value was readable in the text
 * layer. Craft lists are not needed for a check and are not copied.
 *
 * Not modelled: Expertise on a tool (Rogue and Bard Expertise can name Thieves' Tools; the app stores Expertise for
 * skills only), and the Advantage a matching skill proficiency gives (the player picks Adv in the roll chips).
 */
import type { Ability, Character } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import type { Breakdown } from './breakdown';
import { abilityModifier, proficiencyBonus } from './abilities';
import { exhaustionLevelOf, withExhaustion } from './conditions';
import { effectiveAbilityScores } from './feats';
import { toolProficiencyList } from './tool-proficiencies';

export interface ToolCheckEntry {
  /** Tool name as printed in the PHB. */
  name: string;
  ability: Ability;
  /** The Utilize actions the PHB lists, each with its DC. */
  utilize: { action: string; dc: number }[];
  /** Other names the proficiency lists use for this tool (variants of Gaming Set and Musical Instrument). */
  aliases?: string[];
}

const u = (action: string, dc: number) => ({ action, dc });

/** PHB 2024 tool entries: Ability and Utilize (with DC). */
export const TOOL_CHECKS: readonly ToolCheckEntry[] = [
  { name: "Alchemist's Supplies", ability: 'int', utilize: [u('Identify a substance', 15), u('Start a fire', 15)] },
  { name: "Brewer's Supplies", ability: 'int', utilize: [u('Detect poisoned drink', 15), u('Identify alcohol', 10)] },
  { name: "Calligrapher's Supplies", ability: 'dex', utilize: [u('Write text with impressive flourishes that guard against forgery', 15)] },
  { name: "Carpenter's Tools", ability: 'str', utilize: [u('Seal or pry open a door or container', 20)] },
  { name: "Cartographer's Tools", ability: 'wis', utilize: [u('Draft a map of a small area', 15)] },
  { name: "Cobbler's Tools", ability: 'dex', utilize: [u("Modify footwear to give Advantage on the wearer's next Dexterity (Acrobatics) check", 10)] },
  { name: "Cook's Utensils", ability: 'wis', utilize: [u("Improve food's flavor", 10), u('Detect spoiled or poisoned food', 15)] },
  { name: "Glassblower's Tools", ability: 'int', utilize: [u('Discern what a glass object held in the past 24 hours', 15)] },
  { name: "Jeweler's Tools", ability: 'int', utilize: [u("Discern a gem's value", 15)] },
  { name: "Leatherworker's Tools", ability: 'dex', utilize: [u('Add a design to a leather item', 10)] },
  { name: "Mason's Tools", ability: 'str', utilize: [u('Chisel a symbol or hole in stone', 10)] },
  { name: "Painter's Supplies", ability: 'wis', utilize: [u("Paint a recognizable image of something you've seen", 10)] },
  { name: "Potter's Tools", ability: 'int', utilize: [u('Discern what a ceramic object held in the past 24 hours', 15)] },
  { name: "Smith's Tools", ability: 'str', utilize: [u('Pry open a door or container', 20)] },
  { name: "Tinker's Tools", ability: 'dex', utilize: [u('Assemble a Tiny item composed of scrap, which falls apart in 1 minute', 20)] },
  { name: "Weaver's Tools", ability: 'dex', utilize: [u('Mend a tear in clothing', 10), u('Sew a Tiny design', 10)] },
  { name: "Woodcarver's Tools", ability: 'dex', utilize: [u('Carve a pattern in wood', 10)] },
  { name: 'Disguise Kit', ability: 'cha', utilize: [u('Apply makeup', 10)] },
  { name: 'Forgery Kit', ability: 'dex', utilize: [u("Mimic 10 or fewer words of someone else's handwriting", 15), u('Duplicate a wax seal', 20)] },
  {
    name: 'Gaming Set',
    ability: 'wis',
    utilize: [u('Discern whether someone is cheating', 10), u('Win the game', 20)],
    aliases: ['Dice', 'Dragonchess', 'Playing Cards', 'Three-Dragon Ante'],
  },
  { name: 'Herbalism Kit', ability: 'int', utilize: [u('Identify a plant', 10)] },
  {
    name: 'Musical Instrument',
    ability: 'cha',
    utilize: [u('Play a known tune', 10), u('Improvise a song', 15)],
    aliases: ['Bagpipes', 'Drum', 'Dulcimer', 'Flute', 'Horn', 'Lute', 'Lyre', 'Pan Flute', 'Shawm', 'Viol'],
  },
  { name: "Navigator's Tools", ability: 'wis', utilize: [u('Plot a course', 10), u('Determine position by stargazing', 15)] },
  { name: "Poisoner's Kit", ability: 'int', utilize: [u('Detect a poisoned object', 10)] },
  { name: "Thieves' Tools", ability: 'dex', utilize: [u('Pick a lock', 15), u('Disarm a trap', 15)] },
];

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[\u2019']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A proficiency name that is a choice still to make ("Artisan's Tools (your choice)"), not a tool. */
const UNCHOSEN = /\b(your choice|any|choose|one of|two of|three of|one type|or)\b/i;

/**
 * The table entry for a proficiency name as the proficiency list prints it ("Thieves' Tools", "Musical Instrument
 * (Lute)", "Lute", "Gaming Set (Dice)"), or undefined for a name that is not a single known tool or is an unmade pick.
 */
export function toolCheckFor(proficiencyName: string): ToolCheckEntry | undefined {
  if (UNCHOSEN.test(proficiencyName)) return undefined;
  const n = norm(proficiencyName);
  const matches = TOOL_CHECKS.filter((t) => {
    const names = [t.name, ...(t.aliases ?? [])].map(norm);
    return names.some((x) => n === x || n.includes(x));
  });
  // The longest matching name wins ("pan flute" over "flute").
  return matches.sort((a, b) => b.name.length - a.name.length)[0];
}

export interface ToolCheckRow {
  key: string;
  /** The proficiency as listed on the sheet. */
  name: string;
  tool: ToolCheckEntry;
  title: string;
  /** Bonus shown (ability modifier + Proficiency Bonus + Exhaustion). */
  shown: Breakdown;
  /** Components handed to the d20 roller, which adds the Exhaustion penalty itself. */
  modifiers: Breakdown['components'];
  /** One line per Utilize action, for the row hint. */
  utilizeText: string;
}

/** The character's proficient tools as rollable checks: ability modifier + Proficiency Bonus (PHB "Tool Proficiency"). */
export function toolCheckRows(character: Character): ToolCheckRow[] {
  const scores = effectiveAbilityScores(character);
  const pb = proficiencyBonus(character.level);
  const rows: ToolCheckRow[] = [];
  for (const name of toolProficiencyList(character)) {
    const tool = toolCheckFor(name);
    if (!tool) continue;
    const mod = abilityModifier(scores[tool.ability]);
    const components = [
      { label: `${ABILITY_NAMES[tool.ability]} mod`, value: mod },
      { label: 'Proficiency', value: pb },
    ];
    const base: Breakdown = { total: mod + pb, components };
    rows.push({
      key: `tool-${norm(name).replace(/[^a-z0-9]+/g, '-')}`,
      name,
      tool,
      title: `${name} check`,
      shown: withExhaustion(base, exhaustionLevelOf(character)),
      modifiers: components,
      utilizeText: tool.utilize.map((x) => `${x.action} (DC ${x.dc})`).join('; '),
    });
  }
  return rows;
}
