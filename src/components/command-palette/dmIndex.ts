import type { DmData } from '../../types/dm';
import { builtInMonsters, typeOf } from '../../logic/dm-library';
import { activeCampaign } from '../../logic/dm-campaign';
import { tablesOf } from '../../logic/dm-tables';
import { threadSearchText, threadsOf } from '../../logic/dm-threads';
import { DM_PAGE_INFO, DM_RULE_GATED_PAGES } from '../../logic/dm-mode';
import { rulesOf } from '../../logic/dm-rules';
import { menuSearchTexts } from '../../logic/dm-journal';
import { placeKindLabel } from '../../logic/dm-pack';
import { isPlayerVisible } from '../../logic/dm-visibility';
import { buildDmPageEntry } from './searchIndex';
import type { DmEntityDisplayData, SearchableEntity } from './searchIndex';

/** Journal bodies are indexed up to this many characters, so one long note cannot slow every keystroke. */
export const MAX_INDEXED_BODY = 20000;

const KIND_LABEL: Record<string, string> = {
  session: 'Session note',
  npc: 'NPC',
  location: 'Location',
  quest: 'Quest',
  note: 'Note',
  faction: 'Faction',
};

const SUMMARY_CHARS = 120;

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function entity(
  type: 'journal' | 'creature' | 'table' | 'thread',
  rawId: string,
  name: string,
  searchText: string,
  display: Omit<DmEntityDisplayData, 'type' | 'entityType'>,
): SearchableEntity {
  return {
    id: `dm-${type}-${rawId}`,
    name,
    type,
    searchText: searchText.toLowerCase(),
    displayData: { type: 'dm-entity', entityType: type, ...display },
  };
}

let creatureCache: SearchableEntity[] | undefined;

/** The built-in creatures as palette entries. Built once: they never change. */
function builtInCreatureEntities(): SearchableEntity[] {
  creatureCache ??= builtInMonsters()
    // The same creature appears as an NPC block and a Monster Manual entry: the Monster Manual one is searched.
    .filter((m) => m.origin !== 'npc')
    .map((m) => creatureEntity(m.key, m.name, `${m.cr !== null ? `CR ${m.cr}` : 'CR ?'} · ${typeOf(m) || 'Creature'} · ${m.source}`, m.creatureType));
  return creatureCache;
}

function creatureEntity(key: string, name: string, summary: string, creatureType: string): SearchableEntity {
  return entity('creature', key, name, `${name} ${creatureType} ${summary}`, { target: key, summary, detail: summary });
}

/**
 * Everything the palette can find in the Dungeon Master's data: the open campaign's journal entries (title and body),
 * its tables, and the creatures of the Library (built-in and custom). Prices are not indexed: the catalog is large
 * and the Prices page has its own search.
 */
export function buildDmEntities(data: DmData): SearchableEntity[] {
  const campaign = activeCampaign(data);
  const out: SearchableEntity[] = [];
  // Pages tied to an optional rule get their "Go to" entry only while the open campaign has the rule on.
  const rules = rulesOf(campaign);
  for (const info of DM_PAGE_INFO) {
    const rule = DM_RULE_GATED_PAGES[info.id];
    if (rule && rules[rule]) out.push(buildDmPageEntry(info));
  }
  for (const n of campaign?.journal ?? []) {
    const kind = KIND_LABEL[n.kind] ?? n.kind;
    const body = n.body.slice(0, MAX_INDEXED_BODY);
    out.push(
      entity('journal', n.id, n.title || 'Untitled', `${n.title} ${(n.aliases ?? []).join(' ')} ${(n.tags ?? []).join(' ')} ${n.placeKind ? placeKindLabel(n.placeKind) : ''} ${menuSearchTexts(n).join(' ')} ${n.playerText ?? ''} ${isPlayerVisible(n) ? 'players' : ''} ${kind} ${body}`, {
        target: n.id,
        summary: `${kind}${body.trim() ? ` · ${oneLine(body, SUMMARY_CHARS)}` : ''}`,
        detail: oneLine(body, 600),
      }),
    );
  }
  for (const t of tablesOf(campaign)) {
    const rows = t.rows.map((r) => r.text).join(' ');
    out.push(
      entity('table', t.id, t.name, `${t.name} table ${rows}`, {
        target: t.id,
        summary: `Table · ${t.rows.length} ${t.rows.length === 1 ? 'row' : 'rows'}`,
        detail: oneLine(rows, 600),
      }),
    );
  }
  // Story threads: name, kind, description and states are searched; selecting one opens it on the Journal page.
  for (const t of threadsOf(campaign)) {
    out.push(
      entity('thread', t.id, t.name, `${threadSearchText(t)} story thread`, {
        target: t.id,
        summary: `Story thread, ${t.kind}, ${t.currentState}`,
        detail: oneLine(`${t.description} States: ${t.states.join(', ')}. Now: ${t.currentState}.`, 600),
      }),
    );
  }
  for (const m of data.customMonsters) {
    out.push(creatureEntity(`custom:${m.id}`, m.name, `CR ${m.cr || '?'} · ${m.creatureType} · Custom monster`, m.creatureType));
  }
  out.push(...builtInCreatureEntities());
  return out;
}
