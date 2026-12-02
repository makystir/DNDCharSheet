/**
 * Storage meter and version snapshots for Dungeon Master data. Reliability tooling, not a game rule.
 *
 * - The meter adds up the size of every `dnd-dm-*` key in localStorage and compares it with a nominal 5 MB budget.
 *   Browsers differ, so it is only an estimate.
 * - A snapshot is a gzip-compressed copy of all DM data, kept under one key. At most `MAX_SNAPSHOTS` are kept (the
 *   oldest is dropped), and none are kept when the browser has no gzip support or has no room: the callers then fall
 *   back to the download backup.
 */
import type { DmData } from '../types/dm';
import { isGzipSupported } from '../logic/gzip';
import { decodeSharePayload, encodeSharePayload } from '../logic/share-codec';
import { parseDmData } from '../logic/dm-sanitize';
import { dmDataToJson } from './dm-store';
import { getItem, setItem } from './local-storage';

export const DM_SNAPSHOTS_KEY = 'dnd-dm-snapshots';
export const MAX_SNAPSHOTS = 3;
/** Nominal localStorage budget. Most browsers allow about 5 million characters per origin. */
export const STORAGE_BUDGET_BYTES = 5 * 1024 * 1024;
/** The meter turns amber at this share of the budget. */
export const STORAGE_WARN_FRACTION = 0.8;
/** localStorage holds UTF-16 text, so each character counts as 2 bytes. */
const BYTES_PER_CHAR = 2;

export interface StorageKeyUse {
  key: string;
  bytes: number;
}

export interface StorageEstimate {
  keys: StorageKeyUse[];
  totalBytes: number;
  budgetBytes: number;
  /** 0 to 1 (can exceed 1 when over budget). */
  fraction: number;
  warn: boolean;
}

/** Estimate from a key/value list. Pure, so it can be tested without a browser. */
export function estimateFromEntries(entries: ReadonlyArray<readonly [string, string]>): StorageEstimate {
  const keys = entries
    .filter(([key]) => key.startsWith('dnd-dm-'))
    .map(([key, value]) => ({ key, bytes: (key.length + value.length) * BYTES_PER_CHAR }))
    .sort((a, b) => b.bytes - a.bytes);
  const totalBytes = keys.reduce((s, k) => s + k.bytes, 0);
  const fraction = totalBytes / STORAGE_BUDGET_BYTES;
  return { keys, totalBytes, budgetBytes: STORAGE_BUDGET_BYTES, fraction, warn: fraction >= STORAGE_WARN_FRACTION };
}

/** Read the DM keys from localStorage and estimate their size. */
export function estimateDmStorage(): StorageEstimate {
  const entries: Array<[string, string]> = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === null || !key.startsWith('dnd-dm-')) continue;
      entries.push([key, localStorage.getItem(key) ?? '']);
    }
  } catch {
    // Storage unavailable: report an empty meter.
  }
  return estimateFromEntries(entries);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface DmSnapshot {
  /** When the snapshot was taken (ms since epoch). */
  at: number;
  /** Why, for example "Before import". */
  label: string;
  /** The encoded, compressed DM data (share-codec envelope). */
  gz: string;
}

/** Add a snapshot, newest last, dropping the oldest past the limit. */
export function rotateSnapshots(list: readonly DmSnapshot[], entry: DmSnapshot): DmSnapshot[] {
  return [...list, entry].slice(-MAX_SNAPSHOTS);
}

function isSnapshot(v: unknown): v is DmSnapshot {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.at === 'number' && Number.isFinite(s.at) && typeof s.label === 'string' && typeof s.gz === 'string';
}

/** The stored snapshots, oldest first. A damaged value gives an empty list. */
export function listSnapshots(): DmSnapshot[] {
  const raw = getItem(DM_SNAPSHOTS_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSnapshot).slice(-MAX_SNAPSHOTS) : [];
  } catch {
    return [];
  }
}

/**
 * Keep a compressed copy of the data. Returns false (and keeps nothing new) when the data is empty, the browser has no
 * gzip support, or there is no room; the caller can then offer the download backup instead.
 */
export async function takeSnapshot(data: DmData, label: string, now: number): Promise<boolean> {
  if (data.campaigns.length === 0 && data.customMonsters.length === 0) return false;
  if (!isGzipSupported()) return false;
  try {
    const gz = await encodeSharePayload(dmDataToJson(data));
    const list = rotateSnapshots(listSnapshots(), { at: now, label: label.slice(0, 60), gz });
    return setItem(DM_SNAPSHOTS_KEY, JSON.stringify(list)).ok;
  } catch {
    return false;
  }
}

/** The DM data of one snapshot (by list position), or undefined when it cannot be read. */
export async function readSnapshot(index: number): Promise<DmData | undefined> {
  const entry = listSnapshots()[index];
  if (!entry) return undefined;
  const decoded = await decodeSharePayload(entry.gz);
  if (!decoded.ok) return undefined;
  const parsed = parseDmData(decoded.json);
  return parsed.ok ? parsed.data : undefined;
}
