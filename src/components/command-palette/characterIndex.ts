import type { Character } from '../../types/character';
import { classFeaturesByLevelTagged } from '../../logic/classes';
import { characterFeats } from '../../logic/feats';
import { resolveSpecies, speciesTraits } from '../../logic/species';
import { alwaysPreparedSpells } from '../../logic/spellcasting';
import { playerNotesOf } from '../../logic/player-notes';
import {
  resolveArmorTooltip,
  resolveClassFeatureTooltip,
  resolveFeatTooltip,
  resolveItemTooltip,
  resolveSpeciesTraitTooltip,
  resolveSpellTooltip,
  resolveWeaponTooltip,
} from '../../logic/tooltip-content';
import type { TooltipContent } from '../../logic/tooltip-content';
import type { CharacterEntityDisplayData, SearchableEntity } from './searchIndex';

// ─── Character-bound palette entries (FEAT-007, O14) ─────────────────────────
//
// Everything the open character has: its spells, class and species features, feats, inventory items and player
// notes. Each entry carries the SAME full text the content tooltips show (the resolve*Tooltip functions), so
// selecting one reads the whole description in the palette's existing detail view. No new page, and Spells >
// Browse stays the place to browse the whole catalog: only spells this character knows are indexed here.
// Presentation only; no game rule is involved.

/** Note bodies are indexed up to this many characters (a note is already capped at 2000 by player-notes.ts). */
const MAX_INDEXED_TEXT = 20000;
const SUMMARY_CHARS = 120;

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

type CharacterEntityType = CharacterEntityDisplayData['entityType'];

function entity(
  type: CharacterEntityType,
  rawId: string,
  name: string,
  content: TooltipContent,
  summary?: string,
): SearchableEntity {
  const text = content.sections.map((s) => s.text).join(' ').slice(0, MAX_INDEXED_TEXT);
  return {
    id: `character-${type}-${rawId}`,
    name,
    type,
    searchText: `${name} ${text}`.toLowerCase(),
    displayData: {
      type: 'character-entity',
      entityType: type,
      summary: summary ?? oneLine(content.sections[0]?.text ?? '', SUMMARY_CHARS),
      sections: content.sections,
    },
  };
}

function spellEntities(character: Character): SearchableEntity[] {
  const ids = new Set<string>();
  const byClass = character.spellcasting?.byClass ?? {};
  for (const sel of Object.values(byClass)) {
    for (const id of [...(sel.cantrips ?? []), ...(sel.prepared ?? []), ...(sel.spellbook ?? [])]) ids.add(id);
  }
  for (const id of alwaysPreparedSpells(character)) ids.add(id);
  for (const id of Object.values(character.spellcasting?.mysticArcana ?? {})) if (id) ids.add(id);
  const out: SearchableEntity[] = [];
  for (const id of ids) {
    const content = resolveSpellTooltip(id);
    if (content) out.push(entity('spell', id, content.title, content));
  }
  return out;
}

function featureEntities(character: Character): SearchableEntity[] {
  const out: SearchableEntity[] = [];
  const seen = new Set<string>();
  for (const group of classFeaturesByLevelTagged(character).values()) {
    for (const { feature, classId, className, subclassName } of group) {
      // ASI / Epic Boon placeholders appear as feats once chosen.
      if (feature.kind === 'asi-marker') continue;
      const key = `${classId}-${subclassName ?? ''}-${feature.level}-${feature.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const content = resolveClassFeatureTooltip(feature, subclassName ? `${className} (${subclassName})` : className);
      out.push(entity('feature', key, feature.name, content));
    }
  }
  const speciesName = resolveSpecies(character)?.name;
  for (const trait of speciesTraits(character)) {
    const content = resolveSpeciesTraitTooltip(trait, speciesName);
    out.push(entity('feature', `species-${trait.name}`, trait.name, content));
  }
  return out;
}

function featEntities(character: Character): SearchableEntity[] {
  const out: SearchableEntity[] = [];
  const seen = new Set<string>();
  for (const sel of characterFeats(character)) {
    if (seen.has(sel.featId)) continue;
    seen.add(sel.featId);
    const content = resolveFeatTooltip(sel.featId);
    if (content) out.push(entity('feat', sel.featId, content.title, content));
  }
  return out;
}

function itemEntities(character: Character): SearchableEntity[] {
  const out: SearchableEntity[] = [];
  for (const item of character.inventory ?? []) {
    const base = resolveWeaponTooltip(item) ?? resolveArmorTooltip(item) ?? resolveItemTooltip(item);
    const title = base?.title ?? item.name;
    if (!title) continue;
    const sections = [...(base?.sections ?? [])];
    if (item.notes?.trim()) sections.push({ label: 'Notes', text: item.notes.trim() });
    if (sections.length === 0) sections.push({ label: 'Item', text: `${title}, quantity ${item.quantity}` });
    out.push(entity('item', item.id, title, { title, sections }));
  }
  return out;
}

function noteEntities(character: Character): SearchableEntity[] {
  return playerNotesOf(character).map((n) => {
    const firstLine = n.text.split('\n').find((l) => l.trim() !== '') ?? n.text;
    const name = oneLine(firstLine, 60);
    const when = n.at ? new Date(n.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Date not recorded';
    return entity('note', n.id, name, { title: name, sections: [{ label: 'Note', text: n.text }, { label: 'Written', text: when }] }, `${oneLine(n.text, SUMMARY_CHARS)}`);
  });
}

/** The palette entries built from the open character (not the whole catalog). */
export function buildCharacterEntities(character: Character): SearchableEntity[] {
  return [
    ...spellEntities(character),
    ...featureEntities(character),
    ...featEntities(character),
    ...itemEntities(character),
    ...noteEntities(character),
  ];
}
