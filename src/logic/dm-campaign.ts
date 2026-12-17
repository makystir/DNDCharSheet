/**
 * Pure logic for Dungeon Master mode campaigns and the party tracker.
 *
 * Every number shown for an imported member comes from the same functions the
 * player's own sheet uses (armor class, hit points, passive checks, spell save
 * DC, speed, Darkvision), so the DM sees exactly what the player sees. Manual
 * members show what the DM typed. Each value keeps a breakdown for its tooltip.
 *
 * The only rule used here that is not a sheet calculation is the party
 * average level, which is the sum of levels divided by the party size, rounded
 * down (PHB 2024 "Round Down", Docs/PlayersHandbook.md L255: dividing rounds
 * down unless a rule says otherwise). It is a convenience figure, not a rule.
 */
import type { Character } from '../types/character';
import type { DmAward, DmCampaign, DmCombatant, DmData, DmEncounter, DmManualStats, DmNote, DmPartyMember } from '../types/dm';
import { awardIdFromUuid, MAX_AWARDS } from './dm-awards';
import { customIdOfKey } from './dm-encounter';
import type { Breakdown } from './breakdown';
import { characterArmorClassBreakdown } from './armor-class';
import { characterHitPointMaxBreakdown, effectiveHp, effectiveTempHp, hitPointMaxOf } from './hit-points-state';
import { passivePerceptionBreakdown, passiveSkillBreakdown } from './passive-checks';
import { spellSaveDcBreakdown } from './spellcasting';
import { darkvisionBreakdown, resolveSpecies, speedBreakdown } from './species';
import { activeConditionIds, exhaustionLevelOf } from './conditions';
import { knownLanguages } from './languages';
import { primaryClass, resolveClass } from './classes';
import { getCondition } from '../data/conditions';
import { BACKUP_STALE_DAYS } from '../storage/backup-reminder';

export function emptyDmData(): DmData {
  return { v: 1, campaigns: [], customMonsters: [], activeCampaignId: null };
}

export const DEFAULT_MANUAL_STATS: DmManualStats = {
  classLabel: '',
  level: 1,
  ac: 10,
  hpMax: 1,
  hpCurrent: 1,
  passivePerception: 10,
  passiveInsight: 10,
  passiveInvestigation: 10,
  spellSaveDc: null,
  speed: 30,
  darkvisionFt: 0,
  languages: ['Common'],
  conditions: [],
};

// ---------------------------------------------------------------- campaigns

export function activeCampaign(data: DmData): DmCampaign | undefined {
  return data.campaigns.find((c) => c.id === data.activeCampaignId) ?? data.campaigns[0];
}

function cleanName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, 80);
  return trimmed === '' ? fallback : trimmed;
}

function mapCampaign(data: DmData, id: string, fn: (c: DmCampaign) => DmCampaign): DmData {
  return { ...data, campaigns: data.campaigns.map((c) => (c.id === id ? fn(c) : c)) };
}

export function createCampaign(data: DmData, input: { id: string; name: string; now: number }): DmData {
  const campaign: DmCampaign = {
    id: input.id,
    name: cleanName(input.name, 'New campaign'),
    notes: '',
    party: [],
    encounters: [],
    activeEncounterId: null,
    journal: [],
    awards: [],
    createdAt: input.now,
    updatedAt: input.now,
  };
  return { ...data, campaigns: [...data.campaigns, campaign], activeCampaignId: campaign.id };
}

/** Record an award in the campaign's history (newest last, capped). */
export function addAward(data: DmData, campaignId: string, award: DmAward): DmData {
  return mapCampaign(data, campaignId, (c) => ({
    ...c,
    awards: [...(c.awards ?? []), award].slice(-MAX_AWARDS),
    updatedAt: award.createdAt,
  }));
}

export function renameCampaign(data: DmData, id: string, name: string, now: number): DmData {
  return mapCampaign(data, id, (c) => ({ ...c, name: cleanName(name, c.name), updatedAt: now }));
}

export function setCampaignNotes(data: DmData, id: string, notes: string, now: number): DmData {
  return mapCampaign(data, id, (c) => ({ ...c, notes: notes.slice(0, 20000), updatedAt: now }));
}

export function deleteCampaign(data: DmData, id: string): DmData {
  const campaigns = data.campaigns.filter((c) => c.id !== id);
  const activeCampaignId =
    data.activeCampaignId === id ? (campaigns[0]?.id ?? null) : data.activeCampaignId;
  return { ...data, campaigns, activeCampaignId };
}

export function setActiveCampaign(data: DmData, id: string): DmData {
  return data.campaigns.some((c) => c.id === id) ? { ...data, activeCampaignId: id } : data;
}

// ------------------------------------------------------------------- party

/**
 * A party card not updated for this many days is flagged stale. Matches the
 * app's existing staleness threshold (the backup reminder's 14 days). A UX
 * cue only, not a game rule.
 */
export const PARTY_STALE_DAYS = BACKUP_STALE_DAYS;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days since the member was last updated, or null when the date is unknown. */
export function memberAgeDays(member: DmPartyMember, now: number): number | null {
  return member.updatedAt > 0 ? Math.max(0, Math.floor((now - member.updatedAt) / MS_PER_DAY)) : null;
}

export function isMemberStale(member: DmPartyMember, now: number): boolean {
  const age = memberAgeDays(member, now);
  return age !== null && age >= PARTY_STALE_DAYS;
}

export type AddMemberOutcome = 'added' | 'refreshed';

/**
 * Add an imported character to the campaign's party. Share links carry no
 * stable identity (the importer strips the id), so a snapshot whose name
 * matches an existing imported member (ignoring case) refreshes that member
 * instead of adding a duplicate. Pass `replaceMemberId` to refresh a specific
 * member whatever its name.
 */
export function addImportedMember(
  data: DmData,
  campaignId: string,
  input: { id: string; character: Character; now: number; replaceMemberId?: string },
): { data: DmData; outcome: AddMemberOutcome; memberId: string } {
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  const name = cleanName(input.character.name, 'Unnamed character');
  const existing = campaign?.party.find(
    (m) =>
      m.id === input.replaceMemberId ||
      (input.replaceMemberId === undefined &&
        m.source === 'imported' &&
        m.name.trim().toLowerCase() === name.toLowerCase()),
  );
  if (existing) {
    const next = mapCampaign(data, campaignId, (c) => ({
      ...c,
      updatedAt: input.now,
      party: c.party.map((m) =>
        m.id === existing.id
          ? { ...m, name, source: 'imported', character: input.character, manual: undefined, updatedAt: input.now }
          : m,
      ),
    }));
    return { data: next, outcome: 'refreshed', memberId: existing.id };
  }
  const member: DmPartyMember = {
    id: input.id,
    name,
    source: 'imported',
    character: input.character,
    addedAt: input.now,
    updatedAt: input.now,
  };
  const next = mapCampaign(data, campaignId, (c) => ({ ...c, party: [...c.party, member], updatedAt: input.now }));
  return { data: next, outcome: 'added', memberId: member.id };
}

export function clampManualStats(stats: DmManualStats): DmManualStats {
  const int = (n: number, min: number, max: number) =>
    Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : min;
  const hpMax = int(stats.hpMax, 1, 9999);
  return {
    classLabel: stats.classLabel.trim().slice(0, 60),
    level: int(stats.level, 1, 20),
    ac: int(stats.ac, 0, 40),
    hpMax,
    hpCurrent: Math.min(hpMax, int(stats.hpCurrent, 0, 9999)),
    passivePerception: int(stats.passivePerception, 0, 40),
    passiveInsight: int(stats.passiveInsight, 0, 40),
    passiveInvestigation: int(stats.passiveInvestigation, 0, 40),
    spellSaveDc: stats.spellSaveDc === null ? null : int(stats.spellSaveDc, 0, 40),
    speed: int(stats.speed, 0, 500),
    darkvisionFt: int(stats.darkvisionFt, 0, 500),
    languages: stats.languages.map((l) => l.trim()).filter(Boolean).slice(0, 30),
    conditions: stats.conditions.map((l) => l.trim()).filter(Boolean).slice(0, 30),
  };
}

export function addManualMember(
  data: DmData,
  campaignId: string,
  input: { id: string; name: string; stats: DmManualStats; now: number },
): DmData {
  const member: DmPartyMember = {
    id: input.id,
    name: cleanName(input.name, 'Unnamed member'),
    source: 'manual',
    manual: clampManualStats(input.stats),
    addedAt: input.now,
    updatedAt: input.now,
  };
  return mapCampaign(data, campaignId, (c) => ({ ...c, party: [...c.party, member], updatedAt: input.now }));
}

export function updateManualMember(
  data: DmData,
  campaignId: string,
  memberId: string,
  input: { name: string; stats: DmManualStats; now: number },
): DmData {
  return mapCampaign(data, campaignId, (c) => ({
    ...c,
    updatedAt: input.now,
    party: c.party.map((m) =>
      m.id === memberId && m.source === 'manual'
        ? { ...m, name: cleanName(input.name, m.name), manual: clampManualStats(input.stats), updatedAt: input.now }
        : m,
    ),
  }));
}

export function removeMember(data: DmData, campaignId: string, memberId: string, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => ({
    ...c,
    updatedAt: now,
    party: c.party.filter((m) => m.id !== memberId),
  }));
}

// -------------------------------------------------------------------- stats

export interface MemberStats {
  id: string;
  name: string;
  /** "Elf · Rogue 4 · Level 4" style line. */
  identity: string;
  level: number;
  source: 'imported' | 'manual';
  ac: Breakdown;
  /** Null when the hit point maximum is unknown (no class chosen yet). */
  hp: { current: number; max: Breakdown; temp: number } | null;
  passivePerception: Breakdown;
  passiveInsight: Breakdown;
  passiveInvestigation: Breakdown;
  /** Null for a member who does not cast. */
  spellSaveDc: Breakdown | null;
  speed: Breakdown;
  /** Total is the range in feet; 0 means no Darkvision. */
  darkvision: Breakdown;
  languages: string[];
  conditions: string[];
}

function entered(value: number): Breakdown {
  return { total: value, components: [{ label: 'Entered by the DM', value }] };
}

function conditionNames(character: Character): string[] {
  const names = activeConditionIds(character)
    .map((id) => getCondition(id)?.name ?? id)
    .filter((n) => !n.toLowerCase().startsWith('exhaustion'));
  const exhaustion = exhaustionLevelOf(character);
  if (exhaustion > 0) names.push(`Exhaustion ${exhaustion}`);
  return names;
}

function importedStats(member: DmPartyMember, character: Character): MemberStats {
  const cls = resolveClass(character);
  const entry = primaryClass(character);
  const species = resolveSpecies(character);
  const classLabel = cls ? `${cls.name}${entry?.level ? ` ${entry.level}` : ''}` : 'No class';
  const hpMax = hitPointMaxOf(character);
  const current = effectiveHp(character);
  return {
    id: member.id,
    name: member.name,
    identity: `${species?.name ?? 'No species'} · ${classLabel} · Level ${character.level}`,
    level: character.level,
    source: 'imported',
    ac: characterArmorClassBreakdown(character),
    hp:
      hpMax === undefined || current === undefined
        ? null
        : { current, max: characterHitPointMaxBreakdown(character), temp: effectiveTempHp(character) },
    passivePerception: passivePerceptionBreakdown(character),
    passiveInsight: passiveSkillBreakdown(character, 'insight'),
    passiveInvestigation: passiveSkillBreakdown(character, 'investigation'),
    spellSaveDc: spellSaveDcBreakdown(character) ?? null,
    speed: speedBreakdown(character),
    darkvision: darkvisionBreakdown(character),
    languages: knownLanguages(character),
    conditions: conditionNames(character),
  };
}

function manualStats(member: DmPartyMember, m: DmManualStats): MemberStats {
  return {
    id: member.id,
    name: member.name,
    identity: `${m.classLabel || 'No class given'} · Level ${m.level}`,
    level: m.level,
    source: 'manual',
    ac: entered(m.ac),
    hp: { current: m.hpCurrent, max: entered(m.hpMax), temp: 0 },
    passivePerception: entered(m.passivePerception),
    passiveInsight: entered(m.passiveInsight),
    passiveInvestigation: entered(m.passiveInvestigation),
    spellSaveDc: m.spellSaveDc === null ? null : entered(m.spellSaveDc),
    speed: entered(m.speed),
    darkvision: entered(m.darkvisionFt),
    languages: m.languages,
    conditions: m.conditions,
  };
}

/** The numbers a DM checks for one party member. Never throws on a stored member. */
export function memberStats(member: DmPartyMember): MemberStats | undefined {
  try {
    if (member.source === 'imported' && member.character) return importedStats(member, member.character);
    if (member.source === 'manual' && member.manual) return manualStats(member, member.manual);
  } catch (err) {
    console.warn('Could not read party member stats:', err);
  }
  return undefined;
}

// ------------------------------------------------------------------ summary

export interface PartySummary {
  size: number;
  /** Total is the sum of every member's level; one component per member. */
  levels: Breakdown;
  /** The sum divided by the party size, rounded down. */
  averageLevel: number;
  /** Members with no Darkvision. */
  withoutDarkvision: string[];
  /** Languages every member knows. */
  sharedLanguages: string[];
  /** Languages at least one member knows. */
  allLanguages: string[];
}

export function partySummary(stats: MemberStats[]): PartySummary {
  const size = stats.length;
  const sum = stats.reduce((acc, s) => acc + s.level, 0);
  const averageLevel = size === 0 ? 0 : Math.floor(sum / size);
  const seen = new Map<string, string>();
  for (const s of stats) for (const l of s.languages) if (!seen.has(l.toLowerCase())) seen.set(l.toLowerCase(), l);
  const shared = [...seen.entries()]
    .filter(([key]) => size > 0 && stats.every((s) => s.languages.some((l) => l.toLowerCase() === key)))
    .map(([, label]) => label);
  return {
    size,
    levels: {
      total: sum,
      components: stats.map((s) => ({ label: s.name, value: s.level })),
      note: size === 0 ? undefined : `${sum} ÷ ${size} members = ${averageLevel} (rounded down)`,
    },
    averageLevel,
    withoutDarkvision: stats.filter((s) => s.darkvision.total <= 0).map((s) => s.name),
    sharedLanguages: shared,
    allLanguages: [...seen.values()],
  };
}

// ------------------------------------------------- export, import, duplicate
const MAX_CAMPAIGN_NAME = 80;

function customIdsUsedBy(campaign: DmCampaign): Set<string> {
  const ids = new Set<string>();
  for (const e of campaign.encounters) {
    for (const id of Object.keys(e.customMonsterSnapshots ?? {})) ids.add(id);
    for (const c of e.combatants) {
      const id = customIdOfKey(c.libraryKey);
      if (id) ids.add(id);
    }
  }
  return ids;
}

/**
 * One campaign as a self-contained DM data document: the campaign plus only the custom monsters its encounters use.
 * It is ordinary DM data, so the settings page's import reads it too (and replaces everything), while
 * `importCampaignAsNew` adds it next to the existing campaigns.
 */
/**
 * `includeSessionZero` defaults to false: the Session Zero sheet (hard/soft limits, private tone notes) is DM-only
 * bookkeeping and is left out of a campaign export unless the DM explicitly ticks the option.
 */
export function campaignExportData(data: DmData, campaignId: string, includeSessionZero = false): DmData | undefined {
  const campaign = data.campaigns.find((c) => c.id === campaignId);
  if (!campaign) return undefined;
  const used = customIdsUsedBy(campaign);
  const exportedCampaign = includeSessionZero || !campaign.ext?.sessionZero
    ? campaign
    : { ...campaign, ext: { ...campaign.ext, sessionZero: undefined } };
  return {
    v: 1,
    campaigns: [exportedCampaign],
    customMonsters: data.customMonsters.filter((m) => used.has(m.id)),
    activeCampaignId: campaign.id,
  };
}

export function exportCampaignJson(data: DmData, campaignId: string, includeSessionZero = false): string | undefined {
  const doc = campaignExportData(data, campaignId, includeSessionZero);
  return doc ? JSON.stringify(doc, null, 2) : undefined;
}

function slug(name: string): string {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s === '' ? 'campaign' : s;
}

/** File name for one campaign's export, for example dm-campaign-curse-of-the-ember-throne-2025-03-14.json. */
export function campaignExportFileName(name: string, now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `dm-campaign-${slug(name)}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** File name for a campaign pack export, for example curse-of-the-ember-throne.campaign-pack.json. */
export function campaignPackFileName(name: string): string {
  return `${slug(name)}.campaign-pack.json`;
}

const NOTE_LINK_FIELDS = ['parentId', 'placeId', 'giverId', 'leaderId'] as const;

/** Point a note's typed links (place, parent, quest giver, faction leader, NPC memberships) at the copies' new ids; a link to a missing note is dropped. */
function remapNoteLinks(note: DmNote, noteIds: Map<string, string>): DmNote {
  const next: DmNote = { ...note };
  for (const f of NOTE_LINK_FIELDS) {
    const old = note[f];
    if (old === undefined) continue;
    const mapped = noteIds.get(old);
    if (mapped) next[f] = mapped;
    else delete next[f];
  }
  if (note.memberships !== undefined) {
    // An NPC's memberships follow the copied places; one whose place is not in the campaign is dropped.
    const kept = note.memberships.flatMap((m) => {
      const mapped = noteIds.get(m.placeId);
      return mapped ? [{ ...m, placeId: mapped }] : [];
    });
    if (kept.length > 0) next.memberships = kept;
    else delete next.memberships;
  }
  if (note.placeIds !== undefined) {
    // A quest's further places follow the copied places; one that is not in the campaign is dropped.
    const kept = note.placeIds.flatMap((id) => {
      const mapped = noteIds.get(id);
      return mapped ? [mapped] : [];
    });
    if (kept.length > 0) next.placeIds = kept;
    else delete next.placeIds;
  }
  if (note.presence !== undefined) {
    // A faction's presence follows the copied places and agents; an entry whose place is gone is dropped, a gone agent is cleared.
    const kept = note.presence.flatMap((p) => {
      const place = noteIds.get(p.placeId);
      if (!place) return [];
      const { npcId, ...rest } = p;
      const agent = npcId === undefined ? undefined : noteIds.get(npcId);
      return [{ ...rest, placeId: place, ...(agent ? { npcId: agent } : {}) }];
    });
    if (kept.length > 0) next.presence = kept;
    else delete next.presence;
  }
  return next;
}

/**
 * A copy of a campaign with new ids on everything that has one (campaign, party members, encounters, combatants,
 * journal entries, awards) and every reference between them remapped. `[[links]]` match by title, so they need no change.
 * `newId` supplies fresh unique strings (for example `crypto.randomUUID`).
 */
export function cloneCampaign(source: DmCampaign, input: { newId: () => string; name: string; now: number }): DmCampaign {
  const { newId, now } = input;
  const memberIds = new Map(source.party.map((m) => [m.id, newId()]));
  const noteIds = new Map(source.journal.map((n) => [n.id, newId()]));
  const encounterIds = new Map(source.encounters.map((e) => [e.id, newId()]));
  const remap = (map: Map<string, string>, id: string | undefined): string | undefined =>
    id === undefined ? undefined : map.get(id);
  const encounters = source.encounters.map((e) => {
    const combatantIds = new Map(e.combatants.map((c) => [c.id, newId()]));
    const groupIds = new Map<string, string>();
    const combatants = e.combatants.map((c): DmCombatant => {
      const next: DmCombatant = { ...c, id: combatantIds.get(c.id) ?? newId() };
      if (c.memberId !== undefined) {
        const m = remap(memberIds, c.memberId);
        if (m) next.memberId = m;
        else delete next.memberId;
      }
      if (c.npcNoteId !== undefined) {
        const n = remap(noteIds, c.npcNoteId);
        if (n) next.npcNoteId = n;
        else delete next.npcNoteId;
      }
      if (c.groupId !== undefined) {
        if (!groupIds.has(c.groupId)) groupIds.set(c.groupId, newId());
        next.groupId = groupIds.get(c.groupId);
      }
      return next;
    });
    const next: DmEncounter = {
      ...e,
      id: encounterIds.get(e.id) ?? newId(),
      combatants,
      activeId: e.activeId === null ? null : (combatantIds.get(e.activeId) ?? null),
    };
    // An imported encounter's place is a journal note: follow its new id, or drop the link.
    if (e.placeId !== undefined) {
      const n = remap(noteIds, e.placeId);
      if (n) next.placeId = n;
      else delete next.placeId;
    }
    if (e.placeIds !== undefined) {
      const kept = e.placeIds.flatMap((id) => remap(noteIds, id) ?? []);
      if (kept.length > 0) next.placeIds = kept;
      else delete next.placeIds;
    }
    if (e.summaryNoteId !== undefined) {
      const n = remap(noteIds, e.summaryNoteId);
      if (n) next.summaryNoteId = n;
      else {
        delete next.summaryNoteId;
        delete next.summaryNoteTitle;
      }
    }
    return next;
  });
  return {
    ...source,
    id: newId(),
    name: cleanName(input.name, 'Campaign'),
    party: source.party.map((m) => ({ ...m, id: memberIds.get(m.id) ?? newId() })),
    encounters,
    activeEncounterId: source.activeEncounterId === null ? null : (encounterIds.get(source.activeEncounterId) ?? null),
    journal: source.journal.map((n) => remapNoteLinks({ ...n, id: noteIds.get(n.id) ?? newId() }, noteIds)),
    awards: (source.awards ?? []).map((a) => ({ ...a, id: awardIdFromUuid(newId()) })),
    // Bastions, ledger lines and wishes point at a party member: follow the member's new id. A bastion whose member
    // is gone drops the link; a ledger line or wish falls back to the party (its typed name is kept).
    ...(source.ext
      ? {
          ext: {
            ...source.ext,
            ...(source.ext.bastions
              ? {
                  bastions: source.ext.bastions.map((b) => {
                    const { memberId, ...rest } = b;
                    const mapped = remap(memberIds, memberId);
                    return { ...rest, id: newId(), ...(mapped ? { memberId: mapped } : {}) };
                  }),
                }
              : {}),
            // A table that belongs to a place follows the copied place (table ids stay: they are scoped to the campaign).
            ...(source.ext.tables
              ? {
                  tables: source.ext.tables.map((t) => {
                    const { placeId, ...rest } = t;
                    const mapped = remap(noteIds, placeId);
                    return mapped ? { ...rest, placeId: mapped } : rest;
                  }),
                }
              : {}),
            // A route follows the copied places (thread ids stay: they are scoped to the campaign); one whose place is gone is dropped.
            ...(source.ext.routes
              ? {
                  routes: source.ext.routes.flatMap((r) => {
                    const fromId = remap(noteIds, r.fromId);
                    const toId = remap(noteIds, r.toId);
                    return fromId && toId ? [{ ...r, fromId, toId }] : [];
                  }),
                }
              : {}),
            ...(source.ext.itemLedger
              ? { itemLedger: source.ext.itemLedger.map((e) => ({ ...e, id: newId(), to: remap(memberIds, e.to) ?? 'party' })) }
              : {}),
            ...(source.ext.wishList
              ? { wishList: source.ext.wishList.map((w) => ({ ...w, id: newId(), who: remap(memberIds, w.who) ?? 'party' })) }
              : {}),
          },
        }
      : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/** Add a copy of a campaign, named "<name> (copy)" (cut to 80 characters), and make it the open campaign. */
export function duplicateCampaign(data: DmData, id: string, input: { newId: () => string; now: number }): DmData {
  const source = data.campaigns.find((c) => c.id === id);
  if (!source) return data;
  const suffix = ' (copy)';
  const name = `${source.name.slice(0, MAX_CAMPAIGN_NAME - suffix.length)}${suffix}`;
  const copy = cloneCampaign(source, { newId: input.newId, name, now: input.now });
  return { ...data, campaigns: [...data.campaigns, copy], activeCampaignId: copy.id };
}

/**
 * Add every campaign of an imported document next to the existing ones, with new ids so nothing collides.
 * Custom monsters are merged by id and an existing monster wins. The last added campaign becomes the open one.
 */
export function importCampaignAsNew(
  data: DmData,
  incoming: DmData,
  input: { newId: () => string; now: number },
): { data: DmData; added: number } {
  if (incoming.campaigns.length === 0) return { data, added: 0 };
  const copies = incoming.campaigns.map((c) => cloneCampaign(c, { newId: input.newId, name: c.name, now: input.now }));
  const known = new Set(data.customMonsters.map((m) => m.id));
  const customMonsters = [...data.customMonsters, ...incoming.customMonsters.filter((m) => !known.has(m.id))];
  return {
    data: { ...data, campaigns: [...data.campaigns, ...copies], customMonsters, activeCampaignId: copies[copies.length - 1].id },
    added: copies.length,
  };
}

/** Put back a campaign that was just deleted (the Undo for Delete) at its old position. Does nothing when its id exists. */
export function restoreCampaign(data: DmData, campaign: DmCampaign, index: number, wasActive: boolean): DmData {
  if (data.campaigns.some((c) => c.id === campaign.id)) return data;
  const campaigns = [...data.campaigns];
  campaigns.splice(Math.min(Math.max(0, index), campaigns.length), 0, campaign);
  return { ...data, campaigns, activeCampaignId: wasActive || data.activeCampaignId === null ? campaign.id : data.activeCampaignId };
}

/** Put back a party member that was just removed (the Undo for Remove) at its old position. Does nothing when its id exists. */
export function restoreMember(data: DmData, campaignId: string, member: DmPartyMember, index: number, now: number): DmData {
  return mapCampaign(data, campaignId, (c) => {
    if (c.party.some((m) => m.id === member.id)) return c;
    const party = [...c.party];
    party.splice(Math.min(Math.max(0, index), party.length), 0, member);
    return { ...c, updatedAt: now, party };
  });
}
