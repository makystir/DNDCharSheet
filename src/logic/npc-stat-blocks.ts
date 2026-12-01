import type { ClassId } from '../data/classes';
import { SHOP_TYPES } from '../data/dm-flavor-tables';
import { DMG_SHOP_KIND } from '../data/shop-menu-kinds';
import { NPC_TEMPLATE_LIST, type NpcTemplate } from '../data/npc-templates';
import type { DmNote } from '../types/dm';
import type { LibraryMonster } from './dm-library';
import type { TooltipContent } from './tooltip-content';

/**
 * Picks an existing Monster Manual 2024 NPC stat block for a generated NPC.
 *
 * DMG 2024 "Nonplayer Characters" (Docs/DungeonMastersGuide.md L3349, L3367): "The Monster Manual
 * contains stat blocks you can use to represent NPCs" and "Choose a stat block from the Monster
 * Manual to represent the NPC's game statistics." L3547: a different block (Mage Apprentice, later
 * Mage) may stand for the same NPC over time. So this only SELECTS a printed block; it never makes
 * up or scales a number. The books give no occupation-to-block table: the keyword and trade tables
 * below are this app's suggestion, shown as such in the UI, and the DM can pick another block.
 *
 * Block ids are the ids of NPC_TEMPLATE_LIST (Monster Manual 2024 Appendix B, printed page on each
 * template); the Library key is `npc:<id>`. A unit test checks every id used here exists.
 */
export type StatBlockBasis = 'trade' | 'role' | 'civilian' | 'class' | 'default';

export interface StatBlockSuggestion {
  templateId: string;
  /** Library key, `npc:<templateId>`. */
  key: string;
  basis: StatBlockBasis;
  /** The word or label that matched (absent for the default). */
  matched?: string;
}

/** Lowercase, drop apostrophes, turn "-" and "/" into spaces, collapse spaces. */
export function normalizeRole(text: string): string {
  return text
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[-/]/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const suggestion = (templateId: string, basis: StatBlockBasis, matched?: string): StatBlockSuggestion => ({
  templateId,
  key: `npc:${templateId}`,
  basis,
  ...(matched ? { matched } : {}),
});

/** Monster Manual 2024 p.77 Commoner: the printed block for an ordinary person. */
export const DEFAULT_TEMPLATE_ID = 'commoner';

/**
 * Trade labels (the 19 SHOP_TYPES labels and the 20 DMG 2024 p.94 Random Shops types) to a block.
 * Every trade is a Commoner (an ordinary working person) except the two whose name is itself a
 * Monster Manual NPC role: a temple servant (Priest Acolyte) and a spellcaster (Mage Apprentice).
 */
const TRADE_EXCEPTIONS: Record<string, string> = {
  temple: 'priest-acolyte',
  arcane: 'mage-apprentice',
};

function buildTradeMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of SHOP_TYPES) map.set(normalizeRole(t.label), TRADE_EXCEPTIONS[t.id] ?? DEFAULT_TEMPLATE_ID);
  for (const type of Object.keys(DMG_SHOP_KIND)) map.set(normalizeRole(type), DEFAULT_TEMPLATE_ID);
  return map;
}
export const TRADE_STAT_BLOCKS: ReadonlyMap<string, string> = buildTradeMap();

/** Role keywords, checked in this order (specific phrases before the single words they contain). */
export const ROLE_KEYWORDS: ReadonlyArray<{ templateId: string; words: readonly string[] }> = [
  { templateId: 'guard-captain', words: ['guard captain', 'captain of the guard', 'watch captain'] },
  { templateId: 'pirate-captain', words: ['pirate captain'] },
  { templateId: 'bandit-captain', words: ['bandit captain', 'brigand captain'] },
  { templateId: 'mage-apprentice', words: ['mage apprentice', 'apprentice mage', 'wizard apprentice', 'apprentice wizard', 'wizards apprentice'] },
  { templateId: 'tough-boss', words: ['crime boss', 'gang boss', 'gang leader'] },
  { templateId: 'pirate', words: ['pirate', 'buccaneer', 'privateer'] },
  { templateId: 'bandit', words: ['bandit', 'brigand', 'highwayman', 'outlaw', 'robber', 'footpad'] },
  { templateId: 'assassin', words: ['assassin', 'hired killer'] },
  { templateId: 'spy', words: ['spy', 'informant', 'infiltrator'] },
  { templateId: 'guard', words: ['guard', 'guardsman', 'watchman', 'watchwoman', 'sentry', 'gatekeeper', 'jailer', 'gaoler', 'constable'] },
  { templateId: 'knight', words: ['knight', 'cavalier'] },
  {
    templateId: 'noble',
    words: ['noble', 'nobleman', 'noblewoman', 'lord', 'lady', 'baron', 'baroness', 'count', 'countess', 'duke', 'duchess', 'earl', 'aristocrat', 'courtier'],
  },
  { templateId: 'priest-acolyte', words: ['acolyte', 'initiate'] },
  { templateId: 'priest', words: ['priest', 'priestess', 'cleric', 'chaplain'] },
  { templateId: 'mage', words: ['mage', 'wizard', 'magician'] },
  { templateId: 'scout', words: ['scout', 'ranger', 'tracker', 'hunter', 'trapper', 'lookout'] },
  { templateId: 'druid', words: ['druid'] },
  {
    templateId: 'performer',
    words: ['performer', 'bard', 'musician', 'minstrel', 'entertainer', 'actor', 'actress', 'singer', 'dancer', 'juggler', 'acrobat', 'jester', 'storyteller'],
  },
  { templateId: 'gladiator', words: ['gladiator', 'pit fighter', 'arena fighter'] },
  { templateId: 'berserker', words: ['berserker', 'barbarian'] },
  { templateId: 'warrior-commander', words: ['commander', 'army general', 'general of the', 'warlord'] },
  { templateId: 'warrior-veteran', words: ['veteran', 'mercenary', 'sellsword', 'sergeant', 'man at arms'] },
  { templateId: 'warrior-infantry', words: ['soldier', 'foot soldier', 'infantry', 'infantryman', 'footman', 'militia', 'militiaman', 'conscript'] },
  { templateId: 'cultist', words: ['cultist', 'cult member'] },
  { templateId: 'tough', words: ['thug', 'bruiser', 'enforcer', 'bouncer', 'ruffian', 'brawler', 'goon', 'hired muscle'] },
];

/** Everyday occupations: an ordinary person, so Commoner (Monster Manual 2024 p.77). */
export const CIVILIAN_WORDS: readonly string[] = [
  'innkeeper', 'tavern keeper', 'barkeep', 'bartender', 'publican', 'shopkeeper', 'shop owner', 'merchant', 'trader', 'peddler', 'farmer',
  'laborer', 'servant', 'clerk', 'scribe', 'scholar', 'sage', 'librarian', 'cook', 'baker', 'brewer', 'butcher', 'blacksmith', 'smith',
  'carpenter', 'mason', 'potter', 'tailor', 'weaver', 'jeweler', 'miller', 'fisher', 'fisherman', 'sailor', 'cobbler', 'stablehand',
  'herbalist', 'apothecary', 'gambler', 'bookkeeper', 'keeper',
];

/**
 * Class flavor to the lowest-tier fitting block (flavor is how the NPC carries themselves, not a
 * level). Monk, sorcerer and warlock have no fitting Monster Manual NPC block (the Mage is a
 * wizard) and fall to the default.
 */
export const CLASS_STAT_BLOCKS: Readonly<Record<ClassId, string | null>> = {
  barbarian: 'berserker',
  bard: 'performer',
  cleric: 'priest-acolyte',
  druid: 'druid',
  fighter: 'warrior-infantry',
  monk: null,
  paladin: 'knight',
  ranger: 'scout',
  rogue: 'spy',
  sorcerer: null,
  warlock: null,
  wizard: 'mage-apprentice',
};

function hasWord(role: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^| )${escaped}s?( |$)`).test(role);
}

/** Words that also appear inside everyday jobs ('count keeper', 'lady luck gambler'); an everyday job word beats them. */
const WEAK_WORDS: readonly string[] = ['count', 'lord', 'lady', 'lookout'];

function matchRole(role: string): { templateId: string; word: string } | null {
  const civilian = CIVILIAN_WORDS.some((w) => hasWord(role, w));
  for (const rule of ROLE_KEYWORDS) {
    const word = rule.words.find((w) => hasWord(role, w) && !(civilian && WEAK_WORDS.includes(w)));
    if (word) return { templateId: rule.templateId, word };
  }
  return null;
}

function fromRole(role: string): StatBlockSuggestion | null {
  const normalized = normalizeRole(role);
  if (normalized === '') return null;
  const trade = TRADE_STAT_BLOCKS.get(normalized);
  if (trade) return suggestion(trade, 'trade', normalized);
  const hit = matchRole(normalized);
  if (hit) return suggestion(hit.templateId, 'role', hit.word);
  const civilian = CIVILIAN_WORDS.find((w) => hasWord(normalized, w));
  if (civilian) return suggestion(DEFAULT_TEMPLATE_ID, 'civilian', civilian);
  return null;
}

/**
 * The suggested block for a generated NPC. Deterministic (no random draw): trade label, then role
 * keywords, then everyday occupation, then class flavor, then the Commoner default. A recognised
 * occupation beats class flavor.
 */
export function suggestStatBlock(input: { role?: string; classId?: ClassId }): StatBlockSuggestion {
  const byRole = fromRole(input.role ?? '');
  if (byRole) return byRole;
  const byClass = input.classId ? CLASS_STAT_BLOCKS[input.classId] : null;
  if (input.classId && byClass) return suggestion(byClass, 'class', input.classId);
  return suggestion(DEFAULT_TEMPLATE_ID, 'default');
}

/**
 * The suggestion for an NPC note saved before stat blocks were generated. The role is read from
 * the first line of the body ("Dwarf (Hill), female, age 140. Guard."); the class is not stored.
 */
export function suggestStatBlockForNote(note: Pick<DmNote, 'body'>): StatBlockSuggestion {
  const firstLine = note.body.split('\n')[0] ?? '';
  const role = /\bage \d+\.\s*(.*)$/.exec(firstLine)?.[1] ?? '';
  return suggestStatBlock({ role });
}

/** The note body without the generated Stat block: ... line, which the saved key supersedes once the DM changes it. */
export function withoutStatBlockLine(body: string): string {
  return body
    .split('\n')
    .filter((l) => !l.startsWith('Stat block: '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

export function templateById(id: string): NpcTemplate | undefined {
  return NPC_TEMPLATE_LIST.find((t) => t.id === id);
}

/** The template id a note's saved key points at, or '' when it has none or the Library no longer has it. */
export function savedTemplateId(note: Pick<DmNote, 'statBlockKey'>): string {
  const key = note.statBlockKey ?? '';
  const id = key.startsWith('npc:') ? key.slice(4) : '';
  return templateById(id) ? id : '';
}
/** Why this block was suggested, for the basis line under the stat block row. */
export function describeSuggestion(s: StatBlockSuggestion): string {
  switch (s.basis) {
    case 'trade':
      return `Suggested from the trade (${s.matched}).`;
    case 'role':
    case 'civilian':
      return `Suggested from the role (matched "${s.matched}").`;
    case 'class':
      return `Suggested from the class flavor (${s.matched}).`;
    default:
      return 'No stat block fits this role, so Commoner is suggested. Pick another below.';
  }
}

/** Content tooltip for the stat block name: what it is, where it is printed, and that the pick is a suggestion. */
export function statBlockTooltip(m: LibraryMonster): TooltipContent {
  return {
    title: m.name,
    sections: [
      { label: 'Source', text: m.source },
      { label: 'Type', text: [m.size, m.creatureType].filter(Boolean).join(' ') + (m.cr ? `, CR ${m.cr}` : '') },
      { label: 'Why this block', text: 'The Dungeon Master\'s Guide says to take an NPC\'s stats from a Monster Manual stat block. This app suggests one from the NPC\'s role; you can pick another.' },
    ],
  };
}
