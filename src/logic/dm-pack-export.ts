/**
 * Export one campaign as a campaign pack (the Claude-readable format of DM-IMPORT-FORMAT.md), so Claude can read the
 * campaign, continue it and hand back a pack that imports cleanly. The full DM data export (`exportCampaignJson` in
 * dm-campaign.ts) is separate and unchanged.
 *
 * Ids are stable and never random: an entity that came from a pack keeps its pack id, every other entity gets a slug of its
 * kind and title, made unique. Exporting the same data twice gives the same text.
 */
import type { DmCampaign, DmCombatant, DmCustomMonster, DmData, DmEncounter, DmNote, DmThreadLink } from '../types/dm';
import { PACK_FORMAT, PACK_ID_RE, PACK_LIMITS, PACK_VERSION } from './dm-pack';
import type {
  PackCombatant,
  PackEncounter,
  PackEntry,
  PackFile,
  PackMembership,
  PackMenu,
  PackMonster,
  PackNpc,
  PackPlace,
  PackPresence,
  PackRoomTemplate,
  PackRoute,
  PackThread,
  PackThreadLink,
  PackStatBlock,
  PackTable,
} from './dm-pack';
import { packKeyOf } from './dm-pack-import';
import { allPlaceIds, routesOf, threadsOf } from './dm-threads';
import { customIdOfKey } from './dm-encounter';
import { combatantFromLibrary, libraryMonsters, type LibraryMonster } from './dm-library';

export { campaignPackFileName } from './dm-campaign';

export const PACK_GENERATOR = 'Exported from DNDCharSheet';

type Kind = 'place' | 'npc' | 'quest' | 'faction' | 'session' | 'note' | 'monster' | 'table' | 'encounter' | 'thread' | 'route';

export interface PackExportResult {
  pack: PackFile;
  /** The pack as JSON text (2-space indent). */
  json: string;
  /** True when the text is longer than the importer accepts (PACK_LIMITS.maxChars). */
  tooLarge: boolean;
  /** True when more than PACK_LIMITS.maxEntities entities existed and the last ones were left out. */
  truncated: boolean;
}

const clip = (s: string, max: number): string => s.slice(0, max);
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.trunc(Number.isFinite(n) ? n : lo)));

/** Lower-case a-z0-9 and dashes, at most 64 characters, for example place-the-rusty-anchor. */
export function slugifyId(kind: string, title: string): string {
  const s = `${kind}-${title}`
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, PACK_LIMITS.idMax)
    .replace(/-+$/g, '');
  return s === '' ? kind : s;
}

function uniqueId(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const id = clip(base, PACK_LIMITS.idMax - suffix.length).replace(/-+$/g, '') + suffix;
    if (!used.has(id)) return id;
  }
}

function entries(list: readonly { name: string; description: string }[]): PackEntry[] | undefined {
  const out = list
    .filter((e) => e.name.trim() !== '')
    .slice(0, PACK_LIMITS.entriesMax)
    .map((e) => ({ name: clip(e.name, PACK_LIMITS.entryNameMax), description: clip(e.description, PACK_LIMITS.entryDescriptionMax) }));
  return out.length > 0 ? out : undefined;
}

/** A custom monster as a pack stat block. Empty text fields are left out; numbers are kept inside the format's ranges. */
function statBlockOf(m: DmCustomMonster, name: string | undefined): PackStatBlock {
  const L = PACK_LIMITS;
  const text = (s: string, max: number): string | undefined => (s.trim() === '' ? undefined : clip(s, max));
  const sb: PackStatBlock = {
    ac: clamp(m.ac, L.acMin, L.acMax),
    hpMax: clamp(m.hpMax, L.hpMaxMin, L.hpMaxMax),
  };
  const set = <K extends keyof PackStatBlock>(k: K, v: PackStatBlock[K] | undefined) => {
    if (v !== undefined) sb[k] = v;
  };
  set('name', name === undefined ? undefined : clip(name, L.monsterNameMax));
  set('size', text(m.size, L.monsterSizeMax));
  set('creatureType', text(m.creatureType, L.monsterTypeMax));
  set('alignment', text(m.alignment, L.monsterAlignmentMax));
  set('cr', text(m.cr, L.monsterCrMax));
  set('hpDice', text(m.hpDice, L.monsterHpDiceMax));
  set('speed', text(m.speed, L.monsterSpeedMax));
  sb.abilities = {
    str: clamp(m.abilities.str, L.abilityMin, L.abilityMax),
    dex: clamp(m.abilities.dex, L.abilityMin, L.abilityMax),
    con: clamp(m.abilities.con, L.abilityMin, L.abilityMax),
    int: clamp(m.abilities.int, L.abilityMin, L.abilityMax),
    wis: clamp(m.abilities.wis, L.abilityMin, L.abilityMax),
    cha: clamp(m.abilities.cha, L.abilityMin, L.abilityMax),
  };
  if (m.saveProficiencies.length > 0) sb.saveProficiencies = [...new Set(m.saveProficiencies)];
  sb.proficiencyBonus = clamp(m.proficiencyBonus, L.proficiencyBonusMin, L.proficiencyBonusMax);
  sb.initiativeMod = clamp(m.initiativeMod, L.initiativeModMin, L.initiativeModMax);
  set('skills', text(m.skills, L.monsterTextMax));
  set('senses', text(m.senses, L.monsterTextMax));
  set('languages', text(m.languages, L.monsterTextMax));
  set('resistances', text(m.resistances, L.monsterTextMax));
  set('vulnerabilities', text(m.vulnerabilities, L.monsterTextMax));
  set('immunities', text(m.immunities, L.monsterTextMax));
  set('conditionImmunities', text(m.conditionImmunities, L.monsterTextMax));
  set('traits', entries(m.traits));
  set('actions', entries(m.actions));
  set('bonusActions', entries(m.bonusActions));
  set('reactions', entries(m.reactions));
  set('legendaryActions', entries(m.legendaryActions));
  if (m.legendaryUses > 0) sb.legendaryUses = clamp(m.legendaryUses, L.legendaryUsesMin, L.legendaryUsesMax);
  return sb;
}

interface Slot {
  kind: Kind;
  title: string;
  /** The id this entity had in the pack it came from, when it came from one. */
  preferred?: string;
}

/** The custom monsters a campaign's encounters point at, from the live list or the fight's own snapshot. */
function customMonsterLookup(data: DmData, campaign: DmCampaign): Map<string, DmCustomMonster> {
  const byId = new Map<string, DmCustomMonster>();
  for (const e of campaign.encounters) for (const [id, m] of Object.entries(e.customMonsterSnapshots ?? {})) byId.set(id, m);
  for (const m of data.customMonsters) byId.set(m.id, m);
  return byId;
}

/** Rewrite `[[Title]]` to `[[id:x]]` when the title names exactly one exported journal entry. */
function linkRewriter(titles: Map<string, string[]>): (body: string) => string {
  return (body) =>
    body.replace(/\[\[([^[\]\n]{1,80})\]\]/g, (whole, inner: string) => {
      const ids = titles.get(inner.trim().toLowerCase());
      return ids !== undefined && ids.length === 1 ? `[[id:${ids[0]}]]` : whole;
    });
}

/** Strip the " 3" a group of copies adds to the name. */
const baseName = (c: DmCombatant): string => (c.groupId !== undefined ? c.name.replace(/\s\d+$/, '') : c.name);

/**
 * Build the pack for one campaign. `now` only dates the description line, so the same data and `now` give the same text.
 * Undefined when the campaign does not exist.
 */
export function exportCampaignPack(data: DmData, campaignId: string, opts: { now: number }): PackExportResult | undefined {
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return undefined;
  const L = PACK_LIMITS;
  const packKey = packKeyOf({ campaign: campaign.name, title: campaign.name });
  const customs = customMonsterLookup(data, campaign);

  // ---- 1. Decide which entities exist and give each a stable id.
  const journal = campaign.journal;
  const kindOf = (n: DmNote): Kind =>
    n.kind === 'location' ? 'place' : n.kind === 'npc' ? 'npc' : n.kind === 'quest' ? 'quest' : n.kind === 'faction' ? 'faction' : n.kind === 'session' ? 'session' : 'note';
  const order: Kind[] = ['place', 'npc', 'quest', 'faction', 'session', 'note'];
  const notes = order.flatMap((k) => journal.filter((n) => kindOf(n) === k));

  const encounterCustomIds = new Set<string>();
  for (const e of campaign.encounters) {
    for (const c of e.combatants) {
      const id = customIdOfKey(c.libraryKey);
      if (id !== undefined && customs.has(id)) encounterCustomIds.add(id);
    }
  }
  // Custom monsters that are entities of their own: used by a fight, or imported as a monster of this campaign's pack.
  const monsters: DmCustomMonster[] = [];
  for (const m of customs.values()) {
    const own = m.imported !== undefined && m.imported.packId === packKey && !m.imported.entityId.includes(':');
    if (encounterCustomIds.has(m.id) || own) monsters.push(m);
  }
  const tables = campaign.ext?.tables ?? [];

  const slots: Slot[] = [];
  const noteSlot = new Map<string, number>();
  for (const n of notes) {
    noteSlot.set(n.id, slots.length);
    slots.push({ kind: kindOf(n), title: n.title, preferred: n.imported?.entityId });
  }
  const monsterSlot = new Map<string, number>();
  for (const m of monsters) {
    monsterSlot.set(m.id, slots.length);
    slots.push({ kind: 'monster', title: m.name, preferred: m.imported?.entityId });
  }
  const tableSlot = new Map<string, number>();
  for (const t of tables) {
    tableSlot.set(t.id, slots.length);
    slots.push({ kind: 'table', title: t.name, preferred: t.imported?.entityId });
  }
  const encounterSlot = new Map<string, number>();
  for (const e of campaign.encounters) {
    encounterSlot.set(e.id, slots.length);
    slots.push({ kind: 'encounter', title: e.name, preferred: e.imported?.entityId });
  }

  const threadSlot = new Map<string, number>();
  for (const th of threadsOf(campaign)) {
    threadSlot.set(th.id, slots.length);
    slots.push({ kind: 'thread', title: th.name, preferred: th.imported?.entityId });
  }
  const routeSlot = new Map<string, number>();
  for (const r of routesOf(campaign)) {
    routeSlot.set(r.id, slots.length);
    slots.push({ kind: 'route', title: r.name ?? 'route', preferred: r.imported?.entityId });
  }

  const used = new Set<string>();
  const ids: string[] = new Array<string>(slots.length).fill('');
  // Kept ids first, so a generated slug can never take an id that belongs to an entity that came from a pack.
  slots.forEach((s, i) => {
    if (s.preferred !== undefined && PACK_ID_RE.test(s.preferred) && !used.has(s.preferred)) {
      ids[i] = s.preferred;
      used.add(s.preferred);
    }
  });
  slots.forEach((s, i) => {
    if (ids[i] !== '') return;
    ids[i] = uniqueId(slugifyId(s.kind, s.title), used);
    used.add(ids[i]);
  });

  const noteId = (id: string | undefined, kind: Kind): string | undefined => {
    if (id === undefined) return undefined;
    const i = noteSlot.get(id);
    return i !== undefined && slots[i].kind === kind ? ids[i] : undefined;
  };

  // ---- 2. [[Title]] links.
  const titles = new Map<string, string[]>();
  for (const n of notes) {
    const key = n.title.trim().toLowerCase();
    titles.set(key, [...(titles.get(key) ?? []), ids[noteSlot.get(n.id) as number]]);
  }
  const rewrite = linkRewriter(titles);
  /** Version 1.1: visibility (written only when it is not the default) and the player text of an entry. */
  const sharing = (n: DmNote): { visibility?: 'players'; playerText?: string } => ({
    ...(n.visibility === 'players' ? { visibility: 'players' as const } : {}),
    ...(n.playerText !== undefined && n.playerText.trim() !== '' ? { playerText: clip(rewrite(n.playerText), L.playerTextMax) } : {}),
  });
  /** Version 1.1: thread links with the threads' pack ids. A link to a thread that no longer exists is left out. */
  const threadLinksOut = (links: readonly DmThreadLink[] | undefined): { threadLinks?: PackThreadLink[] } => {
    const out: PackThreadLink[] = [];
    for (const l of links ?? []) {
      const at = threadSlot.get(l.threadId);
      if (at === undefined || out.some((x) => x.threadId === ids[at])) continue;
      out.push({ threadId: ids[at], ...(l.note ? { note: clip(l.note, L.threadLinkNoteMax) } : {}), ...(l.effect ? { effect: clip(l.effect, L.threadEffectMax) } : {}) });
      if (out.length >= L.threadLinksMax) break;
    }
    return out.length > 0 ? { threadLinks: out } : {};
  };
  /** Version 1.1: `placeId` is the first place and `placeIds` the rest (places that no longer exist are left out). */
  const placesOut = (entry: { placeId?: string; placeIds?: readonly string[] }): { placeId?: string; placeIds?: string[] } => {
    const all = allPlaceIds(entry).flatMap((id) => {
      const at = noteId(id, 'place');
      return at === undefined ? [] : [at];
    });
    const [first, ...rest] = all;
    return { ...(first !== undefined ? { placeId: first } : {}), ...(rest.length > 0 ? { placeIds: rest.slice(0, L.placeIdsMax) } : {}) };
  };
  const description = (body: string): { description?: string } => (body.trim() === '' ? {} : { description: clip(rewrite(body), L.bodyMax) });
  const title = (s: string): string => clip(s, L.titleMax);

  // ---- 3. Journal entries.
  const pack: PackFile = {
    format: PACK_FORMAT,
    version: PACK_VERSION,
    title: clip(campaign.name, L.packTitleMax),
    campaign: clip(campaign.name, L.packTitleMax),
    description: clip(`Campaign "${campaign.name}", exported on ${new Date(opts.now).toISOString().slice(0, 10)}.`, L.packDescriptionMax),
    generator: PACK_GENERATOR,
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
  for (const n of notes) {
    const id = ids[noteSlot.get(n.id) as number];
    const base = { id, name: title(n.title), ...description(n.body) };
    if (n.kind === 'location') {
      const parentId = noteId(n.parentId, 'place');
      const place: PackPlace = {
        id,
        name: base.name,
        kind: n.placeKind === 'kingdom' ? 'realm' : (n.placeKind ?? 'other'),
        ...(parentId !== undefined ? { parentId } : {}),
        ...description(n.body),
        ...sharing(n),
      };
      if (n.tags?.length) place.tags = n.tags.slice(0, L.tagsMax).map((t) => clip(t, L.tagMax));
      if (n.aliases?.length) place.aliases = n.aliases.slice(0, L.aliasesMax).map((t) => clip(t, L.aliasMax));
      if (n.mobile === true) place.mobile = true;
      if (n.availability) place.availability = clip(n.availability, L.availabilityMax);
      if (n.roomTemplate) {
        const room: PackRoomTemplate = {};
        for (const key of ['readAloud', 'dmReality', 'interactables', 'threats'] as const) {
          const t = n.roomTemplate[key];
          if (t !== undefined && t.trim() !== '') room[key] = clip(rewrite(t), L.roomFieldMax);
        }
        if (Object.keys(room).length > 0) place.roomTemplate = room;
      }
      if (n.menu) place.menu = structuredClone(n.menu) as PackMenu;
      // Tables listed on the place. A table that was deleted is left out.
      const tableIds = (n.tableIds ?? []).flatMap((tid) => {
        const at = tableSlot.get(tid);
        return at === undefined ? [] : [ids[at]];
      });
      if (tableIds.length > 0) place.tableIds = tableIds.slice(0, L.tableIdsMax);
      Object.assign(place, threadLinksOut(n.threadLinks));
      pack.places.push(place);
    } else if (n.kind === 'npc') {
      const npc: PackNpc = { ...base, ...sharing(n) };
      if (n.role !== undefined && n.role.trim() !== '') npc.role = clip(n.role, L.roleMax);
      const placeId = noteId(n.placeId, 'place');
      if (placeId !== undefined) npc.placeId = placeId;
      if (n.aliases?.length) npc.aliases = n.aliases.slice(0, L.aliasesMax).map((t) => clip(t, L.aliasMax));
      // Explicit memberships only: placeId is written as placeId, so the round trip does not add data. A deleted place is left out.
      const memberships: PackMembership[] = [];
      for (const m of n.memberships ?? []) {
        const at = noteId(m.placeId, 'place');
        if (at === undefined) continue;
        memberships.push({
          placeId: at,
          role: m.role,
          ...(m.roleLabel ? { roleLabel: clip(m.roleLabel, L.roleLabelMax) } : {}),
          ...(m.when ? { when: clip(m.when, L.whenMax) } : {}),
        });
      }
      if (memberships.length > 0) npc.memberships = memberships.slice(0, L.membershipsMax);
      Object.assign(npc, threadLinksOut(n.threadLinks));
      const key = n.statBlockKey;
      if (key !== undefined && key !== '') {
        const cid = customIdOfKey(key);
        if (cid === undefined) npc.statBlockRef = { key: clip(key, L.libraryKeyMax) };
        else {
          const m = customs.get(cid);
          if (m) npc.statBlock = statBlockOf(m, m.name);
        }
      }
      pack.npcs.push(npc);
    } else if (n.kind === 'quest') {
      const giver = noteId(n.giverId, 'npc');
      pack.quests.push({
        ...base,
        ...sharing(n),
        status: n.status,
        ...(giver !== undefined ? { giverNpcId: giver } : {}),
        ...placesOut(n),
        ...(n.timing ? { timing: clip(n.timing, L.timingMax) } : {}),
        ...threadLinksOut(n.threadLinks),
      });
    } else if (n.kind === 'faction') {
      const leader = noteId(n.leaderId, 'npc');
      const presence: PackPresence[] = [];
      for (const p of n.presence ?? []) {
        const at = noteId(p.placeId, 'place');
        if (at === undefined) continue;
        const agent = noteId(p.npcId, 'npc');
        presence.push({ placeId: at, kind: p.kind, ...(p.note ? { note: clip(p.note, L.presenceNoteMax) } : {}), ...(agent !== undefined ? { npcId: agent } : {}) });
      }
      pack.factions.push({
        ...base,
        ...sharing(n),
        ...(leader !== undefined ? { leaderNpcId: leader } : {}),
        ...(presence.length > 0 ? { presence: presence.slice(0, L.presenceMax) } : {}),
        ...threadLinksOut(n.threadLinks),
      });
    } else if (n.kind === 'session') {
      pack.sessions.push({ ...base, ...(n.sessionNumber !== null ? { sessionNumber: clamp(n.sessionNumber, 0, L.sessionNumberMax) } : {}) });
    } else {
      pack.notes.push({ ...base, ...(n.visibility === 'players' ? { visibility: 'players' as const } : {}) });
    }
  }

  // ---- 4. Custom monsters and tables.
  for (const m of monsters) {
    const sb = statBlockOf(m, m.name);
    const monster: PackMonster = { ...sb, id: ids[monsterSlot.get(m.id) as number], name: sb.name ?? m.name };
    pack.monsters.push(monster);
  }
  for (const t of tables) {
    const tablePlace = noteId(t.placeId, 'place');
    const table: PackTable = {
      id: ids[tableSlot.get(t.id) as number],
      name: clip(t.name, L.tableNameMax),
      mode: t.mode,
      ...(t.mode === 'die' && t.sides !== undefined ? { sides: t.sides } : {}),
      rows: t.rows.slice(0, L.tableRowsMax).map((r) => ({
        text: clip(r.text, L.tableRowTextMax),
        ...(r.weight !== undefined ? { weight: r.weight } : {}),
        ...(r.from !== undefined ? { from: r.from } : {}),
        ...(r.to !== undefined ? { to: r.to } : {}),
      })),
      ...(tablePlace !== undefined ? { placeId: tablePlace } : {}),
    };
    pack.tables.push(table);
  }

  // ---- 4b. Story threads and routes.
  for (const th of threadsOf(campaign)) {
    const thread: PackThread = {
      id: ids[threadSlot.get(th.id) as number],
      name: title(th.name),
      kind: clip(th.kind, L.threadKindMax),
      ...(th.description.trim() !== '' ? { description: clip(rewrite(th.description), L.threadDescriptionMax) } : {}),
      states: th.states.slice(0, L.threadStatesMax).map((s) => clip(s, L.threadStateMax)),
      currentState: th.currentState,
      // Written only when the thread is not the DM's secret: absent means dmOnly.
      ...(th.dmOnly === false ? { dmOnly: false } : {}),
    };
    pack.threads.push(thread);
  }
  for (const r of routesOf(campaign)) {
    const from = noteId(r.fromId, 'place');
    const to = noteId(r.toId, 'place');
    // A route whose place was deleted is left out.
    if (from === undefined || to === undefined) continue;
    const route: PackRoute = {
      id: ids[routeSlot.get(r.id) as number],
      fromId: from,
      toId: to,
      ...(r.name ? { name: clip(r.name, L.routeNameMax) } : {}),
      ...(r.travelTime ? { travelTime: clip(r.travelTime, L.travelTimeMax) } : {}),
      ...(r.travelDays !== undefined ? { travelDays: clamp(r.travelDays, 0, L.travelDaysMax) } : {}),
      ...(r.terrain ? { terrain: clip(r.terrain, L.terrainMax) } : {}),
      ...(r.notes ? { notes: clip(rewrite(r.notes), L.routeNotesMax) } : {}),
      ...threadLinksOut(r.threadLinks),
    };
    pack.routes.push(route);
  }

  // ---- 5. Encounters: combatants grouped by Library key and base name.
  const library = new Map<string, LibraryMonster>(libraryMonsters(data).map((m) => [m.key, m]));
  for (const e of campaign.encounters) {
    pack.encounters.push(encounterOf(e, ids[encounterSlot.get(e.id) as number], { library, monsterSlot, ids, noteId, rewrite, customs, placesOut, threadLinksOut }));
  }

  // ---- 6. Limits.
  let truncated = false;
  let room = L.maxEntities;
  for (const key of ['places', 'npcs', 'encounters', 'quests', 'factions', 'sessions', 'notes', 'monsters', 'tables', 'threads', 'routes'] as const) {
    const list = pack[key] as unknown[];
    if (list.length > room) {
      list.length = room;
      truncated = true;
    }
    room -= list.length;
  }
  const json = JSON.stringify(pack, null, 2);
  return { pack, json, tooLarge: json.length > L.maxChars, truncated };
}

interface EncounterContext {
  library: Map<string, LibraryMonster>;
  monsterSlot: Map<string, number>;
  ids: string[];
  noteId: (id: string | undefined, kind: Kind) => string | undefined;
  rewrite: (body: string) => string;
  customs: Map<string, DmCustomMonster>;
  placesOut: (entry: { placeId?: string; placeIds?: readonly string[] }) => { placeId?: string; placeIds?: string[] };
  threadLinksOut: (links: readonly DmThreadLink[] | undefined) => { threadLinks?: PackThreadLink[] };
}

function encounterOf(e: DmEncounter, id: string, ctx: EncounterContext): PackEncounter {
  const L = PACK_LIMITS;
  const groups = new Map<string, PackCombatant>();
  for (const c of e.combatants) {
    if (c.kind === 'pc') continue;
    const base = clip(baseName(c), L.combatantNameMax);
    const key = c.libraryKey;
    const gkey = `${key ?? `inline:${c.hp.max}:${c.ac}`}\u0000${base}`;
    const found = groups.get(gkey);
    if (found) {
      found.count += 1;
      continue;
    }
    const combatant: PackCombatant = { count: 1 };
    const lib = key !== undefined ? ctx.library.get(key) : undefined;
    const customId = customIdOfKey(key);
    const slot = customId !== undefined ? ctx.monsterSlot.get(customId) : undefined;
    if (customId !== undefined && slot !== undefined) {
      combatant.monsterId = ctx.ids[slot];
      if (base !== ctx.customs.get(customId)?.name) combatant.name = base;
    } else if (key !== undefined && customId === undefined) {
      combatant.ref = { key: clip(key, L.libraryKeyMax) };
      const defaultName = lib ? combatantFromLibrary(lib, 'x')?.name : undefined;
      if (base !== defaultName) combatant.name = base;
    } else {
      // A creature typed in by hand (or whose custom monster is gone): keep its numbers as an inline stat block.
      combatant.statBlock = {
        name: base,
        ac: clamp(c.ac, L.acMin, L.acMax),
        hpMax: clamp(c.hp.max, L.hpMaxMin, L.hpMaxMax),
        initiativeMod: clamp(c.initiativeMod, L.initiativeModMin, L.initiativeModMax),
      };
    }
    groups.set(gkey, combatant);
  }
  const places = ctx.placesOut(e);
  const notes = e.notes !== undefined && e.notes.trim() !== '' ? { notes: clip(ctx.rewrite(e.notes), L.encounterNotesMax) } : {};
  const visibility = e.visibility === 'players' ? { visibility: 'players' as const } : {};
  return {
    id,
    name: clip(e.name, L.titleMax),
    ...places,
    ...(e.timing ? { timing: clip(e.timing, L.timingMax) } : {}),
    ...ctx.threadLinksOut(e.threadLinks),
    ...notes,
    ...visibility,
    combatants: [...groups.values()].slice(0, L.combatantGroupsMax).map((c) => ({ ...c, count: Math.min(c.count, L.combatantCountMax) })),
  };
}
