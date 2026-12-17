/**
 * Planning and applying a campaign pack import (DM-IMPORT-FORMAT.md). A pack is the DM's own material, so nothing in it is
 * checked against the books. The app only SELECTS existing blocks for it: a Library creature named by the pack, or, for an
 * NPC without a stat block, the existing NPC block that `suggestStatBlock` picks from the role (Monster Manual 2024
 * Appendix B). No stat number is ever created here.
 *
 * `planPackImport` reads the data and writes nothing. `applyPackPlan` is pure and all-or-nothing: it returns new data or an
 * error and never changes its input.
 */
import type {
  DmCombatant,
  DmCustomMonster,
  DmData,
  DmEncounter,
  DmImportMark,
  DmMembership,
  DmNote,
  DmNoteKind,
  DmPresence,
  DmRoomTemplate,
  DmRoute,
  DmTable,
  DmThread,
  DmThreadLink,
} from '../types/dm';
import { estimateDmStorage, STORAGE_BUDGET_BYTES, formatBytes, type StorageEstimate } from '../storage/dm-snapshots';
import { DM_DATA_KEY } from '../storage/dm-store';
import { createCampaign } from './dm-campaign';
import { addCombatants, createEncounter, makeCopies, saveEncounter } from './dm-encounter';
import { MAX_BODY, MAX_NOTES, nextSessionNumber, saveNote, uniqueTitle } from './dm-journal';
import {
  blankCustomMonster,
  builtInMonsters,
  combatantFromLibrary,
  filterMonsters,
  fromCustom,
  libraryMonsters,
  saveCustomMonster,
  type LibraryMonster,
} from './dm-library';
import { MAX_TABLES, saveTable } from './dm-tables';
import { cleanThread, DEFAULT_THREAD_STATES, saveRoute, saveThread, THREAD_LIMITS, threadsOf, routesOf } from './dm-threads';
import { describeSuggestion, suggestStatBlock } from './npc-stat-blocks';
import { PACK_LIMITS } from './dm-pack';
import type { PackFile, PackIssue, PackStatBlock, PackStatBlockRef, PackThreadLink } from './dm-pack';

export type PlanEntityType = 'place' | 'npc' | 'quest' | 'faction' | 'session' | 'note' | 'monster' | 'table' | 'encounter' | 'thread' | 'route';

/** Every entity type, journal types first (the order the plan lists them in). */
export const PLAN_ENTITY_TYPES: readonly PlanEntityType[] = [
  'place',
  'npc',
  'quest',
  'faction',
  'session',
  'note',
  'monster',
  'table',
  'encounter',
  'thread',
  'route',
];

export type PackImportAction = 'create' | 'overwrite' | 'skip' | 'keepBoth';
/** What the DM can choose for an entity that already exists. */
export type DuplicateChoice = 'skip' | 'overwrite' | 'keepBoth';

const JOURNAL_KIND: Partial<Record<PlanEntityType, DmNoteKind>> = {
  place: 'location',
  npc: 'npc',
  quest: 'quest',
  faction: 'faction',
  session: 'session',
  note: 'note',
};

const isJournalType = (t: PlanEntityType): boolean => JOURNAL_KIND[t] !== undefined;

/** How an NPC's stat block was settled. `suggested` is a selection made by the app (no numbers created). */
export interface PlanStatBlock {
  source: 'inline' | 'library' | 'suggested' | 'unresolved';
  /** Library key, for `library` and `suggested`. */
  key?: string;
  /** One line for the report. */
  label: string;
}

export interface PlanCombatant {
  label: string;
  count: number;
  /** `placeholder`: the creature could not be found, so an editable placeholder monster is made. */
  source: 'library' | 'monster' | 'inline' | 'placeholder';
  /** Library key for `library`. */
  key?: string;
  /** Pack monster id for `monster`. */
  monsterId?: string;
}

export interface PlanEntity {
  type: PlanEntityType;
  /** The entity's id inside the pack. */
  packId: string;
  /** Position in its pack array. */
  index: number;
  /** e.g. `npcs[3]`. */
  path: string;
  title: string;
  action: PackImportAction;
  /** Id of the existing entry with the same name (or earlier import mark). */
  duplicateOf?: string;
  duplicateTitle?: string;
  /** Set when the match was made through an alias rather than the name: the alias that matched. */
  duplicateVia?: string;
  /** The id used when the entity is created (or kept as a second copy). */
  newId: string;
  /** Set when the campaign has no room: the entity is not imported. */
  blocked: string | null;
  statBlock?: PlanStatBlock;
  combatants?: PlanCombatant[];
  issues: PackIssue[];
}

export interface PlanCapacity {
  journalUsed: number;
  journalMax: number;
  tablesUsed: number;
  tablesMax: number;
  threadsUsed: number;
  threadsMax: number;
  routesUsed: number;
  routesMax: number;
}

export interface PackPlan {
  pack: PackFile;
  /** Pack series key stored in every imported mark. */
  packKey: string;
  /** Target campaign, or null for a new campaign. */
  campaignId: string | null;
  /** Id of the campaign to create when `campaignId` is null. */
  newCampaignId: string | null;
  now: number;
  entities: PlanEntity[];
  counts: Record<PlanEntityType, number>;
  /** Validation issues from reading the pack (FEAT-001). Per-entity planning issues are on the entities. */
  issues: PackIssue[];
  capacity: PlanCapacity;
}

export interface PlanOptions {
  newId: () => string;
  now: number;
  /** Issues returned by `validatePack`/`readPack`, to carry into the report. */
  issues?: readonly PackIssue[];
}

// ----------------------------------------------------------------- helpers

function zeroCounts(): Record<PlanEntityType, number> {
  return { place: 0, npc: 0, quest: 0, faction: 0, session: 0, note: 0, monster: 0, table: 0, encounter: 0, thread: 0, route: 0 };
}

/** Case, spaces and punctuation folded away, so "Lord  Aldric!" and "lord aldric" match. */
export function foldName(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** The key of the pack series: the campaign name (or title) folded. A pack has no id of its own. */
export function packKeyOf(pack: Pick<PackFile, 'campaign' | 'title'>): string {
  const base = foldName(pack.campaign ?? '') || foldName(pack.title);
  return (base || 'pack').slice(0, 120);
}

function markOf(plan: Pick<PackPlan, 'packKey' | 'pack' | 'now'>, entityId: string): DmImportMark {
  return {
    packId: plan.packKey,
    entityId,
    ...(plan.pack.title !== '' ? { packTitle: plan.pack.title.slice(0, 100) } : {}),
    importedAt: plan.now,
  };
}

const hasMark = (m: DmImportMark | undefined, plan: Pick<PackPlan, 'packKey'>, entityId: string): boolean =>
  m !== undefined && m.packId === plan.packKey && m.entityId === entityId;

/** A name no other entry uses (compared folded), adding " (2)", " (3)" when needed. Registers the result. */
function uniqueName(taken: Set<string>, wanted: string, max: number): string {
  const base = wanted.trim().slice(0, max) || 'Untitled';
  let name = base;
  for (let n = 2; taken.has(foldName(name)) && n < 1000; n++) {
    const suffix = ` (${n})`;
    name = `${base.slice(0, max - suffix.length)}${suffix}`;
  }
  taken.add(foldName(name));
  return name;
}

const ORIGIN_RANK: Record<string, number> = { 'monster-manual': 0, npc: 1, creature: 2, custom: 3 };

interface LibraryIndex {
  byKey: Map<string, LibraryMonster>;
  byName: Map<string, LibraryMonster[]>;
  byFolded: Map<string, LibraryMonster[]>;
}

function indexLibrary(list: readonly LibraryMonster[]): LibraryIndex {
  const byKey = new Map<string, LibraryMonster>();
  const byName = new Map<string, LibraryMonster[]>();
  const byFolded = new Map<string, LibraryMonster[]>();
  const push = (map: Map<string, LibraryMonster[]>, k: string, m: LibraryMonster) => map.set(k, [...(map.get(k) ?? []), m]);
  for (const m of list) {
    byKey.set(m.key, m);
    push(byName, m.name.trim(), m);
    push(byFolded, foldName(m.name), m);
  }
  return { byKey, byName, byFolded };
}

const pickByRank = (list: LibraryMonster[]): LibraryMonster | undefined =>
  [...list].sort((a, b) => (ORIGIN_RANK[a.origin] ?? 9) - (ORIGIN_RANK[b.origin] ?? 9))[0];

/**
 * Find the Library creature a pack names: exact key, then exact printed name, then the one creature whose name matches
 * ignoring case and punctuation. Where several blocks share a name the Monster Manual creature wins.
 */
function resolveRef(ref: PackStatBlockRef, index: LibraryIndex): LibraryMonster | undefined {
  if (ref.key !== undefined) {
    const byKey = index.byKey.get(ref.key.trim());
    if (byKey) return byKey;
  }
  const name = (ref.name ?? '').trim();
  if (name === '') return undefined;
  const exact = index.byName.get(name);
  if (exact && exact.length > 0) return pickByRank(exact);
  const folded = index.byFolded.get(foldName(name));
  if (folded && folded.length > 0) return pickByRank(folded);
  return undefined;
}

/** A sentence naming the nearest Library names, for a warning about a name that was not found. */
function closestMatches(name: string, list: LibraryMonster[]): string {
  const words = name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3)
    .sort((a, b) => b.length - a.length);
  for (const q of [name.trim(), ...words]) {
    if (q === '') continue;
    const names = [...new Set(filterMonsters(list, { query: q }).map((m) => m.name))].slice(0, 3);
    if (names.length > 0) return `Closest Library names: ${names.map((n) => `"${n}"`).join(', ')}.`;
  }
  return 'No similar Library name was found.';
}

const refText = (ref: PackStatBlockRef): string => ref.name ?? ref.key ?? '';

// -------------------------------------------------------------------- plan

/**
 * Work out what importing the pack would do. Reads `data`, writes nothing. Entities that already exist (same type and
 * name, or imported from this pack series before) default to `skip`.
 */
export function planPackImport(data: DmData, campaignId: string | null, pack: PackFile, opts: PlanOptions): PackPlan {
  const campaign = campaignId === null ? undefined : data.campaigns.find((c) => c.id === campaignId);
  const journal = campaign?.journal ?? [];
  const tables = campaign?.ext?.tables ?? [];
  const encounters = campaign?.encounters ?? [];
  const threads = threadsOf(campaign);
  const routes = routesOf(campaign);
  const packKey = packKeyOf(pack);
  const shell = { packKey, pack, now: opts.now };
  const library = builtInMonsters();
  const index = indexLibrary(libraryMonsters(data));
  const monsterIds = new Set(pack.monsters.map((m) => m.id));
  const claimed = new Set<string>();

  const find = <T extends { id: string; imported?: DmImportMark }>(
    existing: readonly T[],
    nameOf: (x: T) => string,
    packId: string,
    name: string,
  ): T | undefined => {
    const folded = foldName(name);
    const free = existing.filter((x) => !claimed.has(x.id));
    const found = free.find((x) => hasMark(x.imported, shell, packId)) ?? free.find((x) => foldName(nameOf(x)) === folded);
    if (found) claimed.add(found.id);
    return found;
  };

  const entities: PlanEntity[] = [];
  const counts = zeroCounts();
  const add = (e: Omit<PlanEntity, 'action' | 'newId' | 'blocked' | 'issues'> & { issues?: PackIssue[] }) => {
    const action: PackImportAction = e.duplicateOf !== undefined ? 'skip' : 'create';
    entities.push({ ...e, action, newId: opts.newId(), blocked: null, issues: e.issues ?? [] });
    counts[e.type]++;
  };
  const journalDup = (type: PlanEntityType, packId: string, name: string, aliases: readonly string[] = []) => {
    const kind = JOURNAL_KIND[type];
    const sameKind = journal.filter((n) => n.kind === kind);
    let via: string | undefined;
    let found = find(sameKind, (n) => n.title, packId, name);
    if (!found) {
      // Version 1.1: an entry also matches an existing entry's alias, and the pack's aliases match an existing title or alias.
      const wanted = new Set([foldName(name), ...aliases.map(foldName)].filter((x) => x !== ''));
      const free = sameKind.filter((x) => !claimed.has(x.id));
      const hit = free.find((x) => (x.aliases ?? []).some((a) => wanted.has(foldName(a)))) ?? free.find((x) => wanted.has(foldName(x.title)));
      if (hit) {
        claimed.add(hit.id);
        found = hit;
        via = (hit.aliases ?? []).find((a) => wanted.has(foldName(a))) ?? aliases.find((a) => foldName(a) === foldName(hit.title));
      }
    }
    return found ? { duplicateOf: found.id, duplicateTitle: found.title, ...(via !== undefined ? { duplicateVia: via } : {}) } : {};
  };

  const planIssue = (severity: PackIssue['severity'], path: string, message: string): PackIssue => ({ severity, path, message });

  pack.places.forEach((p, i) => add({ type: 'place', packId: p.id, index: i, path: `places[${i}]`, title: p.name, ...journalDup('place', p.id, p.name, p.aliases) }));

  pack.npcs.forEach((n, i) => {
    const path = `npcs[${i}]`;
    const issues: PackIssue[] = [];
    let statBlock: PlanStatBlock;
    if (n.statBlock) {
      statBlock = { source: 'inline', label: 'Inline stat block (becomes an editable custom monster).' };
    } else if (n.statBlockRef) {
      const found = resolveRef(n.statBlockRef, index);
      if (found) {
        statBlock = { source: 'library', key: found.key, label: `Library stat block: ${found.name}.` };
      } else {
        statBlock = { source: 'unresolved', label: `Library creature "${refText(n.statBlockRef)}" was not found.` };
        issues.push(
          planIssue('warning', `${path}.statBlockRef`, `"${refText(n.statBlockRef)}" is not in the Library, so ${n.name} has no stat block. ${closestMatches(refText(n.statBlockRef), library)}`),
        );
      }
    } else {
      const s = suggestStatBlock({ role: n.role });
      statBlock = { source: 'suggested', key: s.key, label: describeSuggestion(s) };
    }
    add({ type: 'npc', packId: n.id, index: i, path, title: n.name, ...journalDup('npc', n.id, n.name, n.aliases), statBlock, issues });
  });

  pack.quests.forEach((q, i) => add({ type: 'quest', packId: q.id, index: i, path: `quests[${i}]`, title: q.name, ...journalDup('quest', q.id, q.name) }));
  pack.factions.forEach((f, i) => add({ type: 'faction', packId: f.id, index: i, path: `factions[${i}]`, title: f.name, ...journalDup('faction', f.id, f.name) }));
  pack.sessions.forEach((s, i) => add({ type: 'session', packId: s.id, index: i, path: `sessions[${i}]`, title: s.name, ...journalDup('session', s.id, s.name) }));
  pack.notes.forEach((n, i) => add({ type: 'note', packId: n.id, index: i, path: `notes[${i}]`, title: n.name, ...journalDup('note', n.id, n.name) }));

  pack.monsters.forEach((m, i) => {
    const found = find(data.customMonsters, (x) => x.name, m.id, m.name);
    add({ type: 'monster', packId: m.id, index: i, path: `monsters[${i}]`, title: m.name, ...(found ? { duplicateOf: found.id, duplicateTitle: found.name } : {}) });
  });

  pack.tables.forEach((t, i) => {
    const found = find(tables, (x) => x.name, t.id, t.name);
    add({ type: 'table', packId: t.id, index: i, path: `tables[${i}]`, title: t.name, ...(found ? { duplicateOf: found.id, duplicateTitle: found.name } : {}) });
  });

  pack.encounters.forEach((e, i) => {
    const path = `encounters[${i}]`;
    const issues: PackIssue[] = [];
    const combatants: PlanCombatant[] = e.combatants.map((c, j) => {
      const cp = `${path}.combatants[${j}]`;
      if (c.ref) {
        const label = c.name ?? refText(c.ref);
        const found = resolveRef(c.ref, index);
        if (found && combatantFromLibrary(found, 'probe') !== undefined) return { label, count: c.count, source: 'library', key: found.key };
        issues.push(
          planIssue(
            'warning',
            `${cp}.ref`,
            found
              ? `${found.name} has no fixed Armor Class or Hit Points, so a placeholder monster is made instead. Replace it.`
              : `"${refText(c.ref)}" is not in the Library, so a placeholder monster is made. Replace it. ${closestMatches(refText(c.ref), library)}`,
          ),
        );
        return { label, count: c.count, source: 'placeholder' };
      }
      if (c.monsterId !== undefined) {
        if (monsterIds.has(c.monsterId)) return { label: c.name ?? c.monsterId, count: c.count, source: 'monster', monsterId: c.monsterId };
        issues.push(planIssue('warning', `${cp}.monsterId`, `Monster "${c.monsterId}" is not in this pack, so a placeholder monster is made. Replace it.`));
        return { label: c.name ?? c.monsterId, count: c.count, source: 'placeholder' };
      }
      return { label: c.statBlock?.name ?? c.name ?? 'Creature', count: c.count, source: 'inline' };
    });
    const total = combatants.reduce((s, c) => s + c.count, 0);
    if (total > 60) issues.push(planIssue('warning', path, `The encounter has ${total} creatures; only the first 60 are added.`));
    const found = find(encounters, (x) => x.name, e.id, e.name);
    add({ type: 'encounter', packId: e.id, index: i, path, title: e.name, ...(found ? { duplicateOf: found.id, duplicateTitle: found.name } : {}), combatants, issues });
  });

  pack.threads.forEach((th, i) => {
    const found = find(threads, (x) => x.name, th.id, th.name);
    add({ type: 'thread', packId: th.id, index: i, path: `threads[${i}]`, title: th.name, ...(found ? { duplicateOf: found.id, duplicateTitle: found.name } : {}) });
  });

  // A route is the same as an existing one when it was imported from this pack before, or when it joins the same two
  // places (the pack's places matched to the existing places they duplicate) under the same road name.
  const existingPlace = new Map(entities.filter((e) => e.type === 'place' && e.duplicateOf !== undefined).map((e) => [e.packId, e.duplicateOf as string]));
  const pair = (a: string, b: string) => [a, b].sort().join('\u0000');
  pack.routes.forEach((r, i) => {
    const name = r.name ?? '';
    const fromId = existingPlace.get(r.fromId);
    const toId = existingPlace.get(r.toId);
    const free = routes.filter((x) => !claimed.has(x.id));
    const found =
      free.find((x) => hasMark(x.imported, shell, r.id)) ??
      (fromId !== undefined && toId !== undefined
        ? free.find((x) => pair(x.fromId, x.toId) === pair(fromId, toId) && foldName(x.name ?? '') === foldName(name))
        : undefined);
    if (found) claimed.add(found.id);
    const label = name !== '' ? name : `${pack.places.find((p) => p.id === r.fromId)?.name ?? r.fromId} to ${pack.places.find((p) => p.id === r.toId)?.name ?? r.toId}`;
    add({ type: 'route', packId: r.id, index: i, path: `routes[${i}]`, title: label, ...(found ? { duplicateOf: found.id, duplicateTitle: found.name ?? label } : {}) });
  });

  const plan: PackPlan = {
    pack,
    packKey,
    campaignId,
    newCampaignId: campaignId === null ? opts.newId() : null,
    now: opts.now,
    entities,
    counts,
    issues: [...(opts.issues ?? [])],
    capacity: { journalUsed: journal.length, journalMax: MAX_NOTES, tablesUsed: tables.length, tablesMax: MAX_TABLES, threadsUsed: threads.length, threadsMax: THREAD_LIMITS.threadsMax, routesUsed: routes.length, routesMax: THREAD_LIMITS.routesMax },
  };
  return withCapacity(plan);
}

const consumesRoom = (e: PlanEntity): boolean => e.action === 'create' || e.action === 'keepBoth';

/** Recompute which entities do not fit the campaign (journal and table caps), in pack order. */
function withCapacity(plan: PackPlan): PackPlan {
  let journal = plan.capacity.journalUsed;
  let tables = plan.capacity.tablesUsed;
  let threads = plan.capacity.threadsUsed;
  let routes = plan.capacity.routesUsed;
  const entities = plan.entities.map((e): PlanEntity => {
    let blocked: string | null = null;
    if (consumesRoom(e)) {
      if (isJournalType(e.type)) {
        if (journal >= plan.capacity.journalMax) blocked = `The journal is full (${plan.capacity.journalMax} entries), so "${e.title}" is not imported.`;
        else journal++;
      } else if (e.type === 'table') {
        if (tables >= plan.capacity.tablesMax) blocked = `The campaign already has ${plan.capacity.tablesMax} tables, so "${e.title}" is not imported.`;
        else tables++;
      } else if (e.type === 'thread') {
        if (threads >= plan.capacity.threadsMax) blocked = `The campaign already has ${plan.capacity.threadsMax} story threads, so "${e.title}" is not imported.`;
        else threads++;
      } else if (e.type === 'route') {
        if (routes >= plan.capacity.routesMax) blocked = `The campaign already has ${plan.capacity.routesMax} routes, so "${e.title}" is not imported.`;
        else routes++;
      }
    }
    return e.blocked === blocked ? e : { ...e, blocked };
  });
  return { ...plan, entities };
}

/** Choose what happens to one existing entry (by its id in the pack). Entities without a duplicate are left as they are. */
export function setDuplicateAction(plan: PackPlan, packId: string, action: DuplicateChoice): PackPlan {
  return withCapacity({
    ...plan,
    entities: plan.entities.map((e) => (e.packId === packId && e.duplicateOf !== undefined ? { ...e, action } : e)),
  });
}

/** Give every existing entry the same choice. */
export function setAllDuplicates(plan: PackPlan, action: DuplicateChoice): PackPlan {
  return withCapacity({
    ...plan,
    entities: plan.entities.map((e) => (e.duplicateOf !== undefined ? { ...e, action } : e)),
  });
}

export const duplicatesOf = (plan: PackPlan): PlanEntity[] => plan.entities.filter((e) => e.duplicateOf !== undefined);

/** Entities by what will happen to them (blocked ones count as skipped). */
export function planTotals(plan: PackPlan): Record<PackImportAction, number> {
  const totals: Record<PackImportAction, number> = { create: 0, overwrite: 0, skip: 0, keepBoth: 0 };
  for (const e of plan.entities) totals[e.blocked !== null ? 'skip' : e.action]++;
  return totals;
}

/** Every issue for the report: reading issues, planning warnings and capacity errors. */
export function planIssues(plan: PackPlan): PackIssue[] {
  return [
    ...plan.issues,
    ...plan.entities.flatMap((e) => e.issues),
    ...plan.entities.flatMap((e): PackIssue[] => (e.blocked !== null ? [{ severity: 'error', path: e.path, message: e.blocked }] : [])),
  ];
}

// ------------------------------------------------------------------- apply

export interface PackApplySummary {
  created: Record<PlanEntityType, number>;
  overwritten: Record<PlanEntityType, number>;
  skipped: Record<PlanEntityType, number>;
  /** Warnings by entity type (planning warnings of imported entities plus link warnings). */
  warnings: Record<PlanEntityType, number>;
  issues: PackIssue[];
  /** Custom monsters made from inline stat blocks and placeholders (not counted in `created.monster`). */
  statBlocksCreated: number;
  campaignId: string;
  campaignName: string;
}

export type PackApplyResult =
  | { ok: true; data: DmData; summary: PackApplySummary; undoLabel: string }
  | { ok: false; error: string };

export const PACK_UNDO_LABEL = 'Before campaign pack import';

const ID_LINK = /\[\[id:([^\]\n]*)\]\]/g;
/** Journal links only resolve for titles up to this many characters (dm-journal.ts link pattern). */
const MAX_LINK_TITLE = 80;

interface EntityInfo {
  type: PlanEntityType;
  name: string;
  /** Final id of the imported (or existing duplicate) entry; undefined when the entity is not available. */
  id?: string;
  /** Final journal title. */
  title?: string;
}

function monsterFromStatBlock(
  sb: PackStatBlock,
  id: string,
  now: number,
  name: string,
  basedOn: string,
  imported: DmImportMark,
  createdAt: number,
): DmCustomMonster {
  const base = blankCustomMonster(id, now);
  return {
    ...base,
    name: name.slice(0, 80) || 'Monster',
    size: sb.size || base.size,
    creatureType: sb.creatureType || base.creatureType,
    alignment: sb.alignment ?? base.alignment,
    cr: sb.cr ?? base.cr,
    ac: sb.ac,
    hpMax: sb.hpMax,
    hpDice: sb.hpDice ?? '',
    speed: sb.speed ?? base.speed,
    abilities: { ...base.abilities, ...sb.abilities },
    saveProficiencies: [...new Set(sb.saveProficiencies ?? [])],
    proficiencyBonus: sb.proficiencyBonus ?? base.proficiencyBonus,
    initiativeMod: sb.initiativeMod ?? base.initiativeMod,
    skills: sb.skills ?? '',
    senses: sb.senses ?? '',
    languages: sb.languages ?? '',
    resistances: sb.resistances ?? '',
    vulnerabilities: sb.vulnerabilities ?? '',
    immunities: sb.immunities ?? '',
    conditionImmunities: sb.conditionImmunities ?? '',
    traits: (sb.traits ?? []).map((e) => ({ ...e })),
    actions: (sb.actions ?? []).map((e) => ({ ...e })),
    bonusActions: (sb.bonusActions ?? []).map((e) => ({ ...e })),
    reactions: (sb.reactions ?? []).map((e) => ({ ...e })),
    legendaryActions: (sb.legendaryActions ?? []).map((e) => ({ ...e })),
    legendaryUses: sb.legendaryUses ?? 0,
    basedOn: basedOn.slice(0, 160),
    imported,
    createdAt,
    updatedAt: now,
  };
}

/**
 * Carry out a plan. Pure and all-or-nothing: the result is new data (the input is never changed) or an error. The target is
 * the plan's campaign, or a new campaign (made the open one) when the plan has none. Save the result with `saveDmData`
 * and only keep it when that succeeds (`checkQuota` tells beforehand whether it is likely to fit).
 */
export function applyPackPlan(data: DmData, plan: PackPlan, opts: { newId: () => string; now: number }): PackApplyResult {
  try {
    return applyUnsafe(data, plan, opts);
  } catch (error) {
    return { ok: false, error: `The import could not be applied: ${error instanceof Error ? error.message : 'unknown error'}` };
  }
}

function applyUnsafe(data: DmData, plan: PackPlan, opts: { newId: () => string; now: number }): PackApplyResult {
  const { now, newId } = opts;
  const pack = plan.pack;
  let next: DmData = data;
  let campaignId: string;
  if (plan.campaignId === null) {
    campaignId = plan.newCampaignId ?? newId();
    next = createCampaign(next, { id: campaignId, name: pack.campaign || pack.title || 'Imported campaign', now });
  } else {
    campaignId = plan.campaignId;
    if (!data.campaigns.some((c) => c.id === campaignId)) return { ok: false, error: 'The campaign for this import no longer exists.' };
  }
  const campaignOf = (d: DmData) => d.campaigns.find((c) => c.id === campaignId);
  const start = campaignOf(next);
  if (!start) return { ok: false, error: 'The campaign for this import could not be found.' };

  const summary: PackApplySummary = {
    created: zeroCounts(),
    overwritten: zeroCounts(),
    skipped: zeroCounts(),
    warnings: zeroCounts(),
    issues: [],
    statBlocksCreated: 0,
    campaignId,
    campaignName: start.name,
  };
  const warn = (type: PlanEntityType, path: string, message: string) => {
    summary.issues.push({ severity: 'warning', path, message });
    summary.warnings[type]++;
  };
  const effective = (e: PlanEntity): PackImportAction => (e.blocked !== null ? 'skip' : e.action);
  const finalId = (e: PlanEntity): string | undefined => {
    const a = effective(e);
    return a === 'create' || a === 'keepBoth' ? e.newId : e.duplicateOf;
  };

  // Capacity and existence checks before anything is written.
  const existingNotes = new Map(start.journal.map((n) => [n.id, n]));
  const existingTables = new Map((start.ext?.tables ?? []).map((t) => [t.id, t]));
  const existingEncounters = new Map(start.encounters.map((x) => [x.id, x]));
  const existingMonsters = new Map(next.customMonsters.map((m) => [m.id, m]));
  const existingThreads = new Map(threadsOf(start).map((t) => [t.id, t]));
  const existingRoutes = new Map(routesOf(start).map((r) => [r.id, r]));
  let newNotes = 0;
  let newTables = 0;
  let newThreads = 0;
  let newRoutes = 0;
  for (const e of plan.entities) {
    const a = effective(e);
    if (a === 'overwrite') {
      const present = isJournalType(e.type)
        ? existingNotes.has(e.duplicateOf ?? '')
        : e.type === 'table'
          ? existingTables.has(e.duplicateOf ?? '')
          : e.type === 'encounter'
            ? existingEncounters.has(e.duplicateOf ?? '')
            : e.type === 'thread'
              ? existingThreads.has(e.duplicateOf ?? '')
              : e.type === 'route'
                ? existingRoutes.has(e.duplicateOf ?? '')
                : existingMonsters.has(e.duplicateOf ?? '');
      if (!present) return { ok: false, error: `"${e.title}" no longer exists, so it cannot be overwritten. Plan the import again.` };
    }
    if (a === 'create' || a === 'keepBoth') {
      if (isJournalType(e.type)) newNotes++;
      if (e.type === 'table') newTables++;
      if (e.type === 'thread') newThreads++;
      if (e.type === 'route') newRoutes++;
    }
  }
  if (start.journal.length + newNotes > MAX_NOTES) return { ok: false, error: `The journal would pass ${MAX_NOTES} entries. Nothing was imported.` };
  if ((start.ext?.tables ?? []).length + newTables > MAX_TABLES) return { ok: false, error: `The campaign would pass ${MAX_TABLES} tables. Nothing was imported.` };
  if (existingThreads.size + newThreads > THREAD_LIMITS.threadsMax) return { ok: false, error: `The campaign would pass ${THREAD_LIMITS.threadsMax} story threads. Nothing was imported.` };
  if (existingRoutes.size + newRoutes > THREAD_LIMITS.routesMax) return { ok: false, error: `The campaign would pass ${THREAD_LIMITS.routesMax} routes. Nothing was imported.` };

  // Pass A: final ids and journal titles, so links can be resolved.
  const info = new Map<string, EntityInfo>();
  const working: DmNote[] = [...start.journal];
  const stub = (id: string, kind: DmNoteKind, title: string): DmNote => ({
    id,
    kind,
    title,
    body: '',
    status: 'open',
    sessionNumber: null,
    createdAt: now,
    updatedAt: now,
  });
  const takenMonsters = new Set(next.customMonsters.map((m) => foldName(m.name)));
  const takenTables = new Set((start.ext?.tables ?? []).map((t) => foldName(t.name)));
  const takenEncounters = new Set(start.encounters.map((x) => foldName(x.name)));
  const takenThreads = new Set(threadsOf(start).map((t) => foldName(t.name)));
  const finalName = new Map<string, string>();
  for (const e of plan.entities) {
    const a = effective(e);
    const id = finalId(e);
    const entry: EntityInfo = { type: e.type, name: e.title, ...(id !== undefined ? { id } : {}) };
    const kind = JOURNAL_KIND[e.type];
    if (kind !== undefined) {
      if (a === 'create' || a === 'keepBoth') {
        const title = uniqueTitle(working, e.title);
        working.push(stub(e.newId, kind, title));
        entry.title = title;
      } else if (a === 'overwrite') {
        const title = uniqueTitle(working, e.title, e.duplicateOf);
        const at = working.findIndex((n) => n.id === e.duplicateOf);
        if (at >= 0) working[at] = { ...working[at], title };
        entry.title = title;
      } else if (e.duplicateOf !== undefined) {
        entry.title = existingNotes.get(e.duplicateOf)?.title;
      }
    } else {
      // A route has no name to make unique: it is the pair of places that identifies it.
      const taken =
        e.type === 'monster' ? takenMonsters : e.type === 'table' ? takenTables : e.type === 'thread' ? takenThreads : e.type === 'route' ? new Set<string>() : takenEncounters;
      const max = e.type === 'table' ? 60 : e.type === 'thread' ? 100 : 80;
      if (a === 'overwrite') {
        const old = (
          e.type === 'monster' ? existingMonsters : e.type === 'table' ? existingTables : e.type === 'thread' ? existingThreads : e.type === 'route' ? new Map<string, { name?: string }>() : existingEncounters
        ).get(e.duplicateOf ?? '');
        if (old?.name) taken.delete(foldName(old.name));
        finalName.set(e.packId, uniqueName(taken, e.title, max));
      } else if (a === 'create' || a === 'keepBoth') {
        finalName.set(e.packId, uniqueName(taken, e.title, max));
      }
    }
    info.set(e.packId, entry);
  }

  const rewrite = (text: string, type: PlanEntityType, path: string): string =>
    text.replace(ID_LINK, (_m, raw: string) => {
      const id = raw.trim();
      const target = info.get(id);
      if (target?.title !== undefined) {
        if (target.title.length > MAX_LINK_TITLE) warn(type, path, `The title of "${id}" is longer than ${MAX_LINK_TITLE} characters, so its link may not open the entry.`);
        return `[[${target.title}]]`;
      }
      warn(type, path, target ? `"${id}" was not imported, so its link became plain text.` : `Link to "${id}" does not match any entry in the pack; it became plain text.`);
      return target?.name ?? id;
    });
  const refId = (id: string | undefined, want: PlanEntityType, type: PlanEntityType, path: string): string | undefined => {
    if (id === undefined) return undefined;
    const target = info.get(id);
    if (!target || target.type !== want) return undefined; // already reported when the pack was read
    if (target.id === undefined) warn(type, path, `"${id}" was not imported, so the link was dropped.`);
    return target.id;
  };

  /** Version 1.1: thread links with their threads' final ids. A link to a thread that was not imported is dropped with a warning. */
  const threadLinksOf = (links: readonly PackThreadLink[] | undefined, type: PlanEntityType, path: string): DmThreadLink[] => {
    const out: DmThreadLink[] = [];
    (links ?? []).forEach((l, k) => {
      const threadId = refId(l.threadId, 'thread', type, `${path}.threadLinks[${k}].threadId`);
      if (threadId === undefined || out.some((x) => x.threadId === threadId)) return;
      out.push({ threadId, ...(l.note ? { note: l.note } : {}), ...(l.effect ? { effect: l.effect } : {}) });
    });
    return out;
  };
  /** Version 1.1: the final place ids of a quest or encounter, `placeId` first. Places not imported are left out with a warning. */
  const placesOf = (first: string | undefined, more: readonly string[] | undefined, type: PlanEntityType, path: string): string[] => {
    const out: string[] = [];
    const one = (id: string | undefined, at: string) => {
      const mapped = refId(id, 'place', type, at);
      if (mapped !== undefined && !out.includes(mapped)) out.push(mapped);
    };
    one(first, `${path}.placeId`);
    (more ?? []).forEach((id, k) => one(id, `${path}.placeIds[${k}]`));
    return out.slice(0, 1 + THREAD_LIMITS.placeIdsMax);
  };

  // Pass B: custom monsters (the pack's own and inline NPC stat blocks).
  const basedOn = pack.title !== '' ? `Imported from campaign pack ${pack.title}` : 'Imported from a campaign pack';
  const mark = (entityId: string) => markOf(plan, entityId);
  const putMonster = (m: DmCustomMonster) => {
    next = saveCustomMonster(next, m, now);
  };
  const monstersNow = () => next.customMonsters;
  for (const e of plan.entities) {
    if (e.type !== 'monster') continue;
    const a = effective(e);
    const m = pack.monsters[e.index];
    if (a === 'skip') {
      summary.skipped.monster++;
      continue;
    }
    const id = finalId(e) as string;
    const old = existingMonsters.get(id);
    putMonster(monsterFromStatBlock(m, id, now, finalName.get(e.packId) ?? m.name, basedOn, mark(m.id), a === 'overwrite' && old ? old.createdAt : now));
    if (a === 'overwrite') summary.overwritten.monster++;
    else summary.created.monster++;
    e.issues.forEach((i) => i.severity === 'warning' && summary.warnings.monster++);
  }
  /** Make (or, when `reuse` is set, replace) the custom monster behind an inline stat block or placeholder. */
  const ownedMonster = (entityId: string, reuse: boolean, build: (id: string, createdAt: number) => DmCustomMonster): string => {
    const old = reuse ? monstersNow().find((m) => hasMark(m.imported, plan, entityId)) : undefined;
    const id = old?.id ?? newId();
    putMonster(build(id, old?.createdAt ?? now));
    summary.statBlocksCreated++;
    return id;
  };

  // Pass C: journal entries.
  for (const e of plan.entities) {
    const kind = JOURNAL_KIND[e.type];
    if (kind === undefined) continue;
    const a = effective(e);
    if (a === 'skip') {
      summary.skipped[e.type]++;
      continue;
    }
    const id = finalId(e) as string;
    const old = a === 'overwrite' ? existingNotes.get(id) : undefined;
    const title = info.get(e.packId)?.title ?? e.title;
    const imported = mark(e.packId);
    const note: DmNote = { ...stub(id, kind, title), createdAt: old?.createdAt ?? now, imported };
    let description: string | undefined;
    if (e.type === 'place') {
      const p = pack.places[e.index];
      description = p.description;
      note.placeKind = p.kind;
      if (p.tags?.length) note.tags = [...p.tags];
      if (p.aliases?.length) note.aliases = [...p.aliases];
      if (p.mobile === true) note.mobile = true;
      if (p.availability) note.availability = p.availability;
      if (p.roomTemplate) {
        const room: DmRoomTemplate = {};
        for (const key of ['readAloud', 'dmReality', 'interactables', 'threats'] as const) {
          const t = p.roomTemplate[key];
          if (t !== undefined) room[key] = rewrite(t, 'place', `${e.path}.roomTemplate.${key}`).slice(0, PACK_LIMITS.roomFieldMax);
        }
        if (Object.keys(room).length > 0) note.roomTemplate = room;
      }
      const parent = refId(p.parentId, 'place', 'place', `${e.path}.parentId`);
      if (parent !== undefined && parent !== id) note.parentId = parent;
      // Version 1.1: the menu is copied as written (the DM's own prices); tables are linked by their final ids.
      if (p.menu) note.menu = structuredClone(p.menu);
      const tableIds: string[] = [];
      (p.tableIds ?? []).forEach((tid, k) => {
        const at = refId(tid, 'table', 'place', `${e.path}.tableIds[${k}]`);
        if (at !== undefined && !tableIds.includes(at)) tableIds.push(at);
      });
      if (tableIds.length > 0) note.tableIds = tableIds;
      const links = threadLinksOf(p.threadLinks, 'place', e.path);
      if (links.length > 0) note.threadLinks = links;
    } else if (e.type === 'npc') {
      const n = pack.npcs[e.index];
      description = n.description;
      if (n.role) note.role = n.role;
      const place = refId(n.placeId, 'place', 'npc', `${e.path}.placeId`);
      if (place !== undefined) note.placeId = place;
      if (n.aliases?.length) note.aliases = [...n.aliases];
      // Version 1.1: memberships. One whose place is not in the pack or was not imported is left out, with a warning.
      const memberships: DmMembership[] = [];
      (n.memberships ?? []).forEach((m, k) => {
        const at = refId(m.placeId, 'place', 'npc', `${e.path}.memberships[${k}].placeId`);
        if (at === undefined) return;
        memberships.push({ placeId: at, role: m.role, ...(m.roleLabel ? { roleLabel: m.roleLabel } : {}), ...(m.when ? { when: m.when } : {}) });
      });
      if (memberships.length > 0) note.memberships = memberships;
      const npcLinks = threadLinksOf(n.threadLinks, 'npc', e.path);
      if (npcLinks.length > 0) note.threadLinks = npcLinks;
      const sb = e.statBlock;
      if (sb?.source === 'inline' && n.statBlock) {
        const sbk = `${n.id}:statblock`;
        const monsterId = ownedMonster(sbk, a === 'overwrite', (mid, createdAt) =>
          monsterFromStatBlock(n.statBlock as PackStatBlock, mid, now, n.statBlock?.name ?? n.name, basedOn, mark(sbk), createdAt),
        );
        note.statBlockKey = `custom:${monsterId}`;
      } else if (sb?.key !== undefined) {
        note.statBlockKey = sb.key;
      }
    } else if (e.type === 'quest') {
      const q = pack.quests[e.index];
      description = q.description;
      note.status = q.status;
      const giver = refId(q.giverNpcId, 'npc', 'quest', `${e.path}.giverNpcId`);
      if (giver !== undefined) note.giverId = giver;
      // placeId stays the first place; placeIds holds the rest. One that was not imported is left out, and the next one moves up.
      const [firstPlace, ...morePlaces] = placesOf(q.placeId, q.placeIds, 'quest', e.path);
      if (firstPlace !== undefined) note.placeId = firstPlace;
      if (morePlaces.length > 0) note.placeIds = morePlaces;
      if (q.timing) note.timing = q.timing;
      const questLinks = threadLinksOf(q.threadLinks, 'quest', e.path);
      if (questLinks.length > 0) note.threadLinks = questLinks;
    } else if (e.type === 'faction') {
      const f = pack.factions[e.index];
      description = f.description;
      const leader = refId(f.leaderNpcId, 'npc', 'faction', `${e.path}.leaderNpcId`);
      if (leader !== undefined) note.leaderId = leader;
      const presence: DmPresence[] = [];
      (f.presence ?? []).forEach((p, k) => {
        const at = refId(p.placeId, 'place', 'faction', `${e.path}.presence[${k}].placeId`);
        if (at === undefined) return;
        const agent = refId(p.npcId, 'npc', 'faction', `${e.path}.presence[${k}].npcId`);
        presence.push({ placeId: at, kind: p.kind, ...(p.note ? { note: p.note } : {}), ...(agent !== undefined ? { npcId: agent } : {}) });
      });
      if (presence.length > 0) note.presence = presence;
      const factionLinks = threadLinksOf(f.threadLinks, 'faction', e.path);
      if (factionLinks.length > 0) note.threadLinks = factionLinks;
    } else if (e.type === 'session') {
      const s = pack.sessions[e.index];
      description = s.description;
      note.sessionNumber = s.sessionNumber ?? old?.sessionNumber ?? nextSessionNumber(campaignOf(next)?.journal ?? []);
    } else {
      description = pack.notes[e.index].description;
    }
    note.body = rewrite(description ?? '', e.type, `${e.path}.description`).slice(0, MAX_BODY);
    // Version 1.1: who the entry is for, and the text that is safe for the players (links resolved like the description).
    const shared =
      e.type === 'place' ? pack.places[e.index] : e.type === 'npc' ? pack.npcs[e.index] : e.type === 'quest' ? pack.quests[e.index] : e.type === 'faction' ? pack.factions[e.index] : e.type === 'note' ? pack.notes[e.index] : undefined;
    if (shared?.visibility === 'players') note.visibility = 'players';
    const playerText = (shared as { playerText?: string } | undefined)?.playerText;
    if (playerText !== undefined && playerText.trim() !== '') note.playerText = rewrite(playerText, e.type, `${e.path}.playerText`).slice(0, PACK_LIMITS.playerTextMax);
    next = saveNote(next, campaignId, note, now);
    if (a === 'overwrite') summary.overwritten[e.type]++;
    else summary.created[e.type]++;
    for (const i of e.issues) if (i.severity === 'warning') summary.warnings[e.type]++;
    summary.issues.push(...e.issues);
  }

  // Pass D: tables.
  for (const e of plan.entities) {
    if (e.type !== 'table') continue;
    const a = effective(e);
    if (a === 'skip') {
      summary.skipped.table++;
      continue;
    }
    const t = pack.tables[e.index];
    const id = finalId(e) as string;
    const table: DmTable = {
      id,
      name: finalName.get(e.packId) ?? t.name,
      mode: t.mode,
      ...(t.mode === 'die' && t.sides !== undefined ? { sides: t.sides } : {}),
      rows: t.rows.map((r) => ({ ...r })),
      imported: mark(t.id),
    };
    const placeId = refId(t.placeId, 'place', 'table', `${e.path}.placeId`);
    if (placeId !== undefined) table.placeId = placeId;
    next = saveTable(next, campaignId, table, now);
    if (a === 'overwrite') summary.overwritten.table++;
    else summary.created.table++;
  }

  // Pass D2: story threads (their links were resolved with the entries above) and routes.
  for (const e of plan.entities) {
    if (e.type !== 'thread') continue;
    const a = effective(e);
    if (a === 'skip') {
      summary.skipped.thread++;
      continue;
    }
    const th = pack.threads[e.index];
    const id = finalId(e) as string;
    const old = a === 'overwrite' ? existingThreads.get(id) : undefined;
    const states = th.states ?? [...DEFAULT_THREAD_STATES];
    const thread: DmThread = cleanThread({
      id,
      name: finalName.get(e.packId) ?? th.name,
      kind: th.kind ?? 'thread',
      description: rewrite(th.description ?? '', 'thread', `${e.path}.description`),
      states,
      currentState: th.currentState ?? states[0],
      dmOnly: th.dmOnly !== false,
      // An overwrite keeps the history of what the DM did with the thread.
      ...(old?.history ? { history: old.history } : {}),
      imported: mark(th.id),
    });
    next = saveThread(next, campaignId, thread, now);
    if (a === 'overwrite') summary.overwritten.thread++;
    else summary.created.thread++;
  }
  for (const e of plan.entities) {
    if (e.type !== 'route') continue;
    const a = effective(e);
    if (a === 'skip') {
      summary.skipped.route++;
      continue;
    }
    const r = pack.routes[e.index];
    const fromId = refId(r.fromId, 'place', 'route', `${e.path}.fromId`);
    const toId = refId(r.toId, 'place', 'route', `${e.path}.toId`);
    if (fromId === undefined || toId === undefined || fromId === toId) {
      warn('route', e.path, `The route "${e.title}" was not imported because one of its places was not imported.`);
      summary.skipped.route++;
      continue;
    }
    const links = threadLinksOf(r.threadLinks, 'route', e.path);
    const route: DmRoute = {
      id: finalId(e) as string,
      fromId,
      toId,
      ...(r.name ? { name: r.name } : {}),
      ...(r.travelTime ? { travelTime: r.travelTime } : {}),
      ...(r.travelDays !== undefined ? { travelDays: r.travelDays } : {}),
      ...(r.terrain ? { terrain: r.terrain } : {}),
      ...(r.notes ? { notes: rewrite(r.notes, 'route', `${e.path}.notes`).slice(0, THREAD_LIMITS.routeNotesMax) } : {}),
      ...(links.length > 0 ? { threadLinks: links } : {}),
      imported: mark(r.id),
    };
    next = saveRoute(next, campaignId, route, now);
    if (a === 'overwrite') summary.overwritten.route++;
    else summary.created.route++;
  }

  // Pass E: encounters.
  for (const e of plan.entities) {
    if (e.type !== 'encounter') continue;
    const a = effective(e);
    if (a === 'skip') {
      summary.skipped.encounter++;
      continue;
    }
    const src = pack.encounters[e.index];
    const id = finalId(e) as string;
    const old = a === 'overwrite' ? existingEncounters.get(id) : undefined;
    let enc: DmEncounter = createEncounter(id, finalName.get(e.packId) ?? src.name, now);
    const [place, ...morePlaces] = placesOf(src.placeId, src.placeIds, 'encounter', e.path);
    const encounterLinks = threadLinksOf(src.threadLinks, 'encounter', e.path);
    enc = {
      ...enc,
      createdAt: old?.createdAt ?? now,
      ...(place !== undefined ? { placeId: place } : {}),
      ...(morePlaces.length > 0 ? { placeIds: morePlaces } : {}),
      ...(src.timing ? { timing: src.timing } : {}),
      ...(encounterLinks.length > 0 ? { threadLinks: encounterLinks } : {}),
      ...(src.visibility === 'players' ? { visibility: 'players' as const } : {}),
      ...(src.notes !== undefined ? { notes: rewrite(src.notes, 'encounter', `${e.path}.notes`) } : {}),
      imported: mark(src.id),
    };
    const library = indexLibrary(libraryMonsters(next));
    const list: DmCombatant[] = [];
    src.combatants.forEach((c, j) => {
      const planned = e.combatants?.[j];
      const entityId = `${src.id}:c${j}`;
      const reuse = a === 'overwrite';
      const placeholder = (): DmCustomMonster => {
        const wanted = (c.ref ? refText(c.ref) : (c.name ?? c.monsterId ?? 'Creature')).slice(0, 80) || 'Creature';
        const mid = ownedMonster(entityId, reuse, (pid, createdAt) => ({
          ...blankCustomMonster(pid, now),
          name: wanted,
          basedOn: `Placeholder: "${wanted}" was not found in the Library. Replace it.`.slice(0, 160),
          imported: mark(entityId),
          createdAt,
          updatedAt: now,
        }));
        return monstersNow().find((m) => m.id === mid) as DmCustomMonster;
      };
      let lib: LibraryMonster | undefined;
      let custom: DmCustomMonster | undefined;
      if (planned?.source === 'library' && planned.key !== undefined) lib = library.byKey.get(planned.key);
      else if (planned?.source === 'monster' && planned.monsterId !== undefined) {
        const mid = info.get(planned.monsterId)?.id;
        custom = mid === undefined ? undefined : monstersNow().find((m) => m.id === mid);
        if (!custom) warn('encounter', `${e.path}.combatants[${j}].monsterId`, `Monster "${planned.monsterId}" was not imported, so a placeholder monster is made. Replace it.`);
      } else if (planned?.source === 'inline' && c.statBlock) {
        const sb: PackStatBlock = c.statBlock;
        const mid = ownedMonster(entityId, reuse, (nid, createdAt) =>
          monsterFromStatBlock(sb, nid, now, sb.name ?? c.name ?? 'Creature', basedOn, mark(entityId), createdAt),
        );
        custom = monstersNow().find((m) => m.id === mid);
      }
      if (lib === undefined) lib = fromCustom(custom ?? placeholder());
      const base = combatantFromLibrary(lib, newId());
      if (!base) throw new Error(`"${lib.name}" cannot be added to an encounter.`);
      if (c.name !== undefined) base.name = c.name.slice(0, 60);
      list.push(...makeCopies(base, c.count, newId, true));
    });
    enc = addCombatants(enc, list, monstersNow());
    if (list.length > enc.combatants.length) warn('encounter', e.path, `Only the first ${enc.combatants.length} creatures fit in one encounter.`);
    enc = { ...enc, log: [] };
    next = saveEncounter(next, campaignId, enc, now);
    if (a === 'overwrite') summary.overwritten.encounter++;
    else summary.created.encounter++;
    for (const i of e.issues) if (i.severity === 'warning') summary.warnings.encounter++;
    summary.issues.push(...e.issues);
  }

  // Skipped entities are reported as skipped (blocked ones keep their error on the plan).
  return { ok: true, data: next, summary, undoLabel: PACK_UNDO_LABEL };
}

// ------------------------------------------------------------------- quota

/**
 * A sentence when `next` would probably not fit the browser's storage (the 5 MB budget the DM storage meter uses), else
 * undefined. The check is an estimate: the real test is that `saveDmData(next)` succeeds. `estimate` is for tests.
 */
export function checkQuota(next: DmData, estimate: StorageEstimate = estimateDmStorage()): string | undefined {
  const own = estimate.keys.find((k) => k.key === DM_DATA_KEY)?.bytes ?? 0;
  const projected = estimate.totalBytes - own + (DM_DATA_KEY.length + JSON.stringify(next).length) * 2;
  if (projected <= STORAGE_BUDGET_BYTES) return undefined;
  return `The import would use about ${formatBytes(projected)} of the ${formatBytes(STORAGE_BUDGET_BYTES)} browser storage budget, so it is unlikely to fit. Download a backup and free some space first. Nothing was imported.`;
}
