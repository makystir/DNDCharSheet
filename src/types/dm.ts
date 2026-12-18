/**
 * Dungeon Master mode data (design: .agents/tasks/dm-mode/design.md).
 *
 * DM data lives in its own store, separate from the player's characters. A
 * campaign holds a party; each party member is either an imported snapshot of a
 * player's character (from a share link) or a manual stat line the DM typed in.
 */
import type { Character } from './character';
import type { ConditionId } from '../data/conditions';
import type { HpState } from '../logic/hit-points-state';

/** Where an entry came from when it was imported from a campaign pack (DM-IMPORT-FORMAT.md). Used to spot duplicates on a later import. */
export interface DmImportMark {
  /** Identifies the pack series: the pack's campaign name (or its title), lower-cased and reduced to letters and digits. A pack has no id of its own. */
  packId: string;
  /** The entity's id inside the pack. */
  entityId: string;
  packTitle?: string;
  importedAt: number;
}

/** Stats a DM types in for a party member who has no shared character. */
export interface DmManualStats {
  /** Free text such as "Rogue 4"; shown as the member's identity line. */
  classLabel: string;
  level: number;
  ac: number;
  hpMax: number;
  hpCurrent: number;
  passivePerception: number;
  passiveInsight: number;
  passiveInvestigation: number;
  /** Null when the member does not cast spells. */
  spellSaveDc: number | null;
  speed: number;
  /** 0 when the member has no Darkvision. */
  darkvisionFt: number;
  languages: string[];
  conditions: string[];
}

export interface DmPartyMember {
  id: string;
  name: string;
  source: 'imported' | 'manual';
  /** Snapshot of the player's character (imported members only). */
  character?: Character;
  /** DM-entered stats (manual members only). */
  manual?: DmManualStats;
  addedAt: number;
  /** When the snapshot was last imported (imported) or edited (manual). */
  updatedAt: number;
}

export interface DmCampaign {
  id: string;
  name: string;
  notes: string;
  party: DmPartyMember[];
  /** Saved encounters, newest last. */
  encounters: DmEncounter[];
  /** The encounter open on the Encounter page, if any. */
  activeEncounterId: string | null;
  /** Journal entries: sessions, NPCs, places, quests and plain notes. */
  journal: DmNote[];
  /** XP and level awards the DM has made, newest last (Stage 8). Absent in older data. */
  awards?: DmAward[];
  /** Optional rules, campaign clock and other per-campaign extras. Absent in older saves (every rule off, no clock). */
  ext?: DmCampaignExt;
  createdAt: number;
  updatedAt: number;
}

export type DmAwardSource = 'fight' | 'major' | 'minor' | 'noncombat' | 'manual' | 'level';

/** One award the DM turned into a code: an XP amount per character, or a target level. */
export interface DmAward {
  /** 12-character ID carried in the code. */
  id: string;
  kind: 'xp' | 'level';
  /** XP per character, or the target level 1-20. */
  amount: number;
  /** 0-40 characters. */
  label: string;
  source: DmAwardSource;
  createdAt: number;
}

export interface DmData {
  /** Storage format version. */
  v: 1;
  campaigns: DmCampaign[];
  /** The DM's own monsters, shared by every campaign. */
  customMonsters: DmCustomMonster[];
  /** Magic items the DM wrote, shared by every campaign. Absent in older saves. */
  customItems?: DmCustomItem[];
  activeCampaignId: string | null;
}

/**
 * A magic item the DM designed (DMG 2024 ch.3 "Creating a Magic Item"). Every field is the DM's own text or number;
 * the app adds no mechanics to it.
 */
export interface DmCustomItem {
  id: string;
  name: string;
  /** Item category, e.g. "Wondrous Item", "Weapon", "Armor" (DMG 2024 ch.7 categories). */
  category: string;
  /** Optional detail after the category, e.g. "Longsword". */
  typeDetail: string;
  rarity: DmItemRarity;
  requiresAttunement: boolean;
  /** Text after "Requires attunement by", e.g. "a Wizard". Empty = none. */
  attunementBy: string;
  description: string;
  /** Number of charges, when the item has any. */
  charges?: number;
  /** How the charges come back, as the DM writes it (e.g. "1d4 at dawn"). */
  recharge?: string;
  weightLb?: number;
  valueGp?: number;
  createdAt: number;
  updatedAt: number;
}

// ---------------------------------------------------------------- encounters

/** A timed or open-ended condition on a combatant (Exhaustion is not tracked here). */
export interface DmCombatCondition {
  id: Exclude<ConditionId, 'exhaustion'>;
  /** Rounds remaining; absent = lasts until the DM removes it. */
  rounds?: number;
}

/**
 * Who is fighting. A monster dies the instant it drops to 0 Hit Points unless
 * the DM treats it like a character (PHB 2024 "Instant Death", L1141).
 */
export type DmCombatantKind = 'pc' | 'monster';

export interface DmCombatant {
  id: string;
  name: string;
  kind: DmCombatantKind;
  /** Where the numbers came from, e.g. "Guard (MM 2024 p.250)" or "Party member". */
  sourceLabel: string;
  /** The party member this combatant mirrors (pc only). */
  memberId?: string;
  /** Combatants sharing a group roll the same Initiative. */
  groupId?: string;
  ac: number;
  hp: HpState;
  /** Initiative count; null until rolled or typed in. */
  initiative: number | null;
  initiativeMod: number;
  /** Surprised: Disadvantage on the Initiative roll (PHB 2024 "Initiative", L874). */
  surprised: boolean;
  /** Free text, for example "Fire; Poison". Parsed into damage types for the Damage panel. */
  resistances: string;
  vulnerabilities: string;
  immunities: string;
  conditions: DmCombatCondition[];
  concentration: { active: boolean; label: string };
  /** Concentration save DCs waiting to be resolved, oldest first. */
  concentrationDcs: number[];
  /** Constitution saving throw modifier, when known (enables the Roll button). */
  conSaveMod?: number;
  /** Challenge Rating as printed, when known (monsters). */
  cr?: string;
  /** XP this creature is worth (monsters); the DM can change it. */
  xp?: number;
  /** After combat: whether its XP counts as overcome. Unset means it counts when it is dead. */
  xpCounts?: boolean;
  /** Legendary action uses: max per round, used so far (they refill at the start of its turn). */
  legendary?: { max: number; used: number };
  /**
   * Printed in-lair legendary count, when the stat block gives a different one ("3 (4 in Lair)",
   * MM 2024 stat block field `legendaryActionUses`). `active` is the DM's "In Lair" toggle; while
   * on, `legendary.max` is `inLair`, otherwise `normal`. Absent in older saves.
   */
  legendaryLair?: { normal: number; inLair: number; active: boolean };
  /**
   * `LibraryMonster.key` of the creature this combatant was built from:
   * `npc:<id>`, `creature:<id>`, `monster-manual:<name>` or `custom:<id>`.
   * Absent for party members, Custom-tab combatants and saves from before stat blocks were shown in combat.
   */
  libraryKey?: string;
  /** Journal note (a generated NPC) this combatant was made from. A link for navigation only; absent in older saves. */
  npcNoteId?: string;
  /** In its lair, for a creature without an in-lair legendary count (the legendary toggle is `legendaryLair.active`). Absent = not in lair. */
  inLair?: boolean;
  /** Limited-use abilities (Legendary Resistance, X/Day, Recharge) copied from the stat block when the combatant was added. Absent in older saves. */
  abilities?: DmCombatAbility[];
  /** Timed or open-ended effects the DM tracks as reminders (not rules). Absent in older saves. */
  effects?: DmCombatEffect[];
  /** Reaction used since the start of this combatant's last turn (PHB 2024 "Reactions"). Absent = not used. */
  reactionUsed?: boolean;
  /** Ongoing damage or effect text shown as a reminder when this combatant's turn starts. Never applied. */
  ongoing?: string;
  /** Id of the combatant this one acts right after in the order (a summon's controller). Bookkeeping only. */
  actsAfterId?: string;
  /** Lair action positions (index in the stat block's lair action list) ticked as used this round. Cleared at each new round. */
  lairUsed?: number[];
  /** Left off the players' table display (DMG 2024 "Open List": monsters can be added when they first act). Absent = shown. */
  hiddenFromDisplay?: boolean;
  /** Monster only: make Death Saving Throws at 0 HP instead of dying outright. */
  diesLikeCharacter: boolean;
  notes: string;
}

/** One limited-use part of a stat block (MM 2024 "Limited Usage"). */
export interface DmCombatAbility {
  id: string;
  name: string;
  /** `uses`: X/Day style count. `recharge`: Recharge X-Y. */
  kind: 'uses' | 'recharge';
  /** Uses only: how many times between Long Rests. */
  max: number;
  /** Uses only: how many have been spent. */
  used: number;
  /** Uses only: the count while in the lair, when the stat block prints one ("3/Day, or 4/Day in Lair"). */
  maxLair?: number;
  /** Recharge only: the printed range, e.g. "5-6". */
  rechargeText?: string;
  /** Recharge only: the lowest d6 result that recharges it (the X in Recharge X-Y). */
  rechargeMin?: number;
  /** Recharge only: whether it is ready to use. Absent = ready. */
  available?: boolean;
}

/** A reminder effect with an optional round countdown (not a game rule: the books set no generic duration). */
export interface DmCombatEffect {
  id: string;
  label: string;
  /** Rounds remaining; absent = lasts until the DM removes it. */
  rounds?: number;
}

export interface DmChaseParticipant {
  id: string;
  name: string;
  role: 'quarry' | 'pursuer';
  /** Constitution modifier, which sets the Dash limit. Null until the DM types it in (never assumed). */
  conMod: number | null;
  /** Dash actions taken so far in this chase. */
  dashes: number;
  /** Passive Perception, when known (the escape check is compared with the highest one among the pursuers). */
  passivePerception?: number;
  /** Pursuers only: feet between this pursuer and the quarry. */
  distance?: number;
}

/** A chase run next to an encounter (DMG 2024 "Chases"). */
export interface DmChase {
  kind: 'urban' | 'wilderness';
  /** Starts at 1. */
  round: number;
  participants: DmChaseParticipant[];
  /** The last complication roll: the 1d12 result and the printed text. */
  lastComplication?: { roll: number; text: string };
}

/** Who an entry is for: only the DM (the default when absent) or also the players. Format version 1.1. */
export type DmVisibility = 'dm' | 'players';

export type DmEncounterStatus = 'setup' | 'running' | 'ended';

export interface DmEncounter {
  id: string;
  name: string;
  status: DmEncounterStatus;
  /** Current round; 0 while in setup. */
  round: number;
  /** Whose turn it is (running only). */
  activeId: string | null;
  /** Turn order, first to act first. */
  combatants: DmCombatant[];
  /** Newest last, capped. */
  log: string[];
  /**
   * Copies of the custom monsters this fight uses, keyed by custom monster id, taken when each was first
   * added so later edits or deletes do not change a fight in progress. Absent in older saves.
   */
  customMonsterSnapshots?: Record<string, DmCustomMonster>;
  /** After-combat checklist: each step is marked done once it has been carried out. Absent in older saves (all not done). */
  awardMade?: boolean;
  treasureRolled?: boolean;
  summaryAdded?: boolean;
  partyUpdated?: boolean;
  /** The journal entry the combat summary went into, to open it and to label the done state. */
  summaryNoteId?: string;
  summaryNoteTitle?: string;
  /** Characters sharing the XP, as chosen on the Encounter page and carried to Party XP. */
  xpSharers?: number;
  /** Chase run next to the fight. Absent in older saves. */
  chase?: DmChase;
  /** Imported encounters: the journal place note (id) where it happens. Absent in older saves. */
  placeId?: string;
  /** Imported encounters: DM notes about the fight. Absent in older saves. */
  notes?: string;
  /** Further places where it can happen, after `placeId` (journal place note ids). Absent in older saves. */
  placeIds?: string[];
  /** When it happens, free text such as `night 2`. Absent in older saves. */
  timing?: string;
  /** Story threads this encounter touches. Absent in older saves. */
  threadLinks?: DmThreadLink[];
  /** Who the encounter is for. Absent means DM only (the default, and every older save). */
  visibility?: DmVisibility;
  /** Set when the encounter came from a campaign pack. */
  imported?: DmImportMark;
  createdAt: number;
  updatedAt: number;
}

// ----------------------------------------------------------- custom monsters

export interface DmMonsterEntry {
  name: string;
  description: string;
}

/** A monster the DM wrote or copied from the library, kept across campaigns. */
export interface DmCustomMonster {
  id: string;
  name: string;
  size: string;
  creatureType: string;
  alignment: string;
  /** Challenge Rating as printed, e.g. "1/4", "5". */
  cr: string;
  ac: number;
  hpMax: number;
  /** Hit Point dice for display, e.g. "4d8 + 8". Optional. */
  hpDice: string;
  speed: string;
  abilities: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  saveProficiencies: ('str' | 'dex' | 'con' | 'int' | 'wis' | 'cha')[];
  proficiencyBonus: number;
  initiativeMod: number;
  skills: string;
  senses: string;
  languages: string;
  resistances: string;
  vulnerabilities: string;
  immunities: string;
  conditionImmunities: string;
  traits: DmMonsterEntry[];
  actions: DmMonsterEntry[];
  bonusActions: DmMonsterEntry[];
  reactions: DmMonsterEntry[];
  legendaryActions: DmMonsterEntry[];
  /** Legendary action uses per round (0 = none). */
  legendaryUses: number;
  /** Where the numbers came from, e.g. "Copy of Guard (Monster Manual 2024, p.250)". */
  basedOn: string;
  /** Set when the monster came from a campaign pack. */
  imported?: DmImportMark;
  createdAt: number;
  updatedAt: number;
}

// ------------------------------------------------------------------ journal

export type DmNoteKind = 'session' | 'npc' | 'location' | 'quest' | 'note' | 'faction';

export type DmQuestStatus = 'open' | 'done' | 'dropped';

/** Kinds of place a campaign pack can describe (same list as PLACE_KINDS in src/logic/dm-pack.ts). */
export type DmPlaceKind =
  | 'continent'
  | 'realm'
  /** Saved by format version 1 and older campaigns. Shown as Realm; a pack export writes 'realm'. */
  | 'kingdom'
  | 'region'
  | 'city'
  | 'town'
  | 'village'
  | 'hamlet'
  | 'pointOfInterest'
  | 'dungeon'
  | 'building'
  | 'inn'
  | 'shop'
  | 'temple'
  | 'observatory'
  | 'burialGround'
  | 'camp'
  | 'area'
  | 'bodyOfWater'
  | 'other';

/** How an NPC belongs to a place (same list as MEMBERSHIP_ROLES in src/logic/dm-pack.ts). */
export type DmMembershipRole = 'owner' | 'staff' | 'lodger' | 'regular' | 'tender' | 'family' | 'buriedHere' | 'member' | 'other';

/** NPC notes only: one place the NPC belongs to. `placeId` is a journal note id, so a rename never breaks it. */
export interface DmMembership {
  placeId: string;
  role: DmMembershipRole;
  /** Free text that says more than the role, e.g. "Head cook". */
  roleLabel?: string;
  /** Free text, e.g. "from day 3" or "during the fall". */
  when?: string;
}

/** Place notes only: notes for a keyed part of a place (a room, yard or vault). */
export interface DmRoomTemplate {
  readAloud?: string;
  dmReality?: string;
  interactables?: string;
  threats?: string;
}

/** What a menu line is. Same list as MENU_ITEM_KINDS in src/logic/dm-menu.ts. */
export type DmMenuItemKind = 'good' | 'service' | 'room' | 'meal' | 'other';

/** Points at an item of the third-party shop catalog (src/data/shop-catalog.ts). `id` is exact; otherwise `name` (and `shop`) is matched. */
export interface DmCatalogRef {
  id?: string;
  /** Catalog shop id (for example "meals-and-inn-prices") or its printed name. */
  shop?: string;
  name?: string;
}

/** One line of a place's menu: a good, service, room or meal. */
export interface DmMenuItem {
  name: string;
  kind: DmMenuItemKind;
  /**
   * The price as printed, e.g. "5 gp" or "3 sp 2 cp". The DM's own homebrew price: it is never checked against a
   * rulebook. Without it, a catalog reference supplies the price.
   */
  priceText?: string;
  catalogRef?: DmCatalogRef;
  description?: string;
  limitedStock?: boolean;
}

export interface DmMenuSection {
  name?: string;
  items: DmMenuItem[];
}

/** A price menu on a place (inn, shop, any place). Version 1.1 format; absent in older saves. */
export interface DmMenu {
  title?: string;
  /** Which of the catalog's three printed prices a catalog reference shows. Normal when absent. */
  tier?: 'cheap' | 'normal' | 'expensive';
  sections: DmMenuSection[];
}
/**
 * One journal entry. The body is plain text; `[[Title]]` in it links to another
 * entry of the same campaign by title.
 */
export interface DmNote {
  id: string;
  kind: DmNoteKind;
  title: string;
  body: string;
  /** Quests only. */
  status: DmQuestStatus;
  /** Sessions only: 1, 2, 3... */
  sessionNumber: number | null;
  /** NPC notes only: Library key (npc:<template id>) of the stat block chosen when the NPC was saved. Absent in older saves. */
  statBlockKey?: string;
  /** NPC notes only: what the NPC does, e.g. Innkeeper, from a campaign pack. Absent in older saves. */
  role?: string;
  /** Place entries (kind 'location') only: what sort of place this is, from a campaign pack. */
  placeKind?: DmPlaceKind;
  /** Place entries only: short lower-case labels such as "smith" or "thin place". Absent in older saves. */
  tags?: string[];
  /** Place and NPC entries: old or other names, searched and used to spot duplicates. Absent in older saves. */
  aliases?: string[];
  /** Place entries only: the place moves or comes and goes (a camp, a ship). Absent in older saves. */
  mobile?: boolean;
  /** Place entries only: when or where a mobile place can be found. Absent in older saves. */
  availability?: string;
  /** Place entries only: read-aloud, DM reality, interactables and threats of a keyed area. Absent in older saves. */
  roomTemplate?: DmRoomTemplate;
  /** Place entries only: a price menu (inn, shop or any place). Absent in older saves. */
  menu?: DmMenu;
  /** Place entries only: ids of tables (campaign.ext.tables) listed on this place, e.g. rumours. A table can also name the place with its own placeId. Absent in older saves. */
  tableIds?: string[];
  /**
   * NPC entries only: the places the NPC belongs to. A place's "People here" list and the NPC's "Places" list are
   * both derived from these (and from `placeId`), so nothing is stored twice. Absent in older saves.
   */
  memberships?: DmMembership[];
  /** Note id of the parent place (a town inside a realm). */
  parentId?: string;
  /** Note id of the place where an NPC, quest, session or note is set. */
  placeId?: string;
  /** Quests only: further places after `placeId` (place note ids). Absent in older saves. */
  placeIds?: string[];
  /** Quests only: when it happens, free text such as `night 2`. Absent in older saves. */
  timing?: string;
  /** Places, NPCs, quests and factions: story threads this entry touches. Absent in older saves. */
  threadLinks?: DmThreadLink[];
  /** Factions only: where the faction is present. Absent in older saves. */
  presence?: DmPresence[];
  /** Quests only: note id of the NPC who gives the quest. */
  giverId?: string;
  /** Factions only: note id of the leader NPC. */
  leaderId?: string;
  /** NPCs, places, quests, factions and notes: who the entry is for. Absent means DM only (the default, and every older save). */
  visibility?: DmVisibility;
  /** NPCs, places, quests and factions: a description that is safe to show the players (up to 4000 characters). Absent in older saves. */
  playerText?: string;
  /** Set when the entry came from a campaign pack. */
  imported?: DmImportMark;
  createdAt: number;
  updatedAt: number;
}
// ---------------------------------------------------------- campaign extras
/**
 * Optional rules a DM can switch on for one campaign. Every rule is off unless set to true (an absent
 * object or field means off). Turning a rule off hides its tools and keeps its data.
 */
export interface DmOptionalRules {
  /** NPCs as party members: Loyalty (DMG 2024 "NPCs as Party Members"). */
  loyalty?: boolean;
  /** Renown (DMG 2024 "Renown"). */
  renown?: boolean;
  /** Bastions (DMG 2024 chapter 8). */
  bastions?: boolean;
  /** Initiative scores instead of rolling (DMG 2024 "Using Initiative Scores"). */
  initiativeScores?: boolean;
  /** Mobs (DMG 2024 "Mobs"). */
  mobAttacks?: boolean;
  /** Sidekicks (Tasha's Cauldron of Everything, Dungeon Master's Tools). */
  sidekicks?: boolean;
  /** Group patrons (Tasha's Cauldron of Everything, chapter 2). */
  patrons?: boolean;
  /** Session Zero extras (Tasha's Cauldron of Everything, Dungeon Master's Tools). */
  sessionZeroTasha?: boolean;
}
/** One advance of the campaign clock, kept so the last advance can be undone. */
export interface DmClockLogEntry {
  /** Real time (ms since epoch) of the advance. */
  at: number;
  /** Campaign day after the advance. */
  day: number;
  /** Minutes after midnight after the advance. */
  minutes: number;
  /** What was advanced, e.g. "+8 hours". */
  label: string;
  /** Day and minutes before the advance, so Undo can restore them. */
  prevDay?: number;
  prevMinutes?: number;
}
export interface DmCalendarMonth {
  name: string;
  days: number;
}
/** A calendar the DM typed in. No calendar is built in. */
export interface DmCalendar {
  months: DmCalendarMonth[];
  startYear: number;
  /** 0-based index into `months`. */
  startMonth: number;
  /** 1-based day of the start month. */
  startDay: number;
}
/** The campaign's in-game clock: whole days since the campaign began, and the time of day. */
export interface DmClock {
  /** Whole days elapsed since the campaign began (0 = the first day). */
  day: number;
  /** Minutes after midnight, 0-1439. */
  minutes: number;
  /** The day the last Bastion turn was taken, or null (used when Bastions are on). */
  lastBastionTurnDay: number | null;
  calendar?: DmCalendar;
  /** Newest last, capped. */
  log: DmClockLogEntry[];
}
/** One line of a custom table. */
export interface DmTableRow {
  text: string;
  /** Weighted tables: how many times as likely this row is (a whole number, 1 when absent). */
  weight?: number;
  /** Die tables: the lowest and highest roll that picks this row, typed by the DM. */
  from?: number;
  to?: number;
}

/**
 * A table the Dungeon Master wrote (DMG 2024 "Random Encounters" tells DMs to make their own tables). `list` picks a
 * row by weight; `die` rolls a die with `sides` sides and picks the row whose range holds the result.
 */
export interface DmTable {
  id: string;
  name: string;
  mode: 'list' | 'die';
  /** Die tables only. */
  sides?: number;
  rows: DmTableRow[];
  /** Note id of the place this table belongs to (rumours heard at an inn). Absent in older saves. */
  placeId?: string;
  /** Set when the table came from a campaign pack. */
  imported?: DmImportMark;
}

/** One change to a Loyalty Score, kept for a simple history line (newest last). */
export interface DmLoyaltyLogEntry {
  at: number;
  /** The change applied (e.g. "+1d4 (3)", "Set to 12"). */
  label: string;
  /** Score after the change. */
  score: number;
}

/**
 * A secret Loyalty Score (DMG 2024 "Loyalty", 0-20) for one NPC party member or hireling. `noteId` links it to a
 * journal NPC entry when the DM tracked it from there; a tracker created from the Party page has no `noteId`.
 */
export interface DmLoyaltyRecord {
  id: string;
  name: string;
  score: number;
  noteId?: string;
  log: DmLoyaltyLogEntry[];
  createdAt: number;
  updatedAt: number;
}

export type DmRenownScope = 'party' | string;

/** The party's or one member's standing with a faction (DMG 2024 "Renown"). `factionId` is the faction's journal note id. */
export interface DmRenownRecord {
  id: string;
  factionId: string;
  /** 'party' for a single party-wide score, or a `DmPartyMember.id` for a per-member score. */
  scope: DmRenownScope;
  score: number;
  updatedAt: number;
}

/** A private, local-only Session Zero / Game Expectations sheet (DMG 2024 p.14-15). Never included in share codes. */
export interface DmSessionZero {
  fields: Record<string, string>;
}

/** One facility in a Bastion: a basic facility, a special facility from the DMG catalog, or a typed one. */
export interface DmBastionFacility {
  id: string;
  name: string;
  kind: 'basic' | 'special';
  /** The id of the DMG special facility this is (see `src/data/dmg-bastions/facilities.ts`); absent for basic or typed facilities. */
  catalogId?: string;
  /** 'cramped' | 'roomy' | 'vast'. */
  space?: string;
  note: string;
}
/** One order issued on a Bastion turn. */
export interface DmBastionOrderEntry {
  facilityName: string;
  /** Order id: craft, empower, harvest, recruit, research or trade. */
  order: string;
  note?: string;
}
/** The Bastion event rolled on a Maintain turn, with its resolved detail lines. */
export interface DmBastionEventEntry {
  /** The 1d100 roll (1-100). */
  roll: number;
  name: string;
  lines: string[];
}
/** One Bastion turn, newest last. */
export interface DmBastionTurnEntry {
  id: string;
  /** Real time (ms since epoch). */
  at: number;
  /** The campaign clock day when the turn was taken, or null when it is not tracked. */
  day: number | null;
  /** True when the Maintain order was issued to the whole Bastion (which rolls an event). */
  maintain: boolean;
  orders: DmBastionOrderEntry[];
  event?: DmBastionEventEntry;
  /** Bastion Defenders lost to the event, already removed from the roster. */
  defendersLost?: number;
}
/** A player character's Bastion (DMG 2024 chapter 8), kept by the DM. */
export interface DmBastion {
  id: string;
  /** The Bastion's name (the Bastion Tracker sheet's "Bastion's name"). */
  name: string;
  /** The owning character's name. */
  ownerName: string;
  /** The `DmPartyMember.id` of the owner, when chosen from the party. */
  memberId?: string;
  /** The owner's character level (a typed number; the Bastion Tracker has a Level field). */
  level: number;
  /** Bastion Defenders on the roster. */
  defenders: number;
  /** Hirelings, as the DM's notes. */
  hirelings: string;
  facilities: DmBastionFacility[];
  /** The campaign clock day of this Bastion's last turn, or null. */
  lastTurnDay: number | null;
  log: DmBastionTurnEntry[];
  createdAt: number;
  updatedAt: number;
}
export interface DmCampaignExt {
  rules?: DmOptionalRules;
  clock?: DmClock;
  /** The DM's own random tables. */
  tables?: DmTable[];
  /** NPC/hireling Loyalty trackers (shown only when `rules.loyalty` is on). */
  loyalty?: DmLoyaltyRecord[];
  /** Highest party Charisma override for the Loyalty maximum, when no member has a Charisma score. */
  loyaltyMaxOverride?: number;
  /** Faction Renown trackers (shown only when `rules.renown` is on). */
  renown?: DmRenownRecord[];
  /** Private Session Zero sheet. */
  sessionZero?: DmSessionZero;
  /** Player characters' Bastions (shown only when `rules.bastions` is on). */
  bastions?: DmBastion[];
  /** Magic items handed out, newest last (DMG 2024 "Magic Item Tracker"). */
  itemLedger?: DmItemLedgerEntry[];
  /** Items the players hope to find (DMG 2024 "Player Wish List"). */
  wishList?: DmWishListEntry[];
  /** Text handouts the DM can send to players as codes. */
  handouts?: DmHandout[];
  /** Story threads: secrets, embers, clocks, rumours. Absent in older saves. */
  threads?: DmThread[];
  /** Roads between two places. Absent in older saves. */
  routes?: DmRoute[];
  play?: DmPlayState;
}
export type DmPlayRefType = 'note' | 'encounter' | 'thread' | 'table';
export interface DmPlayRef {
  type: DmPlayRefType;
  id: string;
}
export type DmPlayLogKind = 'scene' | 'card' | 'roll';
export interface DmPlayLogEntry {
  at: number;
  kind: DmPlayLogKind;
  text: string;
}
export interface DmPlayState {
  sceneId?: string;
  history?: string[];
  pins?: DmPlayRef[];
  recents?: DmPlayRef[];
  logOn?: boolean;
  log?: DmPlayLogEntry[];
}

/** A link from a place, NPC, encounter, quest, faction or route to a story thread. */
export interface DmThreadLink {
  /** `DmThread.id` (campaign.ext.threads). */
  threadId: string;
  /** Up to 300 characters: how the entry touches the thread. */
  note?: string;
  /** Free text such as `the chapel window cracks when this reaches Dead`. */
  effect?: string;
}

/** One change of a thread's state, newest last. */
export interface DmThreadLogEntry {
  /** Real time (ms since epoch). */
  at: number;
  from: string;
  to: string;
}

/**
 * A story thread the DM follows: a secret, an ember, a clock, a rumour. `kind` is a free label. The state is one of
 * `states` (ordered). Nothing in the app is specific to one kind of thread.
 */
export interface DmThread {
  id: string;
  name: string;
  kind: string;
  description: string;
  /** Ordered state names, 2 to 12. */
  states: string[];
  /** One of `states`. */
  currentState: string;
  /** True (the default) when the thread is the DM's secret. Threads are never part of the player copy. */
  dmOnly: boolean;
  /** Changes of state, newest last, capped. */
  history?: DmThreadLogEntry[];
  /** Set when the thread came from a campaign pack. */
  imported?: DmImportMark;
}

/** A road between two places. A simple list, not a map. */
export interface DmRoute {
  id: string;
  /** Place note ids. */
  fromId: string;
  toId: string;
  name?: string;
  /** Free text, e.g. `1 day on foot`. */
  travelTime?: string;
  /** Optional whole days, for the DM's own arithmetic. */
  travelDays?: number;
  terrain?: string;
  notes?: string;
  threadLinks?: DmThreadLink[];
  imported?: DmImportMark;
}

/** What a faction has at a place (same list as PRESENCE_KINDS in src/logic/dm-threads.ts). */
export type DmPresenceKind = 'headquarters' | 'chapterHouse' | 'agent' | 'mole' | 'territory' | 'other';

/** Factions only: where the faction is. */
export interface DmPresence {
  placeId: string;
  kind: DmPresenceKind;
  note?: string;
  /** The NPC who is the faction's agent, mole or head there. */
  npcId?: string;
}

/** A text handout (a letter, a rumour, a map description) the DM gives to the players. Text only, no images. */
export interface DmHandout {
  id: string;
  title: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

/** A magic item rarity on the DMG 2024 tables (Artifact has a value but no row on the award tables). */
export type DmItemRarity = 'common' | 'uncommon' | 'rare' | 'veryRare' | 'legendary' | 'artifact';

/** One magic item the DM handed out. */
export interface DmItemLedgerEntry {
  id: string;
  itemName: string;
  /** Absent when the rarity is not known (for example a "Rarity Varies" item the DM did not set). */
  rarity?: DmItemRarity;
  /** 'party', or the `DmPartyMember.id` of the character who got it. */
  to: string;
  /** The recipient's name when the entry was made, so the line still reads after the member is removed. */
  toName: string;
  /** Tier of play (1-4) the item counts against on the Magic Item Tracker. */
  tier: 1 | 2 | 3 | 4;
  /** How it was recorded: an item code, a custom item code, or typed in. */
  via: 'code' | 'custom' | 'manual';
  /** Real time (ms since epoch). */
  at: number;
  /** The campaign clock day, when the clock is in use. */
  day?: number;
}

/** One entry on a player's wish list. */
export interface DmWishListEntry {
  id: string;
  /** 'party' or a `DmPartyMember.id`. */
  who: string;
  whoName: string;
  itemName: string;
  rarity?: DmItemRarity;
  /** Set once the item has been awarded. */
  got?: boolean;
  createdAt: number;
}
