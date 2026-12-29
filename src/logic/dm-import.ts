/**
 * Read a player's character into DM mode from whatever the player sent: a full
 * share link (`https://.../#view/<code>`), the bare code after `#view/`, or the
 * text of an exported character file. The input is untrusted; decoding and
 * validation reuse the share viewer's path (size caps, bounded gunzip, the
 * character importer), so a bad paste yields a message, never a crash.
 */
import type { Character } from '../types/character';
import { hasPrefix as hasAwardPrefix } from './dm-awards';
import { decodeSharePayload } from './share-codec';
import { validateSharedPayload } from './share-validate';
import { parseTableCardPayload } from './table-card';
import { VIEW_ROUTE_PREFIX } from './view-route';

export type ImportResult = { ok: true; character: Character } | { ok: false; error: string };

const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

/** The share code inside a pasted link or a bare code, or null when there is none. */
export function extractShareCode(input: string): string | null {
  const text = input.trim();
  const marker = `#${VIEW_ROUTE_PREFIX}/`;
  const at = text.indexOf(marker);
  const code = (at >= 0 ? text.slice(at + marker.length) : text).trim();
  return CODE_PATTERN.test(code) ? code : null;
}

export async function importCharacterFromText(input: string): Promise<ImportResult> {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Paste a share link, a share code, or an exported character file.' };

  if (hasAwardPrefix(text)) return { ok: false, error: "That is an award code. Paste it on a player's Level Up page." };
  if (text.startsWith('{')) {
    const validated = validateSharedPayload(text);
    return validated.ok ? validated : { ok: false, error: validated.error };
  }

  const code = extractShareCode(text);
  if (code === null) {
    return { ok: false, error: 'That does not look like a share link. Ask the player to press Copy link for my DM in Settings, Data & Backup.' };
  }
  const decoded = await decodeSharePayload(code);
  if (!decoded.ok) return { ok: false, error: decoded.error };
  // An old short card link (no longer made) holds a few numbers, not a character, so it cannot become a party member.
  if (parseTableCardPayload(decoded.json)) {
    return { ok: false, error: 'That is an old short card link: it has only a few numbers, not the whole sheet. Ask the player to press Copy link for my DM in Settings, Data & Backup.' };
  }
  const validated = validateSharedPayload(decoded.json);
  return validated.ok ? validated : { ok: false, error: validated.error };
}

/**
 * Every share link in a pasted message (A4, option 2): one per line, or several in one chat message.
 * Only `#view/<code>` links count, so ordinary words in the message are ignored. Repeated links are
 * read once. A single link, a bare code or file text gives fewer than two results, and the caller then
 * uses the one-link path.
 */
export function extractShareLinks(input: string): string[] {
  const found = new Set<string>();
  const pattern = new RegExp(`#${VIEW_ROUTE_PREFIX}/([A-Za-z0-9_-]+)`, 'g');
  for (const m of input.matchAll(pattern)) found.add(m[1]);
  return [...found];
}

export interface ManyImportResult {
  characters: Character[];
  /** One message per link that could not be read, numbered by its place in the message. */
  failures: string[];
}

/** Read each link on its own: one bad link never stops the others. */
export async function importCharactersFromLinks(codes: string[]): Promise<ManyImportResult> {
  const characters: Character[] = [];
  const failures: string[] = [];
  for (const [i, code] of codes.entries()) {
    const r = await importCharacterFromText(code);
    if (r.ok) characters.push(r.character);
    else failures.push(`Link ${i + 1}: ${r.error}`);
  }
  return { characters, failures };
}
