/**
 * Defensive reading of stored or imported DM data. Anything wrong-typed is
 * dropped or coerced, and every imported character is re-validated through the
 * same path a share link takes, so stat calculations never see a bad shape.
 */
import type {
  DmAward,
  DmAwardSource,
  DmBastion,
  DmCalendar,
  DmCampaign,
  DmCampaignExt,
  DmClock,
  DmClockLogEntry,
  DmChase,
  DmChaseParticipant,
  DmCombatAbility,
  DmCombatCondition,
  DmCombatEffect,
  DmCombatant,
  DmCustomItem,
  DmHandout,
  DmCustomMonster,
  DmData,
  DmEncounter,
  DmImportMark,
  DmCatalogRef,
  DmMembership,
  DmMenu,
  DmMenuItem,
  DmMenuSection,
  DmRoomTemplate,
  DmItemLedgerEntry,
  DmItemRarity,
  DmWishListEntry,
  DmLoyaltyLogEntry,
  DmLoyaltyRecord,
  DmManualStats,
  DmMonsterEntry,
  DmNote,
  DmOptionalRules,
  DmRenownRecord,
  DmSessionZero,
  DmTable,
  DmTableRow,
  DmPartyMember,
  DmPlayLogEntry,
  DmPlayRef,
  DmPlayState,
  DmPresence,
  DmRoute,
  DmThread,
  DmThreadLink,
  DmThreadLogEntry,
} from '../types/dm';
import { CONDITIONS } from '../data/conditions';
import { customIdOfKey, LIBRARY_KEY_MAX, MAX_COMBATANTS, MAX_LOG_LINES } from './dm-encounter';
import { clampManualStats, DEFAULT_MANUAL_STATS, emptyDmData } from './dm-campaign';
import { ABILITY_KEYS, blankCustomMonster } from './dm-library';
import { MAX_BODY, MAX_NOTES, MAX_TITLE, NOTE_KINDS, QUEST_STATUSES } from './dm-journal';
import { MENU_ITEM_KINDS, MENU_LIMITS, MENU_TIERS, isPriceText } from './dm-menu';
import { PLAYER_TEXT_MAX } from './dm-visibility';
import { MEMBERSHIP_ROLES, normaliseTag, PACK_LIMITS, PLACE_KINDS } from './dm-pack';
import { cleanLabel, MAX_AWARDS, MAX_LABEL, validateAward } from './dm-awards';
import { validateSharedPayload } from './share-validate';
import { RULE_INFO } from './dm-rules';
import { MAX_TABLE_NAME, MAX_TABLE_ROWS, MAX_TABLE_ROW_TEXT, MAX_TABLE_SIDES, MAX_TABLE_WEIGHT, MAX_TABLES } from './dm-tables';
import {
  MAX_BASTIONS,
  MAX_BASTION_DEFENDERS,
  MAX_BASTION_HIRELINGS,
  MAX_BASTION_NAME,
} from './dm-bastion';
import { sanitizeBastionFacilities, sanitizeBastionLog } from './bastion-sanitize';
import { MAX_ITEM_NAME, MAX_LEDGER, MAX_WISH_LIST } from './dm-magic-economy';
import { MAX_CUSTOM_ITEMS, normalizeCustomItem } from './dm-custom-codes';
import { MAX_HANDOUTS, normalizeHandout } from './dm-handouts';
import { PLAY_LIMITS } from './dm-play';
import { cleanStates, PRESENCE_KINDS, THREAD_LIMITS, validState } from './dm-threads';
import { cleanCalendar, MAX_CALENDAR_MONTHS, MAX_CLOCK_DAY, MAX_CLOCK_LOG, MINUTES_PER_DAY } from './dm-clock';

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function sanitizeManual(raw: unknown): DmManualStats | undefined {
  if (!isRecord(raw)) return undefined;
  const d = DEFAULT_MANUAL_STATS;
  return clampManualStats({
    classLabel: str(raw.classLabel),
    level: num(raw.level, d.level),
    ac: num(raw.ac, d.ac),
    hpMax: num(raw.hpMax, d.hpMax),
    hpCurrent: num(raw.hpCurrent, d.hpCurrent),
    passivePerception: num(raw.passivePerception, d.passivePerception),
    passiveInsight: num(raw.passiveInsight, d.passiveInsight),
    passiveInvestigation: num(raw.passiveInvestigation, d.passiveInvestigation),
    spellSaveDc: raw.spellSaveDc === null || raw.spellSaveDc === undefined ? null : num(raw.spellSaveDc, 0),
    speed: num(raw.speed, d.speed),
    darkvisionFt: num(raw.darkvisionFt, 0),
    languages: strList(raw.languages),
    conditions: strList(raw.conditions),
  });
}

function sanitizeMember(raw: unknown): DmPartyMember | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const base = {
    id,
    name: str(raw.name, 'Unnamed member').slice(0, 80) || 'Unnamed member',
    addedAt: num(raw.addedAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
  if (raw.source === 'imported') {
    const validated = validateSharedPayload(JSON.stringify(raw.character ?? null));
    if (!validated.ok) return undefined;
    return { ...base, source: 'imported', character: validated.character };
  }
  if (raw.source === 'manual') {
    const manual = sanitizeManual(raw.manual);
    return manual ? { ...base, source: 'manual', manual } : undefined;
  }
  return undefined;
}

function int(v: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(num(v, fallback))));
}

const CONDITION_IDS = new Set<string>(CONDITIONS.map((c) => c.id).filter((id) => id !== 'exhaustion'));

const LIBRARY_KEY_RE = /^(npc|creature|monster-manual|custom):\S/;

const MAX_ABILITIES = 20;
const MAX_CHASE_PARTICIPANTS = 30;
const MAX_EFFECTS = 20;
function sanitizeAbilities(v: unknown): DmCombatAbility[] {
  const out: DmCombatAbility[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (!isRecord(x) || out.length >= MAX_ABILITIES) continue;
    const id = str(x.id).slice(0, 40);
    const name = str(x.name).slice(0, 80);
    if (id === '' || name === '' || out.some((o) => o.id === id)) continue;
    if (x.kind === 'recharge') {
      const min = int(x.rechargeMin, 6, 1, 6);
      const text = str(x.rechargeText).slice(0, 8);
      out.push({
        id,
        name,
        kind: 'recharge',
        max: 1,
        used: 0,
        rechargeText: text === '' ? `${min}-6` : text,
        rechargeMin: min,
        ...(x.available === false ? { available: false } : {}),
      });
    } else if (x.kind === 'uses') {
      const max = int(x.max, 1, 1, 99);
      const lair = typeof x.maxLair === 'number' && Number.isFinite(x.maxLair) ? int(x.maxLair, max, 1, 99) : undefined;
      out.push({
        id,
        name,
        kind: 'uses',
        max,
        used: int(x.used, 0, 0, lair !== undefined ? Math.max(max, lair) : max),
        ...(lair !== undefined ? { maxLair: lair } : {}),
      });
    }
  }
  return out;
}
function sanitizeEffects(v: unknown): DmCombatEffect[] {
  const out: DmCombatEffect[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (!isRecord(x) || out.length >= MAX_EFFECTS) continue;
    const id = str(x.id).slice(0, 40);
    const label = str(x.label).trim().slice(0, 60);
    if (id === '' || label === '' || out.some((o) => o.id === id)) continue;
    const rounds = typeof x.rounds === 'number' && Number.isInteger(x.rounds) && x.rounds >= 1 ? Math.min(x.rounds, 99999) : undefined;
    out.push(rounds === undefined ? { id, label } : { id, label, rounds });
  }
  return out;
}
function sanitizeChase(raw: unknown): DmChase | undefined {
  if (!isRecord(raw)) return undefined;
  const participants: DmChaseParticipant[] = [];
  for (const x of Array.isArray(raw.participants) ? raw.participants : []) {
    if (!isRecord(x) || participants.length >= MAX_CHASE_PARTICIPANTS) continue;
    const id = str(x.id).slice(0, 100);
    if (id === '' || participants.some((p) => p.id === id)) continue;
    participants.push({
      id,
      name: str(x.name, 'Creature').slice(0, 60) || 'Creature',
      role: x.role === 'quarry' ? 'quarry' : 'pursuer',
      conMod: typeof x.conMod === 'number' && Number.isFinite(x.conMod) ? int(x.conMod, 0, -5, 20) : null,
      dashes: int(x.dashes, 0, 0, 99),
      ...(typeof x.passivePerception === 'number' && Number.isFinite(x.passivePerception)
        ? { passivePerception: int(x.passivePerception, 10, 0, 60) }
        : {}),
      ...(typeof x.distance === 'number' && Number.isFinite(x.distance) ? { distance: int(x.distance, 0, 0, 100000) } : {}),
    });
  }
  const comp = isRecord(raw.lastComplication) ? raw.lastComplication : undefined;
  return {
    kind: raw.kind === 'wilderness' ? 'wilderness' : 'urban',
    round: int(raw.round, 1, 1, 999),
    participants,
    ...(comp && typeof comp.text === 'string' && comp.text !== ''
      ? { lastComplication: { roll: int(comp.roll, 1, 1, 12), text: comp.text.slice(0, 600) } }
      : {}),
  };
}function sanitizeCombatant(raw: unknown): DmCombatant | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '' || !isRecord(raw.hp)) return undefined;
  const max = int(raw.hp.max, 1, 1, 99999);
  const hp = int(raw.hp.hp, max, 0, max);
  const saves = isRecord(raw.hp.deathSaves) ? raw.hp.deathSaves : {};
  const conditions: DmCombatCondition[] = (Array.isArray(raw.conditions) ? raw.conditions : []).flatMap((x) => {
    if (!isRecord(x) || typeof x.id !== 'string' || !CONDITION_IDS.has(x.id)) return [];
    const rounds = typeof x.rounds === 'number' && Number.isInteger(x.rounds) && x.rounds >= 1 ? Math.min(x.rounds, 99999) : undefined;
    const cond = { id: x.id as DmCombatCondition['id'] };
    return [rounds === undefined ? cond : { ...cond, rounds }];
  });
  const conc = isRecord(raw.concentration) ? raw.concentration : {};
  const out: DmCombatant = {
    id,
    name: str(raw.name, 'Creature').slice(0, 60) || 'Creature',
    kind: raw.kind === 'pc' ? 'pc' : 'monster',
    sourceLabel: str(raw.sourceLabel).slice(0, 120),
    ac: int(raw.ac, 10, 0, 99),
    hp: {
      max,
      hp,
      temp: int(raw.hp.temp, 0, 0, 99999),
      deathSaves: { successes: int(saves.successes, 0, 0, 3), failures: int(saves.failures, 0, 0, 3) },
      stable: raw.hp.stable === true,
      dead: raw.hp.dead === true,
    },
    initiative: raw.initiative === null || raw.initiative === undefined ? null : int(raw.initiative, 0, -20, 60),
    initiativeMod: int(raw.initiativeMod, 0, -20, 40),
    surprised: raw.surprised === true,
    resistances: str(raw.resistances).slice(0, 200),
    vulnerabilities: str(raw.vulnerabilities).slice(0, 200),
    immunities: str(raw.immunities).slice(0, 200),
    conditions,
    concentration: { active: conc.active === true, label: str(conc.label).slice(0, 60) },
    concentrationDcs: (Array.isArray(raw.concentrationDcs) ? raw.concentrationDcs : [])
      .filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
      .map((x) => int(x, 10, 1, 30))
      .slice(0, 20),
    diesLikeCharacter: raw.diesLikeCharacter === true,
    notes: str(raw.notes).slice(0, 1000),
  };
  if (isRecord(raw.legendary)) {
    const max = int(raw.legendary.max, 0, 0, 20);
    if (max > 0) out.legendary = { max, used: int(raw.legendary.used, 0, 0, max) };
  }
  if (out.legendary && isRecord(raw.legendaryLair)) {
    const normal = int(raw.legendaryLair.normal, 0, 0, 20);
    const inLair = int(raw.legendaryLair.inLair, 0, 0, 20);
    if (normal > 0 && inLair > 0 && normal !== inLair) {
      const active = raw.legendaryLair.active === true;
      out.legendaryLair = { normal, inLair, active };
      // Keep the live maximum consistent with the toggle.
      const max = active ? inLair : normal;
      out.legendary = { max, used: Math.min(out.legendary.used, max) };
    }
  }
  const abilities = sanitizeAbilities(raw.abilities);
  if (abilities.length > 0) out.abilities = abilities;
  const effects = sanitizeEffects(raw.effects);
  if (effects.length > 0) out.effects = effects;
  if (raw.reactionUsed === true) out.reactionUsed = true;
  if (raw.hiddenFromDisplay === true) out.hiddenFromDisplay = true;
  if (raw.inLair === true) out.inLair = true;
  if (typeof raw.ongoing === 'string' && raw.ongoing.trim() !== '') out.ongoing = raw.ongoing.trim().slice(0, 120);
  if (typeof raw.actsAfterId === 'string' && raw.actsAfterId !== '') out.actsAfterId = raw.actsAfterId.slice(0, 100);
  const lair = (Array.isArray(raw.lairUsed) ? raw.lairUsed : [])
    .filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 40)
    .slice(0, 40);
  if (lair.length > 0) out.lairUsed = [...new Set(lair)].sort((x, y) => x - y);  const key = typeof raw.libraryKey === 'string' ? raw.libraryKey.trim() : '';
  if (key.length <= LIBRARY_KEY_MAX && LIBRARY_KEY_RE.test(key)) out.libraryKey = key;
  if (typeof raw.npcNoteId === 'string' && raw.npcNoteId !== '') out.npcNoteId = raw.npcNoteId.slice(0, 100);
  if (typeof raw.memberId === 'string') out.memberId = raw.memberId;
  if (typeof raw.groupId === 'string') out.groupId = raw.groupId;
  if (typeof raw.cr === 'string' && raw.cr.trim() !== '') out.cr = raw.cr.trim().slice(0, 8);
  if (typeof raw.xp === 'number' && Number.isFinite(raw.xp)) out.xp = int(raw.xp, 0, 0, 1000000);
  if (typeof raw.xpCounts === 'boolean') out.xpCounts = raw.xpCounts;
  if (typeof raw.conSaveMod === 'number' && Number.isFinite(raw.conSaveMod)) out.conSaveMod = int(raw.conSaveMod, 0, -20, 40);
  return out;
}

const MAX_REF_ID = 100;

/** A link to another entry by id: kept only as a short non-empty string. */
function refId(v: unknown): string | undefined {
  return typeof v === 'string' && v !== '' && v.length <= MAX_REF_ID ? v : undefined;
}

/** The mark left by a campaign pack import (DM-IMPORT-FORMAT.md); absent or malformed marks are dropped. */
function sanitizeImportMark(raw: unknown): DmImportMark | undefined {
  if (!isRecord(raw)) return undefined;
  const packId = str(raw.packId).slice(0, 120);
  const entityId = str(raw.entityId).slice(0, 80);
  if (packId === '' || entityId === '') return undefined;
  const packTitle = str(raw.packTitle).slice(0, 100);
  return { packId, entityId, ...(packTitle !== '' ? { packTitle } : {}), importedAt: num(raw.importedAt, 0) };
}

function sanitizeEncounter(raw: unknown): DmEncounter | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const combatants = (Array.isArray(raw.combatants) ? raw.combatants : [])
    .map(sanitizeCombatant)
    .filter((c): c is DmCombatant => c !== undefined)
    .slice(0, MAX_COMBATANTS);
  const ids = new Set(combatants.map((c) => c.id));
  for (const c of combatants) {
    // An "acts after" link must point at another combatant of the same encounter.
    if (c.actsAfterId !== undefined && (c.actsAfterId === c.id || !ids.has(c.actsAfterId))) delete c.actsAfterId;
  }
  const status = raw.status === 'running' || raw.status === 'ended' ? raw.status : 'setup';
  const activeId = typeof raw.activeId === 'string' && combatants.some((c) => c.id === raw.activeId) ? raw.activeId : null;
  const chase = sanitizeChase(raw.chase);
  const placeId = refId(raw.placeId);
  const encounterNotes = str(raw.notes).slice(0, 4000);
  const encounterPlaceIds = sanitizePlaceIds(raw.placeIds, [placeId]);
  const encounterTiming = oneLine(raw.timing, THREAD_LIMITS.timingMax);
  const encounterLinks = sanitizeThreadLinks(raw.threadLinks);
  const imported = sanitizeImportMark(raw.imported);
  const used = new Set<string>();
  for (const c of combatants) {
    const customId = customIdOfKey(c.libraryKey);
    if (customId !== undefined) used.add(customId);
  }
  const snaps = Object.values(isRecord(raw.customMonsterSnapshots) ? raw.customMonsterSnapshots : {})
    .map(sanitizeMonster)
    .filter((m): m is DmCustomMonster => m !== undefined && used.has(m.id))
    .slice(0, MAX_COMBATANTS);
  return {
    id,
    name: str(raw.name, 'Encounter').slice(0, 80) || 'Encounter',
    status,
    round: status === 'setup' ? 0 : int(raw.round, 1, 1, 9999),
    activeId: status === 'running' ? activeId : null,
    combatants,
    log: strList(raw.log).slice(-MAX_LOG_LINES),
    ...(snaps.length > 0 ? { customMonsterSnapshots: Object.fromEntries(snaps.map((m) => [m.id, m])) } : {}),
    ...(chase ? { chase } : {}),
    ...(placeId ? { placeId } : {}),
    ...(encounterNotes !== '' ? { notes: encounterNotes } : {}),
    ...(encounterPlaceIds.length > 0 ? { placeIds: encounterPlaceIds } : {}),
    ...(encounterTiming !== '' ? { timing: encounterTiming } : {}),
    ...(encounterLinks.length > 0 ? { threadLinks: encounterLinks } : {}),
    ...(raw.visibility === 'players' ? { visibility: 'players' as const } : {}),
    ...(imported ? { imported } : {}),
    ...(raw.awardMade === true ? { awardMade: true } : {}),
    ...(raw.treasureRolled === true ? { treasureRolled: true } : {}),
    ...(raw.summaryAdded === true ? { summaryAdded: true } : {}),
    ...(raw.partyUpdated === true ? { partyUpdated: true } : {}),
    ...(typeof raw.summaryNoteId === 'string' && raw.summaryNoteId !== '' ? { summaryNoteId: str(raw.summaryNoteId).slice(0, 100) } : {}),
    ...(typeof raw.summaryNoteTitle === 'string' && raw.summaryNoteTitle !== '' ? { summaryNoteTitle: str(raw.summaryNoteTitle).slice(0, 200) } : {}),
    ...(typeof raw.xpSharers === 'number' && Number.isInteger(raw.xpSharers) && raw.xpSharers >= 1 ? { xpSharers: Math.min(raw.xpSharers, 99) } : {}),
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}
function sanitizeEntries(v: unknown): DmMonsterEntry[] {
  return (Array.isArray(v) ? v : [])
    .flatMap((x) =>
      isRecord(x) && (typeof x.name === 'string' || typeof x.description === 'string')
        ? [{ name: str(x.name).slice(0, 80), description: str(x.description).slice(0, 2000) }]
        : [],
    )
    .slice(0, 40);
}

function sanitizeMonster(raw: unknown): DmCustomMonster | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const base = blankCustomMonster(id, num(raw.createdAt, 0));
  const scores = isRecord(raw.abilities) ? raw.abilities : {};
  const abilities = { ...base.abilities };
  for (const a of ABILITY_KEYS) abilities[a] = int(scores[a], 10, 1, 30);
  const saves = (Array.isArray(raw.saveProficiencies) ? raw.saveProficiencies : []).filter(
    (x): x is DmCustomMonster['saveProficiencies'][number] => typeof x === 'string' && (ABILITY_KEYS as readonly string[]).includes(x),
  );
  const text = (v: unknown, max: number) => str(v).slice(0, max);
  const imported = sanitizeImportMark(raw.imported);
  return {
    ...base,
    name: text(raw.name, 80).trim() || 'Monster',
    size: text(raw.size, 20) || base.size,
    creatureType: text(raw.creatureType, 40) || base.creatureType,
    alignment: text(raw.alignment, 40),
    cr: text(raw.cr, 8),
    ac: int(raw.ac, 10, 0, 40),
    hpMax: int(raw.hpMax, 1, 1, 9999),
    hpDice: text(raw.hpDice, 30),
    speed: text(raw.speed, 120),
    abilities,
    saveProficiencies: [...new Set(saves)],
    proficiencyBonus: int(raw.proficiencyBonus, 2, 0, 9),
    initiativeMod: int(raw.initiativeMod, 0, -10, 30),
    skills: text(raw.skills, 200),
    senses: text(raw.senses, 200),
    languages: text(raw.languages, 200),
    resistances: text(raw.resistances, 200),
    vulnerabilities: text(raw.vulnerabilities, 200),
    immunities: text(raw.immunities, 200),
    conditionImmunities: text(raw.conditionImmunities, 200),
    traits: sanitizeEntries(raw.traits),
    actions: sanitizeEntries(raw.actions),
    bonusActions: sanitizeEntries(raw.bonusActions),
    reactions: sanitizeEntries(raw.reactions),
    legendaryActions: sanitizeEntries(raw.legendaryActions),
    legendaryUses: int(raw.legendaryUses, 0, 0, 10),
    basedOn: text(raw.basedOn, 160),
    ...(imported ? { imported } : {}),
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}
const oneLine = (v: unknown, max: number): string => str(v).replace(/\s+/g, ' ').trim().slice(0, max);

/** A list of short strings: single-line, repeats dropped (case ignored), at most `maxItems`. `tag` also lower-cases them. */
function sanitizeStringList(v: unknown, maxItems: number, maxLength: number, tag: boolean): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of v) {
    if (typeof item !== 'string') continue;
    let s = oneLine(item.replace(/[[\]<>]/g, ' '), 1000);
    if (tag) s = normaliseTag(s);
    s = s.slice(0, maxLength).trim();
    if (s === '' || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeMemberships(v: unknown): DmMembership[] {
  if (!Array.isArray(v)) return [];
  const out: DmMembership[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const placeId = refId(item.placeId);
    if (placeId === undefined) continue;
    const role = MEMBERSHIP_ROLES.find((r) => r === item.role) ?? 'other';
    const roleLabel = oneLine(item.roleLabel, PACK_LIMITS.roleLabelMax);
    const when = oneLine(item.when, PACK_LIMITS.whenMax);
    out.push({ placeId, role, ...(roleLabel !== '' ? { roleLabel } : {}), ...(when !== '' ? { when } : {}) });
    if (out.length >= PACK_LIMITS.membershipsMax) break;
  }
  return out;
}

function sanitizeTableIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const id = refId(item);
    if (id !== undefined && !out.includes(id)) out.push(id);
    if (out.length >= PACK_LIMITS.tableIdsMax) break;
  }
  return out;
}

function sanitizeRoomTemplate(v: unknown): DmRoomTemplate | undefined {
  if (!isRecord(v)) return undefined;
  const out: DmRoomTemplate = {};
  for (const key of ['readAloud', 'dmReality', 'interactables', 'threats'] as const) {
    const s = str(v[key]).slice(0, PACK_LIMITS.roomFieldMax).trim();
    if (s !== '') out[key] = s;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeCatalogRef(v: unknown): DmCatalogRef | undefined {
  if (!isRecord(v)) return undefined;
  const id = oneLine(v.id, MENU_LIMITS.catalogTextMax);
  const shop = oneLine(v.shop, MENU_LIMITS.catalogTextMax);
  const name = oneLine(v.name, MENU_LIMITS.catalogTextMax);
  if (id === '' && name === '') return undefined;
  return { ...(id !== '' ? { id } : {}), ...(shop !== '' ? { shop } : {}), ...(name !== '' ? { name } : {}) };
}

function sanitizeMenuItem(raw: unknown): DmMenuItem | undefined {
  if (!isRecord(raw)) return undefined;
  const name = oneLine(raw.name, MENU_LIMITS.itemNameMax);
  if (name === '') return undefined;
  const kind = MENU_ITEM_KINDS.find((k) => k === raw.kind) ?? 'other';
  const price = oneLine(raw.priceText, MENU_LIMITS.priceMax);
  const catalogRef = sanitizeCatalogRef(raw.catalogRef);
  const description = oneLine(raw.description, MENU_LIMITS.descriptionMax);
  return {
    name,
    kind,
    ...(price !== '' && isPriceText(price) ? { priceText: price } : {}),
    ...(catalogRef ? { catalogRef } : {}),
    ...(description !== '' ? { description } : {}),
    ...(raw.limitedStock === true ? { limitedStock: true } : {}),
  };
}

/** A place's menu: text clamped and single-line, unknown kinds become "other", a price that is not a price is dropped, size caps applied. */
function sanitizeMenu(raw: unknown): DmMenu | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.sections)) return undefined;
  const sections: DmMenuSection[] = [];
  let room: number = MENU_LIMITS.itemsMax;
  for (const s of raw.sections) {
    if (!isRecord(s) || !Array.isArray(s.items) || sections.length >= MENU_LIMITS.sectionsMax || room <= 0) continue;
    const items = s.items
      .slice(0, MENU_LIMITS.itemsPerSectionMax)
      .map(sanitizeMenuItem)
      .filter((i): i is DmMenuItem => i !== undefined)
      .slice(0, room);
    if (items.length === 0) continue;
    room -= items.length;
    const name = oneLine(s.name, MENU_LIMITS.sectionNameMax);
    sections.push({ ...(name !== '' ? { name } : {}), items });
  }
  if (sections.length === 0) return undefined;
  const title = oneLine(raw.title, MENU_LIMITS.titleMax);
  const tier = MENU_TIERS.find((t) => t === raw.tier);
  return { ...(title !== '' ? { title } : {}), ...(tier ? { tier } : {}), sections };
}

/** Thread links: a known shape, text cut and on one line, one link per thread, at most THREAD_LIMITS.linksMax. */
function sanitizeThreadLinks(v: unknown): DmThreadLink[] {
  if (!Array.isArray(v)) return [];
  const out: DmThreadLink[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const threadId = refId(item.threadId);
    if (threadId === undefined || out.some((l) => l.threadId === threadId)) continue;
    const note = oneLine(item.note, THREAD_LIMITS.linkNoteMax);
    const effect = oneLine(item.effect, THREAD_LIMITS.effectMax);
    out.push({ threadId, ...(note !== '' ? { note } : {}), ...(effect !== '' ? { effect } : {}) });
    if (out.length >= THREAD_LIMITS.linksMax) break;
  }
  return out;
}

/** Faction presence: unknown kinds become "other"; an entry needs a place. */
function sanitizePresence(v: unknown): DmPresence[] {
  if (!Array.isArray(v)) return [];
  const out: DmPresence[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const placeId = refId(item.placeId);
    if (placeId === undefined) continue;
    const kind = PRESENCE_KINDS.find((k) => k === item.kind) ?? 'other';
    const note = oneLine(item.note, THREAD_LIMITS.presenceNoteMax);
    const npcId = refId(item.npcId);
    out.push({ placeId, kind, ...(note !== '' ? { note } : {}), ...(npcId ? { npcId } : {}) });
    if (out.length >= THREAD_LIMITS.presenceMax) break;
  }
  return out;
}

/** The further places of a quest or encounter: ids without repeats, none of `skip`, at most THREAD_LIMITS.placeIdsMax. */
function sanitizePlaceIds(v: unknown, skip: readonly (string | undefined)[]): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    const id = refId(item);
    if (id !== undefined && !out.includes(id) && !skip.includes(id)) out.push(id);
    if (out.length >= THREAD_LIMITS.placeIdsMax) break;
  }
  return out;
}

function sanitizeThread(raw: unknown): DmThread | undefined {
  if (!isRecord(raw)) return undefined;
  const id = refId(raw.id);
  if (id === undefined) return undefined;
  const states = cleanStates(strList(raw.states));
  const imported = sanitizeImportMark(raw.imported);
  const history: DmThreadLogEntry[] = (Array.isArray(raw.history) ? raw.history : [])
    .filter(isRecord)
    .map((e): DmThreadLogEntry => ({ at: num(e.at, 0), from: oneLine(e.from, THREAD_LIMITS.stateMax), to: oneLine(e.to, THREAD_LIMITS.stateMax) }))
    .filter((e) => e.from !== '' && e.to !== '')
    .slice(-THREAD_LIMITS.historyMax);
  return {
    id,
    name: oneLine(raw.name, MAX_TITLE) || 'Thread',
    kind: oneLine(raw.kind, THREAD_LIMITS.kindMax) || 'thread',
    description: str(raw.description).slice(0, THREAD_LIMITS.descriptionMax),
    states,
    currentState: validState(states, typeof raw.currentState === 'string' ? oneLine(raw.currentState, THREAD_LIMITS.stateMax) : undefined),
    // Only a literal false makes a thread public: anything else keeps it the DM's secret.
    dmOnly: raw.dmOnly !== false,
    ...(history.length > 0 ? { history } : {}),
    ...(imported ? { imported } : {}),
  };
}

function sanitizeThreads(raw: unknown): DmThread[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: DmThread[] = [];
  for (const x of raw) {
    const t = sanitizeThread(x);
    if (!t || seen.has(t.id) || out.length >= THREAD_LIMITS.threadsMax) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeRoute(raw: unknown): DmRoute | undefined {
  if (!isRecord(raw)) return undefined;
  const id = refId(raw.id);
  const fromId = refId(raw.fromId);
  const toId = refId(raw.toId);
  if (id === undefined || fromId === undefined || toId === undefined || fromId === toId) return undefined;
  const name = oneLine(raw.name, THREAD_LIMITS.routeNameMax);
  const travelTime = oneLine(raw.travelTime, THREAD_LIMITS.travelTimeMax);
  const terrain = oneLine(raw.terrain, THREAD_LIMITS.terrainMax);
  const notes = str(raw.notes).slice(0, THREAD_LIMITS.routeNotesMax).trim();
  const links = sanitizeThreadLinks(raw.threadLinks);
  const imported = sanitizeImportMark(raw.imported);
  return {
    id,
    fromId,
    toId,
    ...(name !== '' ? { name } : {}),
    ...(travelTime !== '' ? { travelTime } : {}),
    ...(typeof raw.travelDays === 'number' && Number.isFinite(raw.travelDays) ? { travelDays: int(raw.travelDays, 0, 0, THREAD_LIMITS.travelDaysMax) } : {}),
    ...(terrain !== '' ? { terrain } : {}),
    ...(notes !== '' ? { notes } : {}),
    ...(links.length > 0 ? { threadLinks: links } : {}),
    ...(imported ? { imported } : {}),
  };
}

function sanitizeRoutes(raw: unknown): DmRoute[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: DmRoute[] = [];
  for (const x of raw) {
    const r = sanitizeRoute(x);
    if (!r || seen.has(r.id) || out.length >= THREAD_LIMITS.routesMax) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out.length > 0 ? out : undefined;
}
function sanitizeNote(raw: unknown): DmNote | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const kind = NOTE_KINDS.find((k) => k === raw.kind) ?? 'note';
  const status = QUEST_STATUSES.find((s) => s === raw.status) ?? 'open';
  const placeKind = PLACE_KINDS.find((k) => k === raw.placeKind);
  const parentId = refId(raw.parentId);
  const placeId = refId(raw.placeId);
  const giverId = refId(raw.giverId);
  const leaderId = refId(raw.leaderId);
  const imported = sanitizeImportMark(raw.imported);
  const role = str(raw.role).trim().slice(0, 120);
  const tags = kind === 'location' ? sanitizeStringList(raw.tags, PACK_LIMITS.tagsMax, PACK_LIMITS.tagMax, true) : [];
  const aliases = kind === 'location' || kind === 'npc' ? sanitizeStringList(raw.aliases, PACK_LIMITS.aliasesMax, PACK_LIMITS.aliasMax, false) : [];
  const availability = kind === 'location' ? oneLine(raw.availability, PACK_LIMITS.availabilityMax) : '';
  const roomTemplate = kind === 'location' ? sanitizeRoomTemplate(raw.roomTemplate) : undefined;
  const memberships = kind === 'npc' ? sanitizeMemberships(raw.memberships).filter((m) => m.placeId !== id) : [];
  const menu = kind === 'location' ? sanitizeMenu(raw.menu) : undefined;
  const tableIds = kind === 'location' ? sanitizeTableIds(raw.tableIds) : [];
  // Version 1.1 (group 4): story thread links, faction presence, the further places and the timing of a quest.
  const threadLinks = kind === 'location' || kind === 'npc' || kind === 'quest' || kind === 'faction' ? sanitizeThreadLinks(raw.threadLinks) : [];
  const presence = kind === 'faction' ? sanitizePresence(raw.presence).filter((p) => p.placeId !== id) : [];
  const placeIds = kind === 'quest' ? sanitizePlaceIds(raw.placeIds, [id, placeId]) : [];
  const timing = kind === 'quest' ? oneLine(raw.timing, THREAD_LIMITS.timingMax) : '';
  // Version 1.1: visibility on every kind but sessions; player text on places, NPCs, quests and factions.
  const visibility = kind !== 'session' && raw.visibility === 'players' ? 'players' : undefined;
  const playerText = kind === 'location' || kind === 'npc' || kind === 'quest' || kind === 'faction' ? str(raw.playerText).slice(0, PLAYER_TEXT_MAX) : '';
  return {
    id,
    kind,
    title: str(raw.title).replace(/[[\]\n]/g, ' ').trim().slice(0, MAX_TITLE) || 'Untitled',
    body: str(raw.body).slice(0, MAX_BODY),
    status,
    sessionNumber: kind === 'session' ? int(raw.sessionNumber, 1, 1, 9999) : null,
    ...(kind === 'npc' && typeof raw.statBlockKey === 'string' && raw.statBlockKey.length <= LIBRARY_KEY_MAX && LIBRARY_KEY_RE.test(raw.statBlockKey)
      ? { statBlockKey: raw.statBlockKey }
      : {}),
    ...(kind === 'npc' && role !== '' ? { role } : {}),
    ...(kind === 'location' && placeKind ? { placeKind } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(aliases.length > 0 ? { aliases } : {}),
    ...(kind === 'location' && raw.mobile === true ? { mobile: true } : {}),
    ...(availability !== '' ? { availability } : {}),
    ...(roomTemplate ? { roomTemplate } : {}),
    ...(memberships.length > 0 ? { memberships } : {}),
    ...(menu ? { menu } : {}),
    ...(tableIds.length > 0 ? { tableIds } : {}),
    ...(threadLinks.length > 0 ? { threadLinks } : {}),
    ...(presence.length > 0 ? { presence } : {}),
    ...(placeIds.length > 0 ? { placeIds } : {}),
    ...(timing !== '' ? { timing } : {}),
    ...(visibility ? { visibility } : {}),
    ...(playerText.trim() !== '' ? { playerText } : {}),
    ...(parentId && parentId !== id ? { parentId } : {}),
    ...(placeId && placeId !== id ? { placeId } : {}),
    ...(kind === 'quest' && giverId ? { giverId } : {}),
    ...(kind === 'faction' && leaderId ? { leaderId } : {}),
    ...(imported ? { imported } : {}),
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}
const AWARD_SOURCES: readonly DmAwardSource[] = ['fight', 'major', 'minor', 'noncombat', 'manual', 'level'];

function sanitizeAward(raw: unknown): DmAward | undefined {
  if (!isRecord(raw)) return undefined;
  const source = AWARD_SOURCES.find((s) => s === raw.source);
  if (source === undefined || typeof raw.createdAt !== 'number' || !Number.isFinite(raw.createdAt)) return undefined;
  const checked = validateAward({
    t: 'award',
    k: raw.kind,
    n: raw.amount,
    i: raw.id,
    l: typeof raw.label === 'string' ? cleanLabel(raw.label).slice(0, MAX_LABEL) : '',
  });
  if (!checked.ok) return undefined;
  const { kind, amount, id, label } = checked.award;
  return { id, kind, amount, label, source, createdAt: raw.createdAt };
}

function sanitizeRules(raw: unknown): DmOptionalRules | undefined {
  if (!isRecord(raw)) return undefined;
  const rules: DmOptionalRules = {};
  // Only known rule ids, and only a literal `true` is kept: anything else means off.
  for (const r of RULE_INFO) if (raw[r.id] === true) rules[r.id] = true;
  return Object.keys(rules).length > 0 ? rules : undefined;
}
function sanitizeCalendar(raw: unknown): DmCalendar | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.months)) return undefined;
  return cleanCalendar({
    months: raw.months
      .slice(0, MAX_CALENDAR_MONTHS)
      .filter(isRecord)
      .map((m) => ({ name: str(m.name), days: num(m.days, 1) })),
    startYear: num(raw.startYear, 0),
    startMonth: num(raw.startMonth, 0),
    startDay: num(raw.startDay, 1),
  });
}
function sanitizeClockLog(raw: unknown): DmClockLogEntry[] {
  return (Array.isArray(raw) ? raw : []).filter(isRecord).map((e): DmClockLogEntry => {
    const entry: DmClockLogEntry = {
      at: num(e.at, 0),
      day: int(e.day, 0, 0, MAX_CLOCK_DAY),
      minutes: int(e.minutes, 0, 0, MINUTES_PER_DAY - 1),
      label: str(e.label).slice(0, 60),
    };
    if (typeof e.prevDay === 'number' && typeof e.prevMinutes === 'number') {
      entry.prevDay = int(e.prevDay, 0, 0, MAX_CLOCK_DAY);
      entry.prevMinutes = int(e.prevMinutes, 0, 0, MINUTES_PER_DAY - 1);
    }
    return entry;
  }).slice(-MAX_CLOCK_LOG);
}
function sanitizeClock(raw: unknown): DmClock | undefined {
  if (!isRecord(raw)) return undefined;
  const calendar = sanitizeCalendar(raw.calendar);
  return {
    day: int(raw.day, 0, 0, MAX_CLOCK_DAY),
    minutes: int(raw.minutes, 0, 0, MINUTES_PER_DAY - 1),
    lastBastionTurnDay: typeof raw.lastBastionTurnDay === 'number' ? int(raw.lastBastionTurnDay, 0, 0, MAX_CLOCK_DAY) : null,
    ...(calendar ? { calendar } : {}),
    log: sanitizeClockLog(raw.log),
  };
}
function sanitizeTableRow(raw: unknown, mode: 'list' | 'die', sides: number): DmTableRow | undefined {
  if (!isRecord(raw)) return undefined;
  const row: DmTableRow = { text: str(raw.text).slice(0, MAX_TABLE_ROW_TEXT) };
  if (mode === 'list') {
    if (typeof raw.weight === 'number') row.weight = int(raw.weight, 1, 1, MAX_TABLE_WEIGHT);
  } else {
    if (typeof raw.from === 'number') row.from = int(raw.from, 1, 1, sides);
    if (typeof raw.to === 'number') row.to = int(raw.to, 1, 1, sides);
  }
  return row;
}
function sanitizeTables(raw: unknown): DmTable[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const tables: DmTable[] = [];
  for (const t of raw.filter(isRecord)) {
    const id = str(t.id);
    if (id === '' || seen.has(id) || tables.length >= MAX_TABLES) continue;
    seen.add(id);
    const mode = t.mode === 'die' ? 'die' : 'list';
    const sides = int(t.sides, 20, 2, MAX_TABLE_SIDES);
    const rows = (Array.isArray(t.rows) ? t.rows : [])
      .slice(0, MAX_TABLE_ROWS)
      .map((r) => sanitizeTableRow(r, mode, sides))
      .filter((r): r is DmTableRow => r !== undefined);
    const imported = sanitizeImportMark(t.imported);
    const placeId = refId(t.placeId);
    tables.push({ id, name: str(t.name, 'Table').slice(0, MAX_TABLE_NAME) || 'Table', mode, ...(mode === 'die' ? { sides } : {}), rows, ...(placeId ? { placeId } : {}), ...(imported ? { imported } : {}) });
  }
  return tables.length > 0 ? tables : undefined;
}
const MAX_LOYALTY_RECORDS = 200;
const MAX_LOYALTY_LOG = 50;
const MAX_RENOWN_RECORDS = 200;

function sanitizeLoyaltyLog(raw: unknown): DmLoyaltyLogEntry[] {
  return (Array.isArray(raw) ? raw : [])
    .filter(isRecord)
    .map((e): DmLoyaltyLogEntry => ({ at: num(e.at, 0), label: str(e.label).slice(0, 120), score: int(e.score, 0, 0, 20) }))
    .slice(-MAX_LOYALTY_LOG);
}
function sanitizeLoyaltyRecord(raw: unknown): DmLoyaltyRecord | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  return {
    id,
    name: str(raw.name, 'NPC').slice(0, 80) || 'NPC',
    score: int(raw.score, 0, 0, 20),
    ...(typeof raw.noteId === 'string' && raw.noteId !== '' ? { noteId: raw.noteId.slice(0, 100) } : {}),
    log: sanitizeLoyaltyLog(raw.log),
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}
function sanitizeLoyaltyRecords(raw: unknown): DmLoyaltyRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: DmLoyaltyRecord[] = [];
  for (const x of raw) {
    const r = sanitizeLoyaltyRecord(x);
    if (!r || seen.has(r.id) || out.length >= MAX_LOYALTY_RECORDS) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out.length > 0 ? out : undefined;
}
function sanitizeRenownRecord(raw: unknown): DmRenownRecord | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  const factionId = str(raw.factionId);
  if (id === '' || factionId === '') return undefined;
  const scope = raw.scope === 'party' || typeof raw.scope === 'string' ? str(raw.scope, 'party').slice(0, 100) || 'party' : 'party';
  return { id, factionId, scope, score: Math.max(0, int(raw.score, 0, 0, 999999)), updatedAt: num(raw.updatedAt, 0) };
}
function sanitizeRenownRecords(raw: unknown): DmRenownRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: DmRenownRecord[] = [];
  for (const x of raw) {
    const r = sanitizeRenownRecord(x);
    if (!r || seen.has(r.id) || out.length >= MAX_RENOWN_RECORDS) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out.length > 0 ? out : undefined;
}
const MAX_SESSION_ZERO_FIELDS = 40;
const MAX_SESSION_ZERO_KEY = 60;
const MAX_SESSION_ZERO_VALUE = 4000;
function sanitizeSessionZero(raw: unknown): DmSessionZero | undefined {
  if (!isRecord(raw) || !isRecord(raw.fields)) return undefined;
  const fields: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw.fields)) {
    if (count >= MAX_SESSION_ZERO_FIELDS) break;
    const key = k.slice(0, MAX_SESSION_ZERO_KEY);
    if (key === '' || typeof v !== 'string') continue;
    fields[key] = v.slice(0, MAX_SESSION_ZERO_VALUE);
    count++;
  }
  return Object.keys(fields).length > 0 ? { fields } : undefined;
}

function sanitizeBastion(raw: unknown): DmBastion | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const facilities = sanitizeBastionFacilities(raw.facilities);

  const memberId = str(raw.memberId).slice(0, 100);
  return {
    id: id.slice(0, 100),
    name: str(raw.name, 'Bastion').slice(0, MAX_BASTION_NAME) || 'Bastion',
    ownerName: str(raw.ownerName).slice(0, MAX_BASTION_NAME),
    ...(memberId !== '' ? { memberId } : {}),
    level: int(raw.level, 5, 1, 20),
    defenders: int(raw.defenders, 0, 0, MAX_BASTION_DEFENDERS),
    hirelings: str(raw.hirelings).slice(0, MAX_BASTION_HIRELINGS),
    facilities,
    lastTurnDay: typeof raw.lastTurnDay === 'number' ? int(raw.lastTurnDay, 0, 0, MAX_CLOCK_DAY) : null,
    log: sanitizeBastionLog(raw.log),

    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}
function sanitizeBastions(raw: unknown): DmBastion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: DmBastion[] = [];
  for (const x of raw) {
    const b = sanitizeBastion(x);
    if (!b || seen.has(b.id) || out.length >= MAX_BASTIONS) continue;
    seen.add(b.id);
    out.push(b);
  }
  return out.length > 0 ? out : undefined;
}
const ITEM_RARITY_IDS: readonly DmItemRarity[] = ['common', 'uncommon', 'rare', 'veryRare', 'legendary', 'artifact'];
const itemRarity = (v: unknown): DmItemRarity | undefined => ITEM_RARITY_IDS.find((r) => r === v);
function sanitizeLedgerEntry(raw: unknown): DmItemLedgerEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id).slice(0, 100);
  const itemName = str(raw.itemName).replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_NAME);
  if (id === '' || itemName === '') return undefined;
  const rarity = itemRarity(raw.rarity);
  const via = raw.via === 'code' || raw.via === 'custom' ? raw.via : 'manual';
  return {
    id,
    itemName,
    ...(rarity ? { rarity } : {}),
    to: str(raw.to, 'party').slice(0, 100) || 'party',
    toName: str(raw.toName).slice(0, 80),
    tier: int(raw.tier, 1, 1, 4) as 1 | 2 | 3 | 4,
    via,
    at: num(raw.at, 0),
    ...(typeof raw.day === 'number' ? { day: int(raw.day, 0, 0, MAX_CLOCK_DAY) } : {}),
  };
}
function sanitizeWish(raw: unknown): DmWishListEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id).slice(0, 100);
  const itemName = str(raw.itemName).replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_NAME);
  if (id === '' || itemName === '') return undefined;
  const rarity = itemRarity(raw.rarity);
  return {
    id,
    who: str(raw.who, 'party').slice(0, 100) || 'party',
    whoName: str(raw.whoName).slice(0, 80),
    itemName,
    ...(rarity ? { rarity } : {}),
    ...(raw.got === true ? { got: true } : {}),
    createdAt: num(raw.createdAt, 0),
  };
}
function uniqueList<T extends { id: string }>(raw: unknown, fn: (x: unknown) => T | undefined, cap: number, keepLast: boolean): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of raw) {
    const v = fn(x);
    if (!v || seen.has(v.id)) continue;
    seen.add(v.id);
    out.push(v);
  }
  const capped = keepLast ? out.slice(-cap) : out.slice(0, cap);
  return capped.length > 0 ? capped : undefined;
}
function sanitizeHandout(raw: unknown): DmHandout | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id).slice(0, 100);
  if (id === '') return undefined;
  const checked = normalizeHandout(raw);
  if (!checked.ok) return undefined;
  return { id, ...checked.handout, createdAt: num(raw.createdAt, 0), updatedAt: num(raw.updatedAt, 0) };
}
function sanitizeCustomItem(raw: unknown): DmCustomItem | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id).slice(0, 100);
  if (id === '') return undefined;
  const checked = normalizeCustomItem(raw);
  if (!checked.ok) return undefined;
  return { ...checked.item, id, createdAt: num(raw.createdAt, 0), updatedAt: num(raw.updatedAt, 0) };
}
const PLAY_REF_TYPES: readonly string[] = ['note', 'encounter', 'thread', 'table'];
function sanitizePlayRefs(raw: unknown, cap: number): DmPlayRef[] {
  if (!Array.isArray(raw)) return [];
  const out: DmPlayRef[] = [];
  for (const x of raw) {
    if (!isRecord(x) || typeof x.type !== 'string' || !PLAY_REF_TYPES.includes(x.type)) continue;
    const id = refId(x.id);
    if (id === undefined || out.some((r) => r.type === x.type && r.id === id)) continue;
    out.push({ type: x.type as DmPlayRef['type'], id });
    if (out.length >= cap) break;
  }
  return out;
}
/** The Play page memory of a campaign. Dangling ids are kept: the Play page ignores what no longer exists. */
export function sanitizePlay(raw: unknown): DmPlayState | undefined {
  if (!isRecord(raw)) return undefined;
  const sceneId = refId(raw.sceneId);
  const history = (Array.isArray(raw.history) ? raw.history : []).flatMap((x) => { const id = refId(x); return id === undefined ? [] : [id]; }).slice(-PLAY_LIMITS.history);
  const pins = sanitizePlayRefs(raw.pins, PLAY_LIMITS.pins);
  const recents = sanitizePlayRefs(raw.recents, PLAY_LIMITS.recents);
  const log: DmPlayLogEntry[] = [];
  for (const x of Array.isArray(raw.log) ? raw.log : []) {
    if (!isRecord(x) || (x.kind !== 'scene' && x.kind !== 'card' && x.kind !== 'roll')) continue;
    const text = str(x.text).replace(/\s+/g, ' ').trim().slice(0, PLAY_LIMITS.logText);
    if (text === '') continue;
    log.push({ at: num(x.at, 0), kind: x.kind, text });
  }
  const kept = log.slice(-PLAY_LIMITS.log);
  const play: DmPlayState = {
    ...(sceneId !== undefined ? { sceneId } : {}),
    ...(history.length > 0 ? { history } : {}),
    ...(pins.length > 0 ? { pins } : {}),
    ...(recents.length > 0 ? { recents } : {}),
    ...(raw.logOn === true ? { logOn: true } : {}),
    ...(kept.length > 0 ? { log: kept } : {}),
  };
  return Object.keys(play).length > 0 ? play : undefined;
}
/** Per-campaign extras (optional rules, clock, loyalty, renown, Session Zero). Absent or junk input gives undefined, so an older save loads unchanged. */
export function sanitizeExt(raw: unknown): DmCampaignExt | undefined {
  if (!isRecord(raw)) return undefined;
  const rules = sanitizeRules(raw.rules);
  const clock = sanitizeClock(raw.clock);
  const tables = sanitizeTables(raw.tables);
  const loyalty = sanitizeLoyaltyRecords(raw.loyalty);
  const loyaltyMaxOverride = typeof raw.loyaltyMaxOverride === 'number' && Number.isFinite(raw.loyaltyMaxOverride)
    ? int(raw.loyaltyMaxOverride, 0, 0, 20)
    : undefined;
  const renown = sanitizeRenownRecords(raw.renown);
  const sessionZero = sanitizeSessionZero(raw.sessionZero);
  const bastions = sanitizeBastions(raw.bastions);
  const itemLedger = uniqueList(raw.itemLedger, sanitizeLedgerEntry, MAX_LEDGER, true);
  const wishList = uniqueList(raw.wishList, sanitizeWish, MAX_WISH_LIST, false);
  const handouts = uniqueList(raw.handouts, sanitizeHandout, MAX_HANDOUTS, false);
  const threads = sanitizeThreads(raw.threads);
  const routes = sanitizeRoutes(raw.routes);
  const play = sanitizePlay(raw.play);
  if (
    !rules && !clock && !tables && !loyalty && loyaltyMaxOverride === undefined && !renown && !sessionZero && !bastions &&
    !itemLedger && !wishList && !handouts && !threads && !routes && !play
  ) return undefined;
  return {
    ...(rules ? { rules } : {}),
    ...(clock ? { clock } : {}),
    ...(tables ? { tables } : {}),
    ...(loyalty ? { loyalty } : {}),
    ...(loyaltyMaxOverride !== undefined ? { loyaltyMaxOverride } : {}),
    ...(renown ? { renown } : {}),
    ...(sessionZero ? { sessionZero } : {}),
    ...(bastions ? { bastions } : {}),
    ...(itemLedger ? { itemLedger } : {}),
    ...(wishList ? { wishList } : {}),
    ...(handouts ? { handouts } : {}),
    ...(threads ? { threads } : {}),
    ...(routes ? { routes } : {}),
    ...(play ? { play } : {}),
  };
}function sanitizeCampaign(raw: unknown): DmCampaign | undefined {
  if (!isRecord(raw)) return undefined;
  const id = str(raw.id);
  if (id === '') return undefined;
  const party = (Array.isArray(raw.party) ? raw.party : [])
    .map(sanitizeMember)
    .filter((m): m is DmPartyMember => m !== undefined);
  const encounters = (Array.isArray(raw.encounters) ? raw.encounters : [])
    .map(sanitizeEncounter)
    .filter((e): e is DmEncounter => e !== undefined);
  const journal = (Array.isArray(raw.journal) ? raw.journal : [])
    .map(sanitizeNote)
    .filter((n): n is DmNote => n !== undefined)
    .slice(0, MAX_NOTES);
  const awards = (Array.isArray(raw.awards) ? raw.awards : [])
    .map(sanitizeAward)
    .filter((a): a is DmAward => a !== undefined)
    // A repeated ID would give duplicate React keys and two history rows for one code: keep the first.
    .filter(((seen: Set<string>) => (a: DmAward) => (seen.has(a.id) ? false : (seen.add(a.id), true)))(new Set<string>()))
    .slice(-MAX_AWARDS);
  const wantedEncounter = str(raw.activeEncounterId);
  const ext = sanitizeExt(raw.ext);
  return {
    id,
    name: str(raw.name, 'Campaign').slice(0, 80) || 'Campaign',
    notes: str(raw.notes).slice(0, 20000),
    party,
    encounters,
    journal,
    awards,
    ...(ext ? { ext } : {}),
    activeEncounterId: encounters.some((e) => e.id === wantedEncounter) ? wantedEncounter : null,
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
  };
}

/** Turn untrusted parsed JSON into valid DM data. Never throws. */
export function sanitizeDmData(raw: unknown): DmData {
  if (!isRecord(raw)) return emptyDmData();
  const campaigns = (Array.isArray(raw.campaigns) ? raw.campaigns : [])
    .map(sanitizeCampaign)
    .filter((c): c is DmCampaign => c !== undefined);
  const customMonsters = (Array.isArray(raw.customMonsters) ? raw.customMonsters : [])
    .map(sanitizeMonster)
    .filter((m): m is DmCustomMonster => m !== undefined)
    .slice(0, 500);
  const wanted = str(raw.activeCampaignId);
  const customItems = uniqueList(raw.customItems, sanitizeCustomItem, MAX_CUSTOM_ITEMS, false);
  return {
    v: 1,
    campaigns,
    customMonsters,
    ...(customItems ? { customItems } : {}),
    activeCampaignId: campaigns.some((c) => c.id === wanted) ? wanted : (campaigns[0]?.id ?? null),
  };
}

/** Parse a JSON string of DM data (a stored value or an imported file). */
export function parseDmData(json: string): { ok: true; data: DmData } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isRecord(raw) || !Array.isArray(raw.campaigns)) {
    return { ok: false, error: 'That file does not look like Dungeon Master data.' };
  }
  return { ok: true, data: sanitizeDmData(raw) };
}
