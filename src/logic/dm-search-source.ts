/**
 * A tiny live feed of the Dungeon Master data to the command palette. The palette sits outside the DM shell (it is
 * shared with the player app), so the shell publishes the open data here and the palette reads it. Nothing is stored
 * or sent anywhere: it is the same in-memory object the DM pages already hold.
 */
import { useSyncExternalStore } from 'react';
import type { DmData } from '../types/dm';
import { activeCampaign } from './dm-campaign';
import { buildPlayIndex, type PlayIndex } from './dm-play-search';

let current: DmData | null = null;
const listeners = new Set<() => void>();

/** Publish the DM data the palette should search, or null when the DM workspace is closed. */
export function publishDmSearchSource(data: DmData | null): void {
  if (current === data) return;
  current = data;
  for (const l of listeners) l();
}

export function getDmSearchSource(): DmData | null {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The DM data being published, or null outside the DM workspace. */
export function useDmSearchSource(): DmData | null {
  return useSyncExternalStore(subscribe, getDmSearchSource, getDmSearchSource);
}

/** The browser event the palette raises to open a DM search result; the DM shell listens for it. */
export const DM_OPEN_EVENT = 'dm-open';

export type DmOpenKind = 'journal' | 'creature' | 'table' | 'thread' | 'encounter';

export interface DmOpenDetail {
  kind: DmOpenKind;
  /** Journal note id, Library key, table id, story thread id, or encounter id. */
  id: string;
}
/** The browser event that opens the DM lookup overlay (Ctrl+Shift+K, or the palette command DM lookup); the DM shell listens for it. */
export const DM_LOOKUP_EVENT = 'dm-lookup';
/** The unified Play search index of the open campaign (cached on its journal), or null outside the DM workspace or without a campaign. */
export function getDmPlayIndex(): PlayIndex | null {
  const campaign = current ? activeCampaign(current) : undefined;
  return campaign ? buildPlayIndex(campaign) : null;
}
