/**
 * Import service: adds a character parsed from a file as a NEW record.
 *
 * Bug fixed here: `importFromJSON` returns `id: ''` ("the manager mints a fresh id"),
 * but the manager's `adoptCharacter` saved the record as-is and the store `put()`s under
 * the key it is given, so every import landed on key '' and the next import replaced the
 * previous one while the portrait (keyed by the same id) stayed behind.
 *
 * Contract: always a fresh id, never touches an existing record, its portrait or the
 * active-character pointer, an automatic snapshot is taken first, a name that already
 * exists gets an " (imported)" suffix. App data, no game mechanics.
 */

import type { Character } from '../types/character';
import { newCharacterId, saveCharacter } from './character-store';
import { listSummaries } from './character-manager';
import { getPortraitStore } from './portrait-store';
import { base64ToBlob } from './portrait-codec';
import { restoreCompanionPortraits } from './companion-portraits';
import { getSnapshotStore } from './snapshot-store';
import { takeSnapshot } from './snapshot-service';

/** The name to store: unchanged unless it collides (case-insensitive) with `taken`. */
export function uniqueImportedName(name: string, taken: Iterable<string>): string {
  const used = new Set<string>();
  for (const n of taken) used.add(n.trim().toLowerCase());
  if (!used.has(name.trim().toLowerCase())) return name;
  const base = `${name} (imported)`;
  if (!used.has(base.trim().toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const candidate = `${name} (imported ${i})`;
    if (!used.has(candidate.trim().toLowerCase())) return candidate;
  }
}

export interface ImportPayload {
  character: Character;
  portraitDataUrl?: string;
  companionPortraits?: Record<string, string>;
}

/**
 * Add imported characters as new records. Takes the automatic snapshot first, then
 * writes. Returns the saved characters in order.
 */
export async function addImportedCharacters(payloads: ImportPayload[]): Promise<Character[]> {
  // Safety net: a snapshot of the current roster before anything is written.
  await takeSnapshot(getSnapshotStore());

  const names = (await listSummaries()).map((s) => s.name);
  const saved: Character[] = [];
  for (const p of payloads) {
    const now = Date.now();
    const name = uniqueImportedName(p.character.name, names);
    names.push(name);
    const record = await saveCharacter({
      ...p.character,
      id: newCharacterId(),
      name,
      createdAt: now,
      updatedAt: now,
    });
    saved.push(record);
    // Portraits belong to the NEW id; a file without one adds none.
    if (p.portraitDataUrl) {
      const blob = base64ToBlob(p.portraitDataUrl);
      if (blob) await getPortraitStore().savePortrait(record.id, blob);
    }
    await restoreCompanionPortraits(record, p.companionPortraits);
  }
  return saved;
}
