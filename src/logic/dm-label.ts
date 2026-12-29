/**
 * The label a player remembers for their DM or campaign (A4, option 1). It is only a short text and
 * the date the player last copied a link: nothing is sent anywhere and nothing is shared. It lives in
 * its own browser key, keyed by character id, so it is not part of the character, the export file or
 * any share code (no format change). No game rules are involved.
 */
import { getItem, setItem } from '../storage/local-storage';

export const DM_LABEL_KEY = 'dnd-dm-labels';
export const DM_LABEL_MAX = 60;

export interface DmLabelRecord {
  label: string;
  /** When the player last copied or sent a link for this character (epoch ms), or null. */
  sentAt: number | null;
}

type Store = Record<string, DmLabelRecord>;

export function cleanDmLabel(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, DM_LABEL_MAX);
}

function readStore(): Store {
  const raw = getItem(DM_LABEL_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Store = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const label = typeof v.label === 'string' ? cleanDmLabel(v.label) : '';
      const sentAt = typeof v.sentAt === 'number' && Number.isFinite(v.sentAt) ? v.sentAt : null;
      if (label !== '' || sentAt !== null) out[id] = { label, sentAt };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadDmLabel(characterId: string): DmLabelRecord {
  return readStore()[characterId] ?? { label: '', sentAt: null };
}

export function saveDmLabel(characterId: string, record: DmLabelRecord): void {
  const store = readStore();
  const label = cleanDmLabel(record.label);
  if (label === '' && record.sentAt === null) delete store[characterId];
  else store[characterId] = { label, sentAt: record.sentAt };
  setItem(DM_LABEL_KEY, JSON.stringify(store));
}
