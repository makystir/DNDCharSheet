/**
 * Campaign pack format: the JSON document a DM can import (typically written by Claude) to add places, NPCs,
 * encounters, quests, factions, sessions, notes, custom monsters and random tables to a campaign.
 *
 * Everything in a pack is the DM's own homebrew. Nothing here checks it against the rulebooks; it is only
 * checked for shape, size and safety (plain text, known fields, clamped numbers). One declarative field spec
 * (`ENTITY_SPECS`) drives the validator and the generated JSON Schema (`dm-pack-schema.ts`).
 *
 * Pure logic: no storage, no UI, no change to `DmData`. The importer (`dm-pack-import.ts`) builds on this.
 */
import type { DmCatalogRef, DmMenuItemKind, DmPresenceKind, DmTable, DmVisibility } from '../types/dm';
import { DEFAULT_THREAD_STATES, PRESENCE_KINDS, PRESENCE_KIND_INFO, THREAD_LIMITS } from './dm-threads';
import { PLAYER_TEXT_MAX, VISIBILITIES } from './dm-visibility';
import { MENU_ITEM_KINDS, MENU_LIMITS, MENU_TIERS, isPriceText, resolveCatalogRef } from './dm-menu';
import { MAX_COMBATANTS, LIBRARY_KEY_MAX } from './dm-encounter';
import { MAX_BODY, MAX_TITLE, QUEST_STATUSES } from './dm-journal';
import {
  MAX_TABLE_NAME,
  MAX_TABLE_ROW_TEXT,
  MAX_TABLE_ROWS,
  MAX_TABLE_SIDES,
  MAX_TABLE_WEIGHT,
  validateTable,
} from './dm-tables';

export const PACK_FORMAT = 'dnd-campaign-pack';
/** The version this app writes. 1.1 added place kinds, tags, aliases, mobile places, room templates, NPC memberships, menus, rumour tables, visibility and player text, story threads, routes, faction presence, and several places and a timing for encounters and quests. */
export const PACK_VERSION = 1.1;
/** Versions this app can read. Version 1 packs are valid 1.1 packs that use none of the new fields. */
export const PACK_SUPPORTED_VERSIONS: readonly number[] = [1, 1.1];

/** Every size and count limit of the format. The docs and the JSON Schema state the same numbers (tests check). */
export const PACK_LIMITS = {
  /** Largest pack text in characters (2 MB). */
  maxChars: 2 * 1024 * 1024,
  /** Most entities (all types together) in one pack. */
  maxEntities: 1000,
  /** Longest id. */
  idMax: 64,
  /** Entry titles (places, NPCs, quests, factions, sessions, notes): the journal title limit. */
  titleMax: MAX_TITLE,
  /** Entry bodies: the journal body limit. */
  bodyMax: MAX_BODY,
  packTitleMax: 100,
  packDescriptionMax: 2000,
  generatorMax: 200,
  roleMax: 120,
  sessionNumberMax: 9999,
  encounterNotesMax: 4000,
  /** Library creature name or key in a stat block reference. */
  libraryNameMax: 120,
  libraryKeyMax: LIBRARY_KEY_MAX,
  /** Combatant groups per encounter, and the most creatures (sum of counts) in one encounter. */
  combatantGroupsMax: MAX_COMBATANTS,
  combatantsMax: MAX_COMBATANTS,
  combatantCountMax: MAX_COMBATANTS,
  combatantNameMax: 80,
  /** Custom monster limits: the same ranges the app's monster sanitizer applies. */
  monsterNameMax: 80,
  monsterSizeMax: 20,
  monsterTypeMax: 40,
  monsterAlignmentMax: 40,
  monsterCrMax: 8,
  monsterHpDiceMax: 30,
  monsterSpeedMax: 120,
  monsterTextMax: 200,
  acMin: 0,
  acMax: 40,
  hpMaxMin: 1,
  hpMaxMax: 9999,
  abilityMin: 1,
  abilityMax: 30,
  proficiencyBonusMin: 0,
  proficiencyBonusMax: 9,
  initiativeModMin: -10,
  initiativeModMax: 30,
  legendaryUsesMin: 0,
  legendaryUsesMax: 10,
  entriesMax: 40,
  entryNameMax: 80,
  entryDescriptionMax: 2000,
  /** Random table limits: the same as the app's table editor. */
  tableNameMax: MAX_TABLE_NAME,
  tableRowsMax: MAX_TABLE_ROWS,
  tableRowTextMax: MAX_TABLE_ROW_TEXT,
  tableWeightMax: MAX_TABLE_WEIGHT,
  tableSidesMin: 2,
  tableSidesMax: MAX_TABLE_SIDES,
  /** Version 1.1: tags on a place (most tags, longest tag). */
  tagsMax: 12,
  tagMax: 40,
  /** Version 1.1: old names of a place or NPC (most aliases, longest alias). */
  aliasesMax: 10,
  aliasMax: 60,
  /** Version 1.1: a mobile place's availability note. */
  availabilityMax: 120,
  /** Version 1.1: each text of a room template. */
  roomFieldMax: 2000,
  /** Version 1.1: NPC memberships (most per NPC), their label and their when text. */
  membershipsMax: 20,
  roleLabelMax: 60,
  whenMax: 120,
  /** Version 1.1: a place's menu (sections, items per section, items in all, and the text limits of a line). */
  menuSectionsMax: MENU_LIMITS.sectionsMax,
  menuItemsPerSectionMax: MENU_LIMITS.itemsPerSectionMax,
  menuItemsMax: MENU_LIMITS.itemsMax,
  menuTitleMax: MENU_LIMITS.titleMax,
  menuSectionNameMax: MENU_LIMITS.sectionNameMax,
  menuItemNameMax: MENU_LIMITS.itemNameMax,
  menuPriceMax: MENU_LIMITS.priceMax,
  menuDescriptionMax: MENU_LIMITS.descriptionMax,
  menuCatalogTextMax: MENU_LIMITS.catalogTextMax,
  /** Version 1.1: tables listed on one place (`tableIds`). */
  tableIdsMax: 10,
  /** Version 1.1: the player-safe text of a place, NPC, quest or faction. */
  playerTextMax: PLAYER_TEXT_MAX,
  /** Version 1.1: story threads (kind label, description, states and their length, links per entity and their text). */
  threadKindMax: THREAD_LIMITS.kindMax,
  threadDescriptionMax: THREAD_LIMITS.descriptionMax,
  threadStatesMax: THREAD_LIMITS.statesMax,
  threadStateMax: THREAD_LIMITS.stateMax,
  threadLinksMax: THREAD_LIMITS.linksMax,
  threadLinkNoteMax: THREAD_LIMITS.linkNoteMax,
  threadEffectMax: THREAD_LIMITS.effectMax,
  /** Version 1.1: routes between two places. */
  routeNameMax: THREAD_LIMITS.routeNameMax,
  travelTimeMax: THREAD_LIMITS.travelTimeMax,
  travelDaysMax: THREAD_LIMITS.travelDaysMax,
  terrainMax: THREAD_LIMITS.terrainMax,
  routeNotesMax: THREAD_LIMITS.routeNotesMax,
  /** Version 1.1: faction presence entries per faction and the note of one. */
  presenceMax: THREAD_LIMITS.presenceMax,
  presenceNoteMax: THREAD_LIMITS.presenceNoteMax,
  /** Version 1.1: further places of a quest or encounter, and its timing text. */
  placeIdsMax: THREAD_LIMITS.placeIdsMax,
  timingMax: THREAD_LIMITS.timingMax,
} as const;

export const ID_PATTERN = '^[a-z0-9][a-z0-9_-]{0,63}$';
export const PACK_ID_RE = new RegExp(ID_PATTERN);

export const PLACE_KINDS = [
  'continent',
  'realm',
  'kingdom',
  'region',
  'city',
  'town',
  'village',
  'hamlet',
  'pointOfInterest',
  'dungeon',
  'building',
  'inn',
  'shop',
  'temple',
  'observatory',
  'burialGround',
  'camp',
  'area',
  'bodyOfWater',
  'other',
] as const;
export type StoredPlaceKind = (typeof PLACE_KINDS)[number];
/** The kinds a pack names. 'kingdom' (version 1) is still accepted on import and means 'realm'. */
export const PACK_PLACE_KINDS = PLACE_KINDS.filter((k) => k !== 'kingdom') as unknown as readonly Exclude<StoredPlaceKind, 'kingdom'>[];
export type PackPlaceKind = Exclude<StoredPlaceKind, 'kingdom'>;
/** Spellings accepted on import, and the kind each one becomes. */
export const PLACE_KIND_ALIASES: Readonly<Record<string, PackPlaceKind>> = { kingdom: 'realm' };

/** What each kind of place is: the label shown in the app and a full description for tooltips. */
export const PLACE_KIND_INFO: Record<StoredPlaceKind, { label: string; description: string }> = {
  continent: { label: 'Continent', description: 'A very large landmass that holds several realms and regions.' },
  realm: { label: 'Realm', description: 'A kingdom, empire or other ruled land. Packs written for version 1 called this kind "kingdom".' },
  kingdom: { label: 'Realm', description: 'A kingdom, empire or other ruled land. Saved as "kingdom" in older campaigns; shown as Realm.' },
  region: { label: 'Region', description: 'A named stretch of land such as a forest, valley or coast, usually inside a realm.' },
  city: { label: 'City', description: 'A large settlement with walls, districts and its own government.' },
  town: { label: 'Town', description: 'A medium settlement with a market.' },
  village: { label: 'Village', description: 'A small settlement of farms and homes.' },
  hamlet: { label: 'Hamlet', description: 'A handful of buildings, smaller than a village.' },
  pointOfInterest: {
    label: 'Point of interest',
    description: 'A single notable site in the wild, such as a ruin, shrine or crossing. Use tags such as crossing, wilderness or underdark entrance.',
  },
  dungeon: { label: 'Dungeon', description: 'A site explored room by room: a crypt, cave system or lair.' },
  building: { label: 'Building', description: 'One structure, such as a manor, guildhall or tower.' },
  inn: { label: 'Inn', description: 'A tavern, inn or alehouse where people eat, drink and sleep. Tags such as coaching inn or waystation say more.' },
  shop: { label: 'Shop', description: 'A place that sells goods or services. Use a tag such as smith or herbalist for the trade.' },
  temple: { label: 'Temple', description: 'A place of worship or shrine.' },
  observatory: { label: 'Observatory', description: 'A tower or station for watching the sky or the land.' },
  burialGround: { label: 'Burial ground', description: 'A graveyard, crypt field or barrow where people are buried.' },
  camp: { label: 'Camp', description: 'A temporary or moving settlement such as an army camp, caravan or the Moving Court. Often marked mobile.' },
  area: {
    label: 'Area',
    description: 'A keyed part of a place: a room, yard or vault. It can carry a room template (read-aloud text, the DM reality, things to interact with, threats).',
  },
  bodyOfWater: { label: 'Body of water', description: 'A lake, river, sea or bay.' },
  other: { label: 'Other', description: 'A place that fits none of the other kinds.' },
};

/** The label shown for a stored kind ('kingdom' reads Realm). */
export const placeKindLabel = (kind: StoredPlaceKind | undefined): string => (kind === undefined ? '' : PLACE_KIND_INFO[kind].label);

export const MEMBERSHIP_ROLES = ['owner', 'staff', 'lodger', 'regular', 'tender', 'family', 'buriedHere', 'member', 'other'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
export const MEMBERSHIP_ROLE_INFO: Record<MembershipRole, { label: string; description: string }> = {
  owner: { label: 'Owner', description: 'Owns the place, for example the innkeeper or shopkeeper.' },
  staff: { label: 'Staff', description: 'Works at the place without owning it.' },
  lodger: { label: 'Lodger', description: 'Stays or lives at the place, for example a guest at an inn.' },
  regular: { label: 'Regular', description: 'Often found at the place, for example a patron.' },
  tender: { label: 'Tender', description: 'Looks after the place, such as a groundskeeper, caretaker or gravedigger.' },
  family: { label: 'Family', description: 'Belongs to the family that lives or runs the place.' },
  buriedHere: { label: 'Buried here', description: 'Lies buried or entombed at the place.' },
  member: { label: 'Member', description: 'Belongs to the group that meets or lives at the place, such as a guild or order.' },
  other: { label: 'Other', description: 'Connected to the place in some other way. Use the role label to say how.' },
};

/** Lower-case, single-spaced tag text without brackets and angle brackets; '' when nothing is left. */
export function normaliseTag(input: string): string {
  return input
    .replace(/[[\]<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const PACK_QUEST_STATUSES = QUEST_STATUSES;
export const TABLE_MODES = ['list', 'die'] as const;
export const ABILITY_NAMES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type PackAbility = (typeof ABILITY_NAMES)[number];

export const ENTITY_KINDS = [
  'places',
  'npcs',
  'encounters',
  'quests',
  'factions',
  'sessions',
  'notes',
  'monsters',
  'tables',
  'threads',
  'routes',
] as const;
export type PackEntityKind = (typeof ENTITY_KINDS)[number];

// ---------------------------------------------------------------- types

export interface PackEntry {
  name: string;
  description: string;
}

/** A pointer at a Library creature, by printed name (e.g. "Goblin Warrior") or by Library key. */
export interface PackStatBlockRef {
  name?: string;
  key?: string;
}

/** An inline stat block. `name` is absent when the NPC or combatant should use its own name. */
export interface PackStatBlock {
  name?: string;
  size?: string;
  creatureType?: string;
  alignment?: string;
  cr?: string;
  ac: number;
  hpMax: number;
  hpDice?: string;
  speed?: string;
  abilities?: Partial<Record<PackAbility, number>>;
  saveProficiencies?: PackAbility[];
  proficiencyBonus?: number;
  initiativeMod?: number;
  skills?: string;
  senses?: string;
  languages?: string;
  resistances?: string;
  vulnerabilities?: string;
  immunities?: string;
  conditionImmunities?: string;
  traits?: PackEntry[];
  actions?: PackEntry[];
  bonusActions?: PackEntry[];
  reactions?: PackEntry[];
  legendaryActions?: PackEntry[];
  legendaryUses?: number;
}

/** Version 1.1: the fields of a keyed part of a place. Every field is optional text. */
export interface PackRoomTemplate {
  readAloud?: string;
  dmReality?: string;
  interactables?: string;
  threats?: string;
}

/** Version 1.1: one line of a place's menu. */
export interface PackMenuItem {
  name: string;
  kind: DmMenuItemKind;
  /** A printed price such as "5 gp" or "3 sp 2 cp". The DM's own homebrew price. */
  priceText?: string;
  /** Points at an item of the third-party shop catalog. */
  catalogRef?: DmCatalogRef;
  description?: string;
  limitedStock?: boolean;
}

export interface PackMenuSection {
  name?: string;
  items: PackMenuItem[];
}

/** Version 1.1: a price menu on a place. */
export interface PackMenu {
  title?: string;
  tier?: 'cheap' | 'normal' | 'expensive';
  sections: PackMenuSection[];
}

/** Version 1.1: a link from an entity to a story thread. */
export interface PackThreadLink {
  threadId: string;
  /** How the entity touches the thread (up to 300 characters). */
  note?: string;
  /** What happens to the entity as the thread changes, e.g. `the chapel window cracks when this reaches Dead`. */
  effect?: string;
}

/** Version 1.1: where a faction is present. */
export interface PackPresence {
  placeId: string;
  kind: DmPresenceKind;
  note?: string;
  /** The NPC who is the faction's agent, mole or head there. */
  npcId?: string;
}

/** Version 1.1: a story thread such as a secret, an ember or a countdown. */
export interface PackThread {
  id: string;
  name: string;
  /** Free label such as `secret`, `ember`, `clock`, `rumour`, `mystery`. */
  kind?: string;
  description?: string;
  /** Ordered state names. Open and Resolved when absent. */
  states?: string[];
  /** One of `states`. The first state when absent. */
  currentState?: string;
  /** True (the default) for a secret of the DM. */
  dmOnly?: boolean;
}

/** Version 1.1: a road between two places. */
export interface PackRoute {
  id: string;
  fromId: string;
  toId: string;
  name?: string;
  travelTime?: string;
  travelDays?: number;
  terrain?: string;
  notes?: string;
  threadLinks?: PackThreadLink[];
}

export interface PackPlace {
  id: string;
  name: string;
  kind: PackPlaceKind;
  parentId?: string;
  description?: string;
  /** Version 1.1. Short lower-case labels such as `smith` or `thin place`. */
  tags?: string[];
  /** Version 1.1. Old names of the place. */
  aliases?: string[];
  /** Version 1.1. The place moves or comes and goes (a camp, a ship). */
  mobile?: boolean;
  /** Version 1.1. When or where a mobile place can be found. */
  availability?: string;
  /** Version 1.1. Mostly for kind `area`. */
  roomTemplate?: PackRoomTemplate;
  /** Version 1.1. Prices of an inn, a shop or any other place. */
  menu?: PackMenu;
  /** Version 1.1. Ids of random tables (for example rumours) listed on this place. */
  tableIds?: string[];
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
  /** Version 1.1. What the players may be told about the place. */
  playerText?: string;
  /** Version 1.1. Story threads the place touches. */
  threadLinks?: PackThreadLink[];
}

/** Version 1.1: one link from an NPC to a place. */
export interface PackMembership {
  placeId: string;
  role: MembershipRole;
  /** Free text that says more than `role`, for example "Head cook". */
  roleLabel?: string;
  /** Free text, for example "from day 3". */
  when?: string;
}

export interface PackNpc {
  id: string;
  name: string;
  role?: string;
  placeId?: string;
  /** Version 1.1. Places the NPC belongs to. An NPC can have many. */
  memberships?: PackMembership[];
  /** Version 1.1. Old names of the NPC. */
  aliases?: string[];
  description?: string;
  /** At most one of the two is present. */
  statBlockRef?: PackStatBlockRef;
  statBlock?: PackStatBlock;
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
  /** Version 1.1. What the players may be told about the NPC. */
  playerText?: string;
  /** Version 1.1. Story threads the NPC touches. */
  threadLinks?: PackThreadLink[];
}

/** Exactly one of `ref`, `monsterId`, `statBlock` is present. */
export interface PackCombatant {
  ref?: PackStatBlockRef;
  monsterId?: string;
  statBlock?: PackStatBlock;
  count: number;
  name?: string;
}

export interface PackEncounter {
  id: string;
  name: string;
  placeId?: string;
  notes?: string;
  combatants: PackCombatant[];
  /** Version 1.1. Further places where the encounter can happen, after placeId. */
  placeIds?: string[];
  /** Version 1.1. When it happens, e.g. `night 2`. */
  timing?: string;
  /** Version 1.1. Story threads the encounter touches. */
  threadLinks?: PackThreadLink[];
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
}

export interface PackQuest {
  id: string;
  name: string;
  status: 'open' | 'done' | 'dropped';
  giverNpcId?: string;
  placeId?: string;
  description?: string;
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
  /** Version 1.1. What the players may be told about the quest. */
  playerText?: string;
  /** Version 1.1. Further places the quest is about, after placeId. */
  placeIds?: string[];
  /** Version 1.1. When it happens, e.g. `night 2`. */
  timing?: string;
  /** Version 1.1. Story threads the quest touches. */
  threadLinks?: PackThreadLink[];
}

export interface PackFaction {
  id: string;
  name: string;
  leaderNpcId?: string;
  description?: string;
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
  /** Version 1.1. What the players may be told about the faction. */
  playerText?: string;
  /** Version 1.1. Where the faction is present. */
  presence?: PackPresence[];
  /** Version 1.1. Story threads the faction touches. */
  threadLinks?: PackThreadLink[];
}

export interface PackSession {
  id: string;
  name: string;
  sessionNumber?: number;
  description?: string;
}

export interface PackNote {
  id: string;
  name: string;
  description?: string;
  /** Version 1.1. `dm` (the default) or `players`. */
  visibility?: DmVisibility;
}

/** A custom monster: an id plus a stat block that always has a name. */
export interface PackMonster extends PackStatBlock {
  id: string;
  name: string;
}

export interface PackTableRow {
  text: string;
  weight?: number;
  from?: number;
  to?: number;
}

export interface PackTable {
  id: string;
  name: string;
  mode: 'list' | 'die';
  sides?: number;
  rows: PackTableRow[];
  /** Version 1.1. Id of the place the table belongs to. */
  placeId?: string;
}

export interface PackFile {
  format: typeof PACK_FORMAT;
  version: number;
  title: string;
  campaign?: string;
  description?: string;
  generator?: string;
  places: PackPlace[];
  npcs: PackNpc[];
  encounters: PackEncounter[];
  quests: PackQuest[];
  factions: PackFaction[];
  sessions: PackSession[];
  notes: PackNote[];
  monsters: PackMonster[];
  tables: PackTable[];
  threads: PackThread[];
  routes: PackRoute[];
}

export interface PackIssue {
  severity: 'error' | 'warning';
  /** e.g. `npcs[3].name`; empty for the document itself. */
  path: string;
  message: string;
}

export type PackValidation =
  | { ok: false; error: string }
  | { ok: true; pack: PackFile; issues: PackIssue[] };

// ------------------------------------------------------------ field spec

export type FieldSpec =
  | StringSpec
  | IntegerSpec
  | EnumSpec
  | IdSpec
  | RefSpec
  | EnumArraySpec
  | RefArraySpec
  | StringArraySpec
  | BooleanSpec
  | ArraySpec
  | ObjectSpec;

interface SpecBase {
  required?: boolean;
  doc?: string;
}
export interface StringSpec extends SpecBase {
  kind: 'string';
  max: number;
  /** Keep line breaks (bodies, descriptions). Otherwise line breaks become spaces. */
  multiline?: boolean;
  /** Titles drop `[` and `]`. */
  title?: boolean;
  /** `[[id:x]]` links in the text are checked against the pack ids. */
  links?: boolean;
  /** A bare number is accepted and written as text (Challenge Rating 5). */
  allowNumber?: boolean;
  /** Must read as a printed price (isPriceText in dm-menu.ts), otherwise it is ignored with a warning. */
  price?: boolean;
}
export interface IntegerSpec extends SpecBase {
  kind: 'integer';
  min: number;
  max: number;
  default?: number;
}
export interface EnumSpec extends SpecBase {
  kind: 'enum';
  values: readonly string[];
  default?: string;
  /** Other spellings accepted on input, each mapped to one of values. */
  aliases?: Readonly<Record<string, string>>;
}
export interface StringArraySpec extends SpecBase {
  kind: 'stringArray';
  /** Most items kept and longest item. */
  maxItems: number;
  maxLength: number;
  /** 'tag': lower-cased and single-spaced (normaliseTag). 'name': single line, case kept. Repeats are dropped either way. */
  style: 'tag' | 'name';
}
export interface BooleanSpec extends SpecBase {
  kind: 'boolean';
}
export interface IdSpec extends SpecBase {
  kind: 'id';
}
export interface RefSpec extends SpecBase {
  kind: 'ref';
  /** Entity types the id may point at. */
  targets: readonly PackEntityKind[];
}
export interface RefArraySpec extends SpecBase {
  kind: 'refArray';
  /** Entity types the ids may point at. */
  targets: readonly PackEntityKind[];
  maxItems: number;
}
export interface EnumArraySpec extends SpecBase {
  kind: 'enumArray';
  values: readonly string[];
}
export interface ArraySpec extends SpecBase {
  kind: 'array';
  item: ObjectSpec;
  max: number;
}
export interface ObjectSpec extends SpecBase {
  kind: 'object';
  fields: Record<string, FieldSpec>;
  /** Keys that are accepted and ignored without a warning. */
  ignore?: readonly string[];
  /** At least one of these fields must be present. */
  atLeastOne?: readonly string[];
  /** At most one of these fields is kept (the first present one); with `exclusiveRequired`, one is needed. */
  exclusive?: readonly string[];
  exclusiveRequired?: boolean;
}

const L = PACK_LIMITS;

const text = (max: number, o: Omit<StringSpec, 'kind' | 'max'> = {}): StringSpec => ({ kind: 'string', max, ...o });
const body = (doc: string): StringSpec => text(L.bodyMax, { multiline: true, links: true, doc });
const int = (min: number, max: number, o: Omit<IntegerSpec, 'kind' | 'min' | 'max'> = {}): IntegerSpec => ({
  kind: 'integer',
  min,
  max,
  ...o,
});
const idField: IdSpec = { kind: 'id', required: true, doc: 'Unique id in this pack: lowercase letters, digits, - and _.' };
const ref = (targets: readonly PackEntityKind[], doc: string): RefSpec => ({ kind: 'ref', targets, doc });
const title = (doc: string): StringSpec => text(L.titleMax, { required: true, title: true, doc });

const ENTRY_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    name: text(L.entryNameMax, { required: true }),
    description: text(L.entryDescriptionMax, { multiline: true }),
  },
};
const entries = (doc: string): ArraySpec => ({ kind: 'array', item: ENTRY_SPEC, max: L.entriesMax, doc });

const STAT_BLOCK_REF_SPEC: ObjectSpec = {
  kind: 'object',
  doc: 'A Library creature: the printed Monster Manual name (name) or a Library key (key). Give one of them.',
  fields: {
    name: text(L.libraryNameMax, { doc: 'Printed name, e.g. "Goblin Warrior".' }),
    key: text(L.libraryKeyMax, { doc: 'Library key, e.g. "monster-manual:Wolf".' }),
  },
  atLeastOne: ['name', 'key'],
};

function statBlockFields(nameRequired: boolean): Record<string, FieldSpec> {
  const abilityFields: Record<string, FieldSpec> = {};
  for (const a of ABILITY_NAMES) abilityFields[a] = int(L.abilityMin, L.abilityMax);
  return {
    name: text(L.monsterNameMax, { required: nameRequired }),
    size: text(L.monsterSizeMax, { doc: 'Tiny, Small, Medium, Large, Huge or Gargantuan.' }),
    creatureType: text(L.monsterTypeMax),
    alignment: text(L.monsterAlignmentMax),
    cr: text(L.monsterCrMax, { allowNumber: true, doc: 'Challenge Rating as printed, e.g. "1/4" or "5".' }),
    ac: int(L.acMin, L.acMax, { required: true }),
    hpMax: int(L.hpMaxMin, L.hpMaxMax, { required: true }),
    hpDice: text(L.monsterHpDiceMax, { doc: 'Hit Point dice for display, e.g. "4d8 + 8".' }),
    speed: text(L.monsterSpeedMax),
    abilities: { kind: 'object', fields: abilityFields, doc: 'Ability scores str, dex, con, int, wis, cha.' },
    saveProficiencies: { kind: 'enumArray', values: ABILITY_NAMES },
    proficiencyBonus: int(L.proficiencyBonusMin, L.proficiencyBonusMax),
    initiativeMod: int(L.initiativeModMin, L.initiativeModMax),
    skills: text(L.monsterTextMax),
    senses: text(L.monsterTextMax),
    languages: text(L.monsterTextMax),
    resistances: text(L.monsterTextMax),
    vulnerabilities: text(L.monsterTextMax),
    immunities: text(L.monsterTextMax),
    conditionImmunities: text(L.monsterTextMax),
    traits: entries('Traits as {name, description}.'),
    actions: entries('Actions as {name, description}.'),
    bonusActions: entries('Bonus actions as {name, description}.'),
    reactions: entries('Reactions as {name, description}.'),
    legendaryActions: entries('Legendary actions as {name, description}.'),
    legendaryUses: int(L.legendaryUsesMin, L.legendaryUsesMax),
  };
}

const STAT_BLOCK_SPEC: ObjectSpec = {
  kind: 'object',
  doc: 'An inline custom stat block. The app turns it into an editable custom monster.',
  fields: statBlockFields(false),
};

const COMBATANT_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    ref: STAT_BLOCK_REF_SPEC,
    monsterId: ref(['monsters'], 'Id of a custom monster in this pack.'),
    statBlock: STAT_BLOCK_SPEC,
    count: int(1, L.combatantCountMax, { default: 1 }),
    name: text(L.combatantNameMax, { doc: 'Display name for these creatures.' }),
  },
  exclusive: ['ref', 'monsterId', 'statBlock'],
  exclusiveRequired: true,
};

const TABLE_ROW_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    text: text(L.tableRowTextMax, { required: true }),
    weight: int(1, L.tableWeightMax, { doc: 'List tables: how many times as likely this row is.' }),
    from: int(1, L.tableSidesMax, { doc: 'Die tables: lowest roll that picks this row.' }),
    to: int(1, L.tableSidesMax, { doc: 'Die tables: highest roll that picks this row.' }),
  },
};

const ROOM_TEMPLATE_SPEC: ObjectSpec = {
  kind: 'object',
  doc: 'Version 1.1. Notes for a keyed part of a place (kind "area"): a room, yard or vault.',
  fields: {
    readAloud: text(L.roomFieldMax, { multiline: true, links: true, doc: 'Text to read aloud to the players.' }),
    dmReality: text(L.roomFieldMax, { multiline: true, links: true, doc: 'What is really going on, for the DM only.' }),
    interactables: text(L.roomFieldMax, { multiline: true, links: true, doc: 'Things the players can use, open or examine.' }),
    threats: text(L.roomFieldMax, { multiline: true, links: true, doc: 'Monsters, traps and other dangers.' }),
  },
};

const MEMBERSHIP_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    placeId: { ...ref(['places'], 'Id of the place.'), required: true },
    role: { kind: 'enum', values: MEMBERSHIP_ROLES, default: 'other', doc: 'How the NPC belongs to the place.' },
    roleLabel: text(L.roleLabelMax, { doc: 'Says more than role, e.g. "Head cook".' }),
    when: text(L.whenMax, { doc: 'When it is true, e.g. "from day 3" or "during the fall".' }),
  },
};

const CATALOG_REF_SPEC: ObjectSpec = {
  kind: 'object',
  doc: 'Version 1.1. An item of the third-party shop catalog (D&D Shop Catalog V-1.8, shown on the Prices page): by catalog id, or by name with an optional shop. The line then shows the catalog\'s printed price for the menu tier.',
  fields: {
    id: text(L.menuCatalogTextMax, { doc: 'Exact catalog item id, e.g. "general-store-rope-hempen-50-ft".' }),
    shop: text(L.menuCatalogTextMax, { doc: 'Catalog shop id or printed shop name, e.g. "meals-and-inn-prices". Narrows a name that exists in several shops.' }),
    name: text(L.menuCatalogTextMax, { doc: 'Printed item name, e.g. "Cheese Omelet".' }),
  },
  atLeastOne: ['id', 'name'],
};

const MENU_ITEM_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    name: text(L.menuItemNameMax, { required: true, doc: 'What is on sale, e.g. "Ale (mug)" or "Room for the night".' }),
    kind: { kind: 'enum', values: MENU_ITEM_KINDS, default: 'other', doc: 'good, service, room, meal or other.' },
    priceText: text(L.menuPriceMax, {
      price: true,
      doc: 'The price as printed: amounts such as "5 gp" or "3 sp 2 cp" (units pp, gp, sp, cp), optionally followed by "per night" or "/ day", or "free". Your own homebrew price: the app never checks it against a rulebook.',
    }),
    catalogRef: CATALOG_REF_SPEC,
    description: text(L.menuDescriptionMax, { doc: 'A short note about the line.' }),
    limitedStock: { kind: 'boolean', doc: 'True when only a few are for sale.' },
  },
};

const MENU_SECTION_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    name: text(L.menuSectionNameMax, { doc: 'Heading of the section, e.g. "Drinks" or "Rooms".' }),
    items: { kind: 'array', item: MENU_ITEM_SPEC, max: L.menuItemsPerSectionMax, required: true },
  },
};

const MENU_SPEC: ObjectSpec = {
  kind: 'object',
  doc: `Version 1.1. A price menu of an inn, a shop or any other place: sections of items. At most ${L.menuItemsMax} items in all.`,
  fields: {
    title: text(L.menuTitleMax, { doc: 'Heading, e.g. "Tonight\'s menu". Menu when absent.' }),
    tier: { kind: 'enum', values: MENU_TIERS, doc: 'Which of the catalog\'s three printed prices a catalogRef shows: cheap, normal or expensive. normal when absent.' },
    sections: { kind: 'array', item: MENU_SECTION_SPEC, max: L.menuSectionsMax, required: true },
  },
};

/** Version 1.1: who an entry is for. No default is written, so a version 1 pack reads back unchanged; absent means `dm`. */
const VISIBILITY_SPEC: EnumSpec = {
  kind: 'enum',
  values: VISIBILITIES,
  doc: 'Version 1.1. dm (DM only; the default when absent) or players (the players may see it). Put DM secrets only in description with visibility dm.',
}

const playerTextSpec = (what: string): StringSpec =>
  text(L.playerTextMax, {
    multiline: true,
    links: true,
    doc: `Version 1.1. What the players may be told about ${what}: plain text with no DM secrets (the app copies it for the players as it stands). Write it for anything the players may see; keep secrets in description.`,
  });

const THREAD_LINK_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    threadId: { ...ref(['threads'], 'Id of a thread in this pack.'), required: true },
    note: text(L.threadLinkNoteMax, { doc: 'How this entry touches the thread, in a sentence.' }),
    effect: text(L.threadEffectMax, { doc: 'What happens here as the thread changes, e.g. "the chapel window cracks when this reaches Dead".' }),
  },
};

const threadLinks = (what: string): ArraySpec => ({
  kind: 'array',
  item: THREAD_LINK_SPEC,
  max: L.threadLinksMax,
  doc: `Version 1.1. Story threads ${what} touches: a secret, an ember, a countdown. Each link may carry a note and an effect. Thread links are for the DM and never part of the player version.`,
});

const PRESENCE_SPEC: ObjectSpec = {
  kind: 'object',
  fields: {
    placeId: { ...ref(['places'], 'Id of the place where the faction is present.'), required: true },
    kind: {
      kind: 'enum',
      values: PRESENCE_KINDS,
      default: 'other',
      doc: `How the faction is there: ${PRESENCE_KINDS.map((k) => `${k} (${PRESENCE_KIND_INFO[k].description})`).join(' ')}`,
    },
    note: text(L.presenceNoteMax, { doc: 'Says more, e.g. "recruits from the docks".' }),
    npcId: ref(['npcs'], "Id of the NPC who is the faction's agent, mole or head at this place."),
  },
};

const placeIdsField = (what: string): RefArraySpec => ({
  kind: 'refArray',
  targets: ['places'],
  maxItems: L.placeIdsMax,
  doc: `Version 1.1. Further places where ${what}, after placeId (which stays the first place). Use it when it spans several places.`,
});

const timingField = (what: string): StringSpec => text(L.timingMax, { doc: `Version 1.1. When ${what}, as free text, e.g. "night 2" or "after the harvest festival".` });
export const ENTITY_SPECS: Record<PackEntityKind, ObjectSpec> = {
  places: {
    kind: 'object',
    doc: `A place of any size: ${PACK_PLACE_KINDS.join(', ')}.`,
    fields: {
      id: idField,
      name: title('Place name.'),
      kind: {
        kind: 'enum',
        values: PACK_PLACE_KINDS,
        default: 'other',
        aliases: PLACE_KIND_ALIASES,
        doc: 'Kind of place. Version 1 packs wrote "kingdom", which is still accepted and means "realm".',
      },
      parentId: ref(['places'], 'Id of the place that contains this one.'),
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
      tags: {
        kind: 'stringArray',
        maxItems: L.tagsMax,
        maxLength: L.tagMax,
        style: 'tag',
        doc: 'Version 1.1. Short labels such as "smith", "ford" or "thin place". Lower-cased and de-duplicated.',
      },
      aliases: {
        kind: 'stringArray',
        maxItems: L.aliasesMax,
        maxLength: L.aliasMax,
        style: 'name',
        doc: 'Version 1.1. Old or other names of the place. A later import treats a match on an alias as the same place.',
      },
      mobile: { kind: 'boolean', doc: 'Version 1.1. True for a place that moves or comes and goes, such as a camp or a ship.' },
      availability: text(L.availabilityMax, { doc: 'Version 1.1. When or where a mobile place can be found, e.g. "appears from day 2".' }),
      roomTemplate: ROOM_TEMPLATE_SPEC,
      menu: MENU_SPEC,
      tableIds: {
        kind: 'refArray',
        targets: ['tables'],
        maxItems: L.tableIdsMax,
        doc: 'Version 1.1. Ids of random tables (for example rumours) listed on this place, each with a Roll button. A table can instead name the place with its own placeId.',
      },
      visibility: VISIBILITY_SPEC,
      playerText: playerTextSpec('the place'),
      threadLinks: threadLinks('the place'),
    },
  },
  npcs: {
    kind: 'object',
    doc: 'A non-player character. Give statBlockRef or statBlock, or neither (the app suggests a stat block).',
    fields: {
      id: idField,
      name: title('NPC name.'),
      role: text(L.roleMax, { doc: 'Job or role, e.g. "Innkeeper" or "Guard captain".' }),
      placeId: ref(
        ['places'],
        'Id of the place where the NPC is found. Counts as one membership with role "other" unless memberships names the same place. Use memberships when the NPC belongs to several places.',
      ),
      memberships: {
        kind: 'array',
        item: MEMBERSHIP_SPEC,
        max: L.membershipsMax,
        doc: 'Version 1.1. The places the NPC belongs to, each with a role and an optional "when". Shown on the place as "People here".',
      },
      aliases: {
        kind: 'stringArray',
        maxItems: L.aliasesMax,
        maxLength: L.aliasMax,
        style: 'name',
        doc: 'Version 1.1. Old or other names of the NPC. A later import treats a match on an alias as the same NPC.',
      },
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
      statBlockRef: STAT_BLOCK_REF_SPEC,
      statBlock: STAT_BLOCK_SPEC,
      visibility: VISIBILITY_SPEC,
      playerText: playerTextSpec('the NPC'),
      threadLinks: threadLinks('the NPC'),
    },
    exclusive: ['statBlock', 'statBlockRef'],
  },
  encounters: {
    kind: 'object',
    doc: 'A prepared fight.',
    fields: {
      id: idField,
      name: title('Encounter name.'),
      placeId: ref(['places'], 'Id of the place where the encounter happens.'),
      notes: text(L.encounterNotesMax, { multiline: true, doc: 'Plain text notes for the DM.' }),
      combatants: {
        kind: 'array',
        item: COMBATANT_SPEC,
        max: L.combatantGroupsMax,
        doc: `Groups of creatures. Each group has exactly one of ref, monsterId or statBlock. At most ${L.combatantsMax} creatures in total.`,
      },
      placeIds: placeIdsField('the encounter can happen'),
      timing: timingField('the encounter happens'),
      threadLinks: threadLinks('the encounter'),
      visibility: VISIBILITY_SPEC,
    },
  },
  quests: {
    kind: 'object',
    fields: {
      id: idField,
      name: title('Quest name.'),
      status: { kind: 'enum', values: QUEST_STATUSES, default: 'open' },
      giverNpcId: ref(['npcs'], 'Id of the NPC who gives the quest.'),
      placeId: ref(['places'], 'Id of the place the quest is about.'),
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
      placeIds: placeIdsField('the quest is about'),
      timing: timingField('the quest happens'),
      visibility: VISIBILITY_SPEC,
      playerText: playerTextSpec('the quest'),
      threadLinks: threadLinks('the quest'),
    },
  },
  factions: {
    kind: 'object',
    fields: {
      id: idField,
      name: title('Faction name.'),
      leaderNpcId: ref(['npcs'], 'Id of the NPC who leads the faction.'),
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
      presence: {
        kind: 'array',
        item: PRESENCE_SPEC,
        max: L.presenceMax,
        doc: 'Version 1.1. Where the faction is present: headquarters, chapter house, agent, mole, territory or other, each with a note and optionally the NPC who is the agent.',
      },
      visibility: VISIBILITY_SPEC,
      playerText: playerTextSpec('the faction'),
      threadLinks: threadLinks('the faction'),
    },
  },
  sessions: {
    kind: 'object',
    fields: {
      id: idField,
      name: title('Session title.'),
      sessionNumber: int(1, L.sessionNumberMax),
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
    },
  },
  notes: {
    kind: 'object',
    fields: {
      id: idField,
      name: title('Note title.'),
      description: body('Plain text. Use [[id:other-id]] to link to another entity in the pack.'),
      visibility: VISIBILITY_SPEC,
    },
  },
  monsters: {
    kind: 'object',
    doc: 'A custom monster (a stat block with an id). Encounters point at it with monsterId.',
    fields: { id: idField, ...statBlockFields(true) },
  },
  tables: {
    kind: 'object',
    doc: 'A random table. mode "list" picks by weight; mode "die" rolls a die with `sides` sides and every roll needs a row.',
    fields: {
      id: idField,
      name: text(L.tableNameMax, { required: true, title: true }),
      mode: { kind: 'enum', values: TABLE_MODES, required: true },
      sides: int(L.tableSidesMin, L.tableSidesMax, { doc: 'Die tables only.' }),
      rows: { kind: 'array', item: TABLE_ROW_SPEC, max: L.tableRowsMax, required: true },
      placeId: ref(['places'], 'Version 1.1. Id of the place the table belongs to (rumours heard at an inn). Shown on the place with a Roll button.'),
    },
  },
  threads: {
    kind: 'object',
    doc: 'Version 1.1. A story thread: a secret, an ember, a countdown, a rumour. It has ordered states and one current state; places, NPCs, encounters, quests, factions and routes link to it with threadLinks. Model campaign-wide clocks and secrets as threads.',
    fields: {
      id: idField,
      name: title('Thread name.'),
      kind: text(L.threadKindMax, { doc: 'A free label such as secret, ember, clock, countdown, rumour or mystery. thread when absent.' }),
      description: text(L.threadDescriptionMax, { multiline: true, links: true, doc: 'What the thread is, for the DM.' }),
      states: {
        kind: 'stringArray',
        maxItems: L.threadStatesMax,
        maxLength: L.threadStateMax,
        style: 'name',
        doc: `Ordered state names, 2 to ${L.threadStatesMax}, e.g. ["Lit", "Failing", "Dead"] for an ember or ["Hidden", "Hinted", "Found"] for a secret. ["Open", "Resolved"] when absent.`,
      },
      currentState: text(L.threadStateMax, { doc: 'One of states. The first state when absent.' }),
      dmOnly: { kind: 'boolean', doc: "True (the default) when the thread is the DM's secret. Threads are never part of the player version." },
    },
  },
  routes: {
    kind: 'object',
    doc: 'Version 1.1. A road between two places, shown on both places as a simple list (not a map).',
    fields: {
      id: idField,
      fromId: { ...ref(['places'], 'Id of the place at one end.'), required: true },
      toId: { ...ref(['places'], 'Id of the place at the other end.'), required: true },
      name: text(L.routeNameMax, { doc: 'The road name, e.g. "The Salt Road".' }),
      travelTime: text(L.travelTimeMax, { allowNumber: true, doc: 'Free text such as "1 day on foot".' }),
      travelDays: int(0, L.travelDaysMax, { doc: 'Optional whole days of travel.' }),
      terrain: text(L.terrainMax, { doc: 'Free text such as "marsh and causeway".' }),
      notes: text(L.routeNotesMax, { multiline: true, links: true, doc: 'Plain text notes for the DM.' }),
      threadLinks: threadLinks('the route'),
    },
  },
};

/** The document-level fields (everything but the entity lists). */
export const PACK_HEADER_SPEC: ObjectSpec = {
  kind: 'object',
  ignore: ['$schema', ...ENTITY_KINDS],
  fields: {
    format: { kind: 'enum', values: [PACK_FORMAT], required: true },
    version: int(1, 1_000_000, { required: true }),
    title: text(L.packTitleMax, { title: true, doc: 'Name of this pack, e.g. "Saltmarsh: arrival".' }),
    campaign: text(L.packTitleMax, { title: true, doc: 'Campaign name (informational).' }),
    description: text(L.packDescriptionMax, { multiline: true, doc: 'What the pack contains.' }),
    generator: text(L.generatorMax, { doc: 'Who or what wrote the pack, e.g. "Claude".' }),
  },
};

// ------------------------------------------------------------- sanitising

type Rec = Record<string, unknown>;
interface RefUse {
  path: string;
  value: string;
  targets: readonly PackEntityKind[];
}
interface LinkUse {
  path: string;
  text: string;
}
interface Ctx {
  issues: PackIssue[];
  refs: RefUse[];
  links: LinkUse[];
}

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const sub = (path: string, key: string): string => (path === '' ? key : `${path}.${key}`);

function add(ctx: Ctx, severity: PackIssue['severity'], path: string, message: string): void {
  ctx.issues.push({ severity, path, message });
}

/** Plain text only: no HTML tags, no control characters, normalised line endings. */
function cleanText(input: string, multiline: boolean, title: boolean): string {
  const t0 = input.replace(/\r\n?/g, '\n');
  // Control characters go first so they cannot split a tag name and hide it from the tag regexes.
  let t = '';
  for (const ch of t0) {
    const c = ch.codePointAt(0) ?? 0;
    if (c === 9 || c === 10) t += ch;
    else if (c < 32 || (c >= 127 && c <= 159)) continue;
    else t += ch;
  }
  // Repeat until stable: removing an inner tag can re-form an outer one (<scr<script>ipt>).
  for (let round = 0; round < 20; round++) {
    const before = t;
    t = t.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
    t = t.replace(/<!--[\s\S]*?-->/g, '');
    t = t.replace(/<\/?[a-z][^<>]*>/gi, '');
    if (t === before) break;
  }
  let out = t;
  if (!multiline || title) out = out.replace(/\s+/g, ' ');
  if (title) out = out.replace(/[[\]]/g, '');
  return out.trim();
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

function problem(ctx: Ctx, spec: FieldSpec, path: string, message: string): void {
  if (spec.required) add(ctx, 'error', path, message);
  else add(ctx, 'warning', path, `${message}; ignored`);
}

function canonical(values: readonly string[], v: string): string | undefined {
  const t = v.trim().toLowerCase();
  return values.find((x) => x.toLowerCase() === t);
}

function sanitizeField(spec: FieldSpec, value: unknown, path: string, ctx: Ctx): unknown {
  if (value === undefined || value === null) return undefined;
  switch (spec.kind) {
    case 'string': {
      let raw: string;
      if (typeof value === 'string') raw = value;
      else if (spec.allowNumber && typeof value === 'number' && Number.isFinite(value)) raw = String(value);
      else {
        problem(ctx, spec, path, 'must be text');
        return undefined;
      }
      const cleaned = cleanText(raw, spec.multiline === true, spec.title === true);
      if (cleaned === '') return undefined;
      let out = cleaned;
      if (out.length > spec.max) {
        add(ctx, 'warning', path, `is ${out.length} characters; truncated to ${spec.max}`);
        out = truncate(out, spec.max);
      }
      if (spec.price && !isPriceText(out)) {
        add(ctx, 'warning', path, `"${out}" is not a price such as "5 gp" or "3 sp 2 cp"; ignored`);
        return undefined;
      }
      if (spec.links) ctx.links.push({ path, text: out });
      return out;
    }
    case 'integer': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        problem(ctx, spec, path, 'must be a number');
        return undefined;
      }
      const rounded = Math.round(value);
      const clamped = Math.min(spec.max, Math.max(spec.min, rounded));
      if (clamped !== rounded) add(ctx, 'warning', path, `${value} is outside ${spec.min} to ${spec.max}; clamped to ${clamped}`);
      return clamped;
    }
    case 'enum': {
      let c = typeof value === 'string' ? canonical(spec.values, value) : undefined;
      if (c === undefined && typeof value === 'string' && spec.aliases !== undefined) {
        const t = value.trim().toLowerCase();
        const key = Object.keys(spec.aliases).find((a) => a.toLowerCase() === t);
        if (key !== undefined) c = spec.aliases[key];
      }
      if (c === undefined) {
        problem(ctx, spec, path, `must be one of: ${spec.values.join(', ')}`);
        return undefined;
      }
      return c;
    }
    case 'boolean': {
      if (typeof value !== 'boolean') {
        problem(ctx, spec, path, 'must be true or false');
        return undefined;
      }
      return value;
    }
    case 'stringArray': {
      if (!Array.isArray(value)) {
        problem(ctx, spec, path, 'must be a list of text');
        return undefined;
      }
      const out: string[] = [];
      const seen = new Set<string>();
      value.forEach((v, i) => {
        const p = `${path}[${i}]`;
        if (typeof v !== 'string') {
          add(ctx, 'warning', p, 'must be text; ignored');
          return;
        }
        let s = cleanText(v, false, true);
        if (spec.style === 'tag') s = normaliseTag(s);
        if (s === '') return;
        if (s.length > spec.maxLength) {
          add(ctx, 'warning', p, `is ${s.length} characters; truncated to ${spec.maxLength}`);
          s = truncate(s, spec.maxLength);
        }
        const key = s.toLowerCase();
        if (seen.has(key)) return;
        if (out.length >= spec.maxItems) {
          add(ctx, 'warning', p, `the list holds at most ${spec.maxItems} items; ignored`);
          return;
        }
        seen.add(key);
        out.push(s);
      });
      return out.length > 0 ? out : undefined;
    }
    case 'id': {
      if (typeof value !== 'string' || !PACK_ID_RE.test(value)) {
        problem(ctx, spec, path, `must be an id matching ${ID_PATTERN}`);
        return undefined;
      }
      return value;
    }
    case 'ref': {
      if (typeof value !== 'string') {
        problem(ctx, spec, path, 'must be an id (text)');
        return undefined;
      }
      const id = truncate(cleanText(value, false, false), L.idMax);
      if (id === '') return undefined;
      ctx.refs.push({ path, value: id, targets: spec.targets });
      return id;
    }
    case 'refArray': {
      if (!Array.isArray(value)) {
        problem(ctx, spec, path, 'must be a list of ids');
        return undefined;
      }
      const out: string[] = [];
      value.forEach((v, i) => {
        const p = `${path}[${i}]`;
        if (typeof v !== 'string') {
          add(ctx, 'warning', p, 'must be an id (text); ignored');
          return;
        }
        const id = truncate(cleanText(v, false, false), L.idMax);
        if (id === '' || out.includes(id)) return;
        if (out.length >= spec.maxItems) {
          add(ctx, 'warning', p, `the list holds at most ${spec.maxItems} ids; ignored`);
          return;
        }
        out.push(id);
        ctx.refs.push({ path: p, value: id, targets: spec.targets });
      });
      return out.length > 0 ? out : undefined;
    }
    case 'enumArray': {
      if (!Array.isArray(value)) {
        problem(ctx, spec, path, 'must be a list');
        return undefined;
      }
      const out: string[] = [];
      value.forEach((v, i) => {
        const c = typeof v === 'string' ? canonical(spec.values, v) : undefined;
        if (c === undefined) add(ctx, 'warning', `${path}[${i}]`, `must be one of: ${spec.values.join(', ')}; ignored`);
        else if (!out.includes(c)) out.push(c);
      });
      return out;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        problem(ctx, spec, path, 'must be a list');
        return undefined;
      }
      if (value.length > spec.max) add(ctx, 'warning', path, `has ${value.length} items; only the first ${spec.max} are kept`);
      const out: unknown[] = [];
      value.slice(0, spec.max).forEach((item, i) => {
        const p = `${path}[${i}]`;
        if (!isRec(item)) {
          add(ctx, 'error', p, 'must be an object; dropped');
          return;
        }
        const r = sanitizeObject(spec.item, item, p, ctx);
        if (r === undefined) add(ctx, 'error', p, 'dropped');
        else out.push(r);
      });
      return out;
    }
    case 'object': {
      if (!isRec(value)) {
        problem(ctx, spec, path, 'must be an object');
        return undefined;
      }
      return sanitizeObject(spec, value, path, ctx);
    }
  }
}

/** Reads only the keys the spec names. Returns undefined when a required field is missing or unusable. */
function sanitizeObject(spec: ObjectSpec, raw: Rec, path: string, ctx: Ctx): Rec | undefined {
  const out: Rec = {};
  let failed = false;
  for (const key of Object.keys(raw)) {
    if (has(spec.fields, key) || spec.ignore?.includes(key)) continue;
    add(ctx, 'warning', sub(path, key), 'unknown field; ignored');
  }
  for (const [key, fspec] of Object.entries(spec.fields)) {
    const v = has(raw, key) ? raw[key] : undefined;
    const p = sub(path, key);
    const before = ctx.issues.length;
    const r = sanitizeField(fspec, v, p, ctx);
    if (r !== undefined) out[key] = r;
    else if (fspec.required) {
      failed = true;
      if (ctx.issues.length === before) add(ctx, 'error', p, 'is required');
    } else if ('default' in fspec && fspec.default !== undefined) out[key] = fspec.default;
  }
  if (spec.exclusive) {
    const present = spec.exclusive.filter((k) => out[k] !== undefined);
    if (present.length > 1) {
      add(ctx, 'warning', path, `has both ${present.join(' and ')}; only ${present[0]} is used`);
      for (const k of present.slice(1)) delete out[k];
    } else if (present.length === 0 && spec.exclusiveRequired) {
      add(ctx, 'error', path, `needs one of: ${spec.exclusive.join(', ')}`);
      failed = true;
    }
  }
  if (spec.atLeastOne && !spec.atLeastOne.some((k) => out[k] !== undefined)) {
    add(ctx, 'error', path, `needs one of: ${spec.atLeastOne.join(', ')}`);
    failed = true;
  }
  return failed ? undefined : out;
}

// ------------------------------------------------------------ validation

const ID_LINK_RE = /\[\[id:([^\]\n]*)\]\]/g;

/** The ids named by `[[id:x]]` links in a text, in order, trimmed. */
export function extractIdLinks(textValue: string): string[] {
  return [...textValue.matchAll(ID_LINK_RE)].map((m) => (m[1] ?? '').trim());
}

/** Validates and sanitises a parsed pack. Invalid entities are dropped with an error issue; the rest are kept. */
export function validatePack(raw: unknown): PackValidation {
  if (!isRec(raw)) return { ok: false, error: 'Not a campaign pack: the document must be a JSON object.' };
  if (raw.format !== PACK_FORMAT) {
    return { ok: false, error: `Not a campaign pack: "format" must be "${PACK_FORMAT}".` };
  }
  const v = raw.version;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 1) {
    return { ok: false, error: 'Not a campaign pack: "version" must be a number such as 1 or 1.1.' };
  }
  if (!PACK_SUPPORTED_VERSIONS.includes(v)) {
    return {
      ok: false,
      error: `This pack uses format version ${v}; this app reads version ${PACK_SUPPORTED_VERSIONS.join(', ')}.`,
    };
  }
  const ctx: Ctx = { issues: [], refs: [], links: [] };
  const header = sanitizeObject(PACK_HEADER_SPEC, raw, '', ctx) ?? {};

  const kinds = new Map<string, { kind: PackEntityKind; at: string }>();
  const lists: Record<PackEntityKind, Rec[]> = {
    places: [],
    npcs: [],
    encounters: [],
    quests: [],
    factions: [],
    sessions: [],
    notes: [],
    monsters: [],
    tables: [],
    threads: [],
    routes: [],
  };
  let seen = 0;
  for (const kind of ENTITY_KINDS) {
    const list = has(raw, kind) ? raw[kind] : undefined;
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) {
      add(ctx, 'error', kind, 'must be a list; ignored');
      continue;
    }
    list.forEach((item, i) => {
      const path = `${kind}[${i}]`;
      seen += 1;
      if (seen > L.maxEntities) {
        add(ctx, 'error', path, `the pack has more than ${L.maxEntities} entities; dropped`);
        return;
      }
      if (!isRec(item)) {
        add(ctx, 'error', path, 'must be an object; dropped');
        return;
      }
      const refMark = ctx.refs.length;
      const linkMark = ctx.links.length;
      const drop = (): void => {
        ctx.refs.length = refMark;
        ctx.links.length = linkMark;
      };
      const entity = sanitizeObject(ENTITY_SPECS[kind], item, path, ctx);
      if (entity === undefined) {
        add(ctx, 'error', path, 'dropped');
        drop();
        return;
      }
      const problems = entityProblems(kind, entity, path, ctx);
      if (problems !== undefined) {
        add(ctx, 'error', path, problems);
        drop();
        return;
      }
      const id = String(entity.id);
      const first = kinds.get(id);
      if (first !== undefined) {
        add(ctx, 'error', `${path}.id`, `duplicate id "${id}" (first used by ${first.at}); dropped`);
        drop();
        return;
      }
      kinds.set(id, { kind, at: path });
      lists[kind].push(entity);
    });
  }

  for (const r of ctx.refs) {
    const target = kinds.get(r.value);
    if (target === undefined) {
      add(ctx, 'warning', r.path, `"${r.value}" is not an id in this pack; kept as plain text`);
    } else if (!r.targets.includes(target.kind)) {
      add(ctx, 'warning', r.path, `"${r.value}" is in ${target.kind}, expected ${r.targets.join(' or ')}; kept as plain text`);
    }
  }
  for (const l of ctx.links) {
    for (const id of extractIdLinks(l.text)) {
      if (!kinds.has(id)) add(ctx, 'warning', l.path, `link [[id:${id}]] does not match any id in this pack`);
    }
  }

  const pack = {
    ...header,
    format: PACK_FORMAT,
    version: v,
    title: typeof header.title === 'string' ? header.title : '',
    ...lists,
  } as unknown as PackFile;
  return { ok: true, pack, issues: ctx.issues };
}

/**
 * Group 4 checks that need more than one field: one link per thread, no repeated presence, further places without the
 * first place or repeats, and a thread's states and current state.
 */
function tidyGroup4(kind: PackEntityKind, e: Rec, path: string, ctx: Ctx): void {
  if (Array.isArray(e.threadLinks)) {
    const seen = new Set<string>();
    const kept = (e.threadLinks as PackThreadLink[]).filter((l) => {
      if (seen.has(l.threadId)) {
        add(ctx, 'warning', `${path}.threadLinks`, `links to "${l.threadId}" twice; the first link is used`);
        return false;
      }
      seen.add(l.threadId);
      return true;
    });
    if (kept.length > 0) e.threadLinks = kept;
    else delete e.threadLinks;
  }
  if (kind === 'factions' && Array.isArray(e.presence)) {
    const seen = new Set<string>();
    const kept = (e.presence as PackPresence[]).filter((p) => {
      const key = `${p.placeId}\u0000${p.kind}\u0000${p.npcId ?? ''}\u0000${p.note ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (kept.length > 0) e.presence = kept;
    else delete e.presence;
  }
  if ((kind === 'quests' || kind === 'encounters') && Array.isArray(e.placeIds)) {
    const kept = (e.placeIds as string[]).filter((id) => id !== e.placeId);
    if (kept.length > 0) e.placeIds = kept;
    else delete e.placeIds;
  }
  if (kind === 'threads') {
    const given = Array.isArray(e.states) ? (e.states as string[]) : undefined;
    let states: string[] = [...DEFAULT_THREAD_STATES];
    if (given !== undefined && given.length >= THREAD_LIMITS.statesMin) states = given;
    else if (given !== undefined) add(ctx, 'warning', `${path}.states`, `needs at least ${THREAD_LIMITS.statesMin} different states; ${DEFAULT_THREAD_STATES.join(' and ')} are used`);
    e.states = states;
    if (e.kind === undefined) e.kind = 'thread';
    if (typeof e.currentState === 'string') {
      const match = states.find((s) => s.toLowerCase() === (e.currentState as string).toLowerCase());
      if (match === undefined) {
        add(ctx, 'warning', `${path}.currentState`, `"${e.currentState}" is not one of the states (${states.join(', ')}); "${states[0]}" is used`);
        e.currentState = states[0];
      } else e.currentState = match;
    } else e.currentState = states[0];
  }
}
/** Checks that need more than one field. Returns an error message to drop the entity, or undefined. */
function entityProblems(kind: PackEntityKind, e: Rec, path: string, ctx: Ctx): string | undefined {
  tidyGroup4(kind, e, path, ctx);
  if (kind === 'routes' && e.fromId === e.toId) return 'starts and ends at the same place; dropped';
  if (kind === 'places' && isRec(e.roomTemplate) && Object.keys(e.roomTemplate).length === 0) delete e.roomTemplate;
  if (kind === 'places' && e.menu !== undefined) tidyMenu(e, path, ctx);
  if (kind === 'npcs' && Array.isArray(e.memberships)) {
    // The same place and role twice is one membership; none left means no field.
    const seen = new Set<string>();
    const kept = (e.memberships as PackMembership[]).filter((m) => {
      const key = `${m.placeId}\u0000${m.role}\u0000${m.roleLabel ?? ''}\u0000${m.when ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (kept.length > 0) e.memberships = kept;
    else delete e.memberships;
  }
  if (kind === 'encounters') {
    const groups = (e.combatants ?? []) as PackCombatant[];
    e.combatants = groups;
    let total = 0;
    for (const g of groups) total += g.count;
    if (total > L.combatantsMax) return `has ${total} creatures; an encounter holds at most ${L.combatantsMax}; dropped`;
  }
  if (kind === 'tables') {
    const t = e as unknown as PackTable;
    const rows = t.rows.map((r) => (t.mode === 'die' ? { text: r.text, from: r.from, to: r.to } : { text: r.text, weight: r.weight }));
    const clean: PackTable = { id: t.id, name: t.name, mode: t.mode, rows: rows.map((r) => stripUndefined(r)) as PackTableRow[] };
    if (t.mode === 'die' && t.sides !== undefined) clean.sides = t.sides;
    const problems = validateTable(clean as DmTable);
    if (problems.length > 0) return `${problems.join(' ')} Dropped.`;
    e.rows = clean.rows;
    if (t.mode === 'list') delete e.sides;
  }
  return undefined;
}

/**
 * Checks of a place's menu that need more than one field: sections without items go, a catalog reference that matches
 * no catalog item is dropped (the line stays, with its own price if it has one), and at most `menuItemsMax` lines are kept.
 */
function tidyMenu(place: Rec, path: string, ctx: Ctx): void {
  const menu = place.menu as { sections: { name?: string; items: { catalogRef?: DmCatalogRef }[] }[] };
  let room: number = L.menuItemsMax;
  const sections: typeof menu.sections = [];
  menu.sections.forEach((section, si) => {
    const items = section.items.slice(0, Math.max(0, room));
    if (items.length < section.items.length) add(ctx, 'warning', `${path}.menu.sections[${si}]`, `the menu holds at most ${L.menuItemsMax} items in all; the rest are ignored`);
    items.forEach((item, ii) => {
      if (item.catalogRef === undefined) return;
      const found = resolveCatalogRef(item.catalogRef);
      const p = `${path}.menu.sections[${si}].items[${ii}].catalogRef`;
      if (!found.ok) {
        add(ctx, 'warning', p, `${found.reason}; the reference is ignored`);
        delete item.catalogRef;
      } else if (found.ambiguous) {
        add(ctx, 'warning', p, `the name is in several catalog shops; "${found.item.shop}" is used. Add "shop" or use "id" to be exact`);
      }
    });
    room -= items.length;
    if (items.length > 0) sections.push({ ...section, items });
  });
  if (sections.length === 0) {
    add(ctx, 'warning', `${path}.menu`, 'has no items; ignored');
    delete place.menu;
  } else {
    place.menu = { ...menu, sections };
  }
}

function stripUndefined<T extends object>(o: T): T {
  const out: Rec = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
}

// ---------------------------------------------------------- text and JSON

export type PackTextResult = { ok: true; text: string } | { ok: false; error: string };

function sizeError(n: number): string {
  return `The pack is ${n.toLocaleString('en-US')} characters; the limit is ${L.maxChars.toLocaleString('en-US')} (2 MB).`;
}

/** From the first `{`, the text up to its matching `}` (string-aware). Unbalanced input returns the rest. */
function firstBalancedObject(s: string): string | null {
  const start = s.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return s.slice(start);
}

/**
 * Finds the pack JSON in whatever was pasted or read: a bare object, a fenced ```json block, or an object
 * with chat prose before and after it. Strips a BOM.
 */
export function extractPackText(input: string): PackTextResult {
  if (input.length > L.maxChars) return { ok: false, error: sizeError(input.length) };
  const t = input.replace(/^\uFEFF/, '').trim();
  if (t === '') return { ok: false, error: 'Nothing to import: the text is empty.' };
  const fence = /```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;
  for (const m of t.matchAll(fence)) {
    const inner = m[1] ?? '';
    if (inner.includes('{')) {
      const found = firstBalancedObject(inner);
      if (found !== null) return { ok: true, text: found };
    }
  }
  const found = firstBalancedObject(t);
  if (found === null) return { ok: false, error: 'No JSON object found: the pack must start with "{".' };
  return { ok: true, text: found };
}

class JsonErr {
  readonly at: number;
  constructor(at: number) {
    this.at = at;
  }
}

/** Index of the first syntax error in JSON text, or -1. Used for the line hint, as engines word errors differently. */
function findJsonError(t: string): number {
  let i = 0;
  const bad = (): never => {
    throw new JsonErr(i);
  };
  const ws = (): void => {
    while (i < t.length && (t[i] === ' ' || t[i] === '\t' || t[i] === '\n' || t[i] === '\r')) i++;
  };
  const str = (): void => {
    i++;
    for (;;) {
      if (i >= t.length) bad();
      const c = t[i] ?? '';
      if (c === '"') {
        i++;
        return;
      }
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c < ' ') bad();
      i++;
    }
  };
  const lit = (w: string): void => {
    if (t.startsWith(w, i)) i += w.length;
    else bad();
  };
  const numRe = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const num = (): void => {
    numRe.lastIndex = i;
    const m = numRe.exec(t);
    if (!m) bad();
    else i += m[0].length;
  };
  const val = (depth: number): void => {
    ws();
    if (depth > 500) bad();
    const c = t[i];
    if (c === '{') {
      i++;
      ws();
      if (t[i] === '}') {
        i++;
        return;
      }
      for (;;) {
        ws();
        if (t[i] !== '"') bad();
        str();
        ws();
        if (t[i] !== ':') bad();
        i++;
        val(depth + 1);
        ws();
        if (t[i] === ',') {
          i++;
          continue;
        }
        if (t[i] === '}') {
          i++;
          return;
        }
        bad();
      }
    } else if (c === '[') {
      i++;
      ws();
      if (t[i] === ']') {
        i++;
        return;
      }
      for (;;) {
        val(depth + 1);
        ws();
        if (t[i] === ',') {
          i++;
          continue;
        }
        if (t[i] === ']') {
          i++;
          return;
        }
        bad();
      }
    } else if (c === '"') str();
    else if (c === 't') lit('true');
    else if (c === 'f') lit('false');
    else if (c === 'n') lit('null');
    else num();
  };
  try {
    val(0);
    ws();
    if (i < t.length) bad();
    return -1;
  } catch (e) {
    if (e instanceof JsonErr) return e.at;
    throw e;
  }
}

export type PackParseResult = { ok: true; value: unknown } | { ok: false; error: string };

/** JSON.parse with a size check and an error message that names the line and column. */
export function parsePackJson(textValue: string): PackParseResult {
  if (textValue.length > L.maxChars) return { ok: false, error: sizeError(textValue.length) };
  try {
    return { ok: true, value: JSON.parse(textValue) as unknown };
  } catch (e) {
    const reason = e instanceof Error ? e.message.split('\n')[0] ?? 'syntax error' : 'syntax error';
    const at = findJsonError(textValue);
    if (at < 0) return { ok: false, error: `Invalid JSON: ${reason}` };
    const before = textValue.slice(0, at);
    const line = before.split('\n').length;
    const column = at - (before.lastIndexOf('\n') + 1) + 1;
    const lineText = (textValue.split('\n')[line - 1] ?? '').trim().slice(0, 60);
    return {
      ok: false,
      error: `Invalid JSON at line ${line}, column ${column}${lineText === '' ? '' : ` (near "${lineText}")`}: ${reason}`,
    };
  }
}

export type PackReadResult = { ok: false; error: string } | { ok: true; pack: PackFile; issues: PackIssue[] };

/** Extract, parse and validate in one step: what the import dialog calls with pasted text or a file's text. */
export function readPack(input: string): PackReadResult {
  const extracted = extractPackText(input);
  if (!extracted.ok) return extracted;
  const parsed = parsePackJson(extracted.text);
  if (!parsed.ok) return parsed;
  return validatePack(parsed.value);
}

/** Total entities in a validated pack. */
export function packEntityCount(pack: PackFile): number {
  return ENTITY_KINDS.reduce((n, k) => n + pack[k].length, 0);
}
