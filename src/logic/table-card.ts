/**
 * Table card (FEAT-010, report O17): the handful of numbers a DM or a tablemate asks for, as a compact
 * card that can be sent as a short link or copied as plain text for a chat app.
 *
 * Every number comes from an existing breakdown function (no new rules). Resistances are NOT computed
 * (report section 7); the card does not list them. The field list is the single constant
 * `TABLE_CARD_FIELDS`, so the fields can be adjusted in one place.
 *
 * The card inside a link is UNTRUSTED data: `sanitizeTableCard` bounds every string, number and list.
 */
import type { Character } from '../types/character';
import type { Breakdown } from './breakdown';
import { formatSigned } from './breakdown';
import { proficiencyBonusBreakdown } from './abilities';
import { characterArmorClassBreakdown } from './armor-class';
import { characterHitPointMaxBreakdown } from './hit-points-state';
import { passivePerceptionBreakdown, passiveSkillBreakdown } from './passive-checks';
import { perClassSpellcasting } from './spellcasting';
import { darkvisionBreakdown, resolveSize, resolveSpecies, speedBreakdown } from './species';
import { knownLanguages } from './languages';
import { primaryClass, resolveClass } from './classes';

/** One field of the card: a label, the shown value, and the breakdown behind it when there is one. */
export interface TableCardField {
  id: string;
  label: string;
  value: string;
  breakdown?: Breakdown;
}

export interface TableCard {
  name: string;
  /** Species, class and level on one line. */
  subtitle: string;
  fields: TableCardField[];
}

/**
 * The fields on the card, in order. Edit this list to change what the card shows. `spellSaveDc` and
 * `spellAttack` expand to one field per spellcasting class (none for a non-caster).
 */
export const TABLE_CARD_FIELDS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'ac', label: 'AC' },
  { id: 'hp', label: 'HP max' },
  { id: 'speed', label: 'Speed' },
  { id: 'passivePerception', label: 'Passive Perception' },
  { id: 'passiveInsight', label: 'Passive Insight' },
  { id: 'passiveInvestigation', label: 'Passive Investigation' },
  { id: 'spellSaveDc', label: 'Spell save DC' },
  { id: 'spellAttack', label: 'Spell attack' },
  { id: 'languages', label: 'Languages' },
  { id: 'darkvision', label: 'Darkvision' },
  { id: 'proficiency', label: 'Proficiency bonus' },
  { id: 'size', label: 'Size' },
];

/** Build the card for a character from the existing breakdown functions. */
export function buildTableCard(character: Character): TableCard {
  const species = resolveSpecies(character);
  const cls = resolveClass(character);
  const level = primaryClass(character)?.level;
  const subtitle = [species?.name ?? 'No species', `${cls ? cls.name : 'No class'}${level ? ` ${level}` : ''}`, `Level ${character.level}`].join(' Â· ');

  const fields: TableCardField[] = [];
  const add = (id: string, label: string, value: string, breakdown?: Breakdown) => {
    fields.push({ id, label, value, ...(breakdown ? { breakdown } : {}) });
  };
  for (const { id, label } of TABLE_CARD_FIELDS) {
    switch (id) {
      case 'ac': {
        const b = characterArmorClassBreakdown(character);
        add(id, label, String(b.total), b);
        break;
      }
      case 'hp': {
        const b = characterHitPointMaxBreakdown(character);
        add(id, label, String(b.total), b);
        break;
      }
      case 'speed': {
        const b = speedBreakdown(character);
        add(id, label, `${b.total} ft`, b);
        break;
      }
      case 'passivePerception': {
        const b = passivePerceptionBreakdown(character);
        add(id, label, String(b.total), b);
        break;
      }
      case 'passiveInsight': {
        const b = passiveSkillBreakdown(character, 'insight');
        add(id, label, String(b.total), b);
        break;
      }
      case 'passiveInvestigation': {
        const b = passiveSkillBreakdown(character, 'investigation');
        add(id, label, String(b.total), b);
        break;
      }
      case 'spellSaveDc':
      case 'spellAttack': {
        for (const s of perClassSpellcasting(character)) {
          const b = id === 'spellSaveDc' ? s.saveDc : s.attack;
          add(`${id}:${s.classId}`, `${label} (${s.className})`, id === 'spellSaveDc' ? String(b.total) : formatSigned(b.total), b);
        }
        break;
      }
      case 'languages': {
        const langs = knownLanguages(character);
        add(id, label, langs.length > 0 ? langs.join(', ') : 'None');
        break;
      }
      case 'darkvision': {
        const b = darkvisionBreakdown(character);
        add(id, label, b.total > 0 ? `${b.total} ft` : 'None', b.total > 0 ? b : undefined);
        break;
      }
      case 'proficiency': {
        const b = proficiencyBonusBreakdown(character.level);
        add(id, label, formatSigned(b.total), b);
        break;
      }
      case 'size': {
        const size = resolveSize(character);
        add(id, label, size ? size.charAt(0).toUpperCase() + size.slice(1) : 'Not chosen');
        break;
      }
    }
  }
  return { name: character.name.trim() || 'Unnamed Character', subtitle, fields };
}

/** The card as plain lines for a chat app: the name, the subtitle, then one "Label: value" line per field. */
export function tableCardText(card: TableCard): string {
  return [card.name, card.subtitle, ...card.fields.map((f) => `${f.label}: ${f.value}`)].join('\n');
}

const MAX_TEXT = 300;
const MAX_FIELDS = 40;
const MAX_COMPONENTS = 30;

function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.length <= MAX_TEXT ? v : undefined;
}

function sanitizeBreakdown(v: unknown): Breakdown | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.total !== 'number' || !Number.isFinite(o.total) || !Array.isArray(o.components)) return undefined;
  const components = [];
  for (const c of o.components.slice(0, MAX_COMPONENTS)) {
    if (!c || typeof c !== 'object') continue;
    const label = text((c as Record<string, unknown>).label);
    const value = (c as Record<string, unknown>).value;
    if (label !== undefined && typeof value === 'number' && Number.isFinite(value)) components.push({ label, value });
  }
  const note = text(o.note);
  return { total: o.total, components, ...(note ? { note } : {}) };
}

/** Validate an untrusted card from a link payload. Returns undefined when it is not a usable card. */
export function sanitizeTableCard(v: unknown): TableCard | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const name = text(o.name);
  const subtitle = text(o.subtitle);
  if (name === undefined || subtitle === undefined || !Array.isArray(o.fields)) return undefined;
  const fields: TableCardField[] = [];
  for (const f of o.fields.slice(0, MAX_FIELDS)) {
    if (!f || typeof f !== 'object') continue;
    const r = f as Record<string, unknown>;
    const id = text(r.id);
    const label = text(r.label);
    const value = text(r.value);
    if (id === undefined || label === undefined || value === undefined) continue;
    const breakdown = sanitizeBreakdown(r.breakdown);
    fields.push({ id, label, value, ...(breakdown ? { breakdown } : {}) });
  }
  return { name, subtitle, fields };
}

/** Read the card (and snapshot date) out of a decoded link payload, or undefined for an ordinary link. */
export function parseTableCardPayload(json: string): { card: TableCard; sharedAt?: string } | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  if (!('tableCard' in o)) return undefined;
  const card = sanitizeTableCard(o.tableCard);
  if (!card) return undefined;
  const sharedAt = typeof o.sharedAt === 'string' && o.sharedAt.length <= 40 && !Number.isNaN(Date.parse(o.sharedAt)) ? o.sharedAt : undefined;
  return { card, ...(sharedAt ? { sharedAt } : {}) };
}
