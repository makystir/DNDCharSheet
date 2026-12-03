/**
 * Building and sending a read-only share link (UX report P21).
 *
 * Browsers differ on how a page may copy or share after an `await`. Safari on iPhone and iPad is the
 * strict one: it only lets the clipboard or the share sheet open while the tap that asked for it is
 * still "active", and compressing a character is asynchronous. Nothing here assumes which browser it
 * runs in. Every capability is feature-detected, every call is wrapped, and each helper reports an
 * outcome instead of throwing, so the screen can always fall back to showing the link to copy by hand.
 * No game rules are involved.
 */
import type { Character } from '../types/character';
import { exportCharacter } from '../storage/export-import';
import { decodeSharePayload, encodeSharePayload } from './share-codec';
import { SHARE_HARD_LIMIT, SHARE_SOFT_LIMIT, classifyLinkLength, trimForLink } from './share-portrait';
import { withoutPlayerNotes } from './player-notes';
import { validateSharedPayload } from './share-validate';
import { buildTableCard } from './table-card';
import { formatViewHref, parseViewRoute } from './view-route';

/** The link plus when its snapshot was taken (ISO 8601). */
export interface BuiltShareLink {
  href: string;
  sharedAt: string;
}

/**
 * Build the `#view/...` link for a character: the export with the portraits left out (to keep the link
 * short) and a `sharedAt` timestamp so the viewer can say how old the snapshot is. Links made before
 * this field existed still decode: the viewer treats a missing `sharedAt` as "date not recorded".
 */
export async function buildShareLink(
  character: Character,
  where: { origin: string; pathname: string } = location,
  now: () => Date = () => new Date(),
  options: { includeNotes?: boolean; transfer?: boolean } = {},
): Promise<BuiltShareLink> {
  // Notes are included unless the player chose to leave them out (UX report P27); never dropped silently.
  const source = options.includeNotes === false ? withoutPlayerNotes(character) : character;
  const envelope = await exportCharacter(source, character.id);
  const trimmed = trimForLink(envelope);
  const sharedAt = now().toISOString();
  const parsed: unknown = JSON.parse(trimmed);
  const withDate = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...(parsed as Record<string, unknown>), sharedAt, ...(options.transfer ? { transfer: true } : {}) } : parsed;
  const encoded = await encodeSharePayload(JSON.stringify(withDate));
  return { href: formatViewHref(where.origin, where.pathname, encoded), sharedAt };
}

/**
 * Build a short card link (FEAT-010, O17): the payload holds only the table card (a few numbers and
 * their breakdowns), not the whole character, so the link stays small. The `tableCard` key is the flag:
 * a viewer that finds it shows the compact card. Links without it decode exactly as before.
 */
export async function buildTableCardLink(
  character: Character,
  where: { origin: string; pathname: string } = location,
  now: () => Date = () => new Date(),
): Promise<BuiltShareLink> {
  const sharedAt = now().toISOString();
  const encoded = await encodeSharePayload(JSON.stringify({ tableCard: buildTableCard(character), sharedAt }));
  return { href: formatViewHref(where.origin, where.pathname, encoded), sharedAt };
}

/**
 * Build a transfer link (FEAT-009, O25): a share link whose payload is marked `transfer`, so the app that
 * opens it offers to add the character to that device as a new one. Same codec, size limits and portrait
 * trimming as a share link; notes always travel (the point is to move the whole character). No game rules.
 */
export function buildTransferLink(
  character: Character,
  where: { origin: string; pathname: string } = location,
  now: () => Date = () => new Date(),
): Promise<BuiltShareLink> {
  return buildShareLink(character, where, now, { includeNotes: true, transfer: true });
}

export type ParsedTransfer = { ok: true; character: Character } | { ok: false; error: string };

/**
 * Read a pasted transfer link (or just its `#view/...` part) into a character ready to adopt as new. The
 * text is untrusted: it goes through the same decode and validate path as a share link. Only a link made
 * with "Move to another device" is accepted; an ordinary read-only link is refused with a message.
 */
export async function parseTransferLink(text: string): Promise<ParsedTransfer> {
  const trimmed = text.trim();
  const at = trimmed.indexOf('#');
  const payload = parseViewRoute(at >= 0 ? trimmed.slice(at) : trimmed);
  if (!payload) return { ok: false, error: 'That does not look like a transfer link.' };
  const decoded = await decodeSharePayload(payload);
  if (!decoded.ok) return { ok: false, error: 'The link looks incomplete or corrupted. Copy it again in full.' };
  const validated = validateSharedPayload(decoded.json);
  if (!validated.ok) return { ok: false, error: validated.error };
  if (!validated.transfer) {
    return { ok: false, error: 'That is a read-only share link. On the old phone, use Move to another device to make a transfer link.' };
  }
  return { ok: true, character: validated.character };
}

/**
 * What to tell the player about their notes and the link size (UX report P27). `withNotes` and
 * `withoutNotes` are the lengths of the same link built each way. The limits are the app's own link
 * thresholds: SHARE_SOFT_LIMIT (8,000 characters, "on the long side") and SHARE_HARD_LIMIT (16,000,
 * "may not open reliably").
 *  - `fine`: the link with notes is under the soft limit.
 *  - `notes-push-over`: it is over a limit with notes, and would be under the soft limit without them.
 *  - `long-anyway`: it is over a limit even without notes; leaving notes out would not be enough.
 */
export type NotesLinkAdvice = 'fine' | 'notes-push-over' | 'long-anyway';
export function notesLinkAdvice(withNotes: number, withoutNotes: number): NotesLinkAdvice {
  if (classifyLinkLength(withNotes) === 'none') return 'fine';
  return classifyLinkLength(withoutNotes) === 'none' ? 'notes-push-over' : 'long-anyway';
}
/** The sentence that states the limits, so the player sees the numbers and not only "too long". */
export function linkLimitSentence(): string {
  return `Links over ${SHARE_SOFT_LIMIT.toLocaleString('en-US')} characters are on the long side, and links over ${SHARE_HARD_LIMIT.toLocaleString('en-US')} may not open reliably.`;
}
/** The parts of `navigator` this module reads, so tests can pass a stand-in. */
export interface ShareNavigator {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
    write?: (items: ClipboardItem[]) => Promise<void>;
  };
}

/** What to hand to the share sheet for a link. */
export function shareDataFor(name: string, href: string): ShareData {
  const who = name.trim() === '' ? 'My character' : name.trim();
  return { title: `${who} (read-only character sheet)`, url: href };
}

/** True when this browser has a share sheet that accepts this data. Feature-detected; never assumed. */
export function canWebShare(nav: ShareNavigator | undefined, data: ShareData): boolean {
  if (!nav || typeof nav.share !== 'function') return false;
  if (typeof nav.canShare === 'function') {
    try {
      return nav.canShare(data);
    } catch {
      return false;
    }
  }
  return true;
}

export type ShareOutcome = 'shared' | 'cancelled' | 'blocked' | 'failed' | 'unsupported';

/**
 * Open the share sheet. `cancelled` is the person closing the sheet (not an error). `blocked` means the
 * browser refused because the tap was no longer active: the caller should keep the link and ask for one
 * more tap, which calls this again with no `await` in front of it.
 */
export async function shareViaSheet(nav: ShareNavigator | undefined, data: ShareData): Promise<ShareOutcome> {
  if (!canWebShare(nav, data)) return 'unsupported';
  try {
    await nav!.share!(data);
    return 'shared';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') return 'cancelled';
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'blocked';
    return 'failed';
  }
}

export type CopyOutcome = 'copied' | 'failed';

/** Copy through a hidden, selected text field: the old route that older Safari and some webviews still honour. */
function copyWithSelection(text: string, doc: Document | undefined): boolean {
  if (!doc || typeof doc.execCommand !== 'function') return false;
  const field = doc.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.setAttribute('aria-hidden', 'true');
  // Off-screen, not display:none (a hidden field cannot be selected), and 16px so iOS does not zoom.
  field.style.position = 'fixed';
  field.style.top = '0';
  field.style.left = '0';
  field.style.opacity = '0';
  field.style.fontSize = '16px';
  doc.body.appendChild(field);
  try {
    field.focus();
    field.select();
    field.setSelectionRange(0, text.length);
    return doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    doc.body.removeChild(field);
  }
}

/**
 * Copy text to the clipboard, trying in order: the async Clipboard API with a promise inside a
 * `ClipboardItem` (Safari keeps the tap active while the promise settles), the plain `writeText`, then
 * the selection fallback. `source` may be a promise so the first route can start inside the tap while
 * the link is still being built. If `source` rejects, so does this; a failed copy resolves to `failed`.
 */
export async function copyText(
  source: string | Promise<string>,
  nav: ShareNavigator | undefined = typeof navigator === 'undefined' ? undefined : navigator,
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): Promise<{ outcome: CopyOutcome; text: string }> {
  const ClipboardItemCtor = typeof ClipboardItem === 'undefined' ? undefined : ClipboardItem;
  if (typeof source !== 'string' && nav?.clipboard?.write && ClipboardItemCtor) {
    try {
      const blob = source.then((s) => new Blob([s], { type: 'text/plain' }));
      await nav.clipboard.write([new ClipboardItemCtor({ 'text/plain': blob })]);
      return { outcome: 'copied', text: await source };
    } catch {
      // Fall through to the other routes (the source itself may still resolve).
    }
  }
  // A plain string is used as is: awaiting it would add a step before the clipboard call for no reason.
  const text = typeof source === 'string' ? source : await source;
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return { outcome: 'copied', text };
    } catch {
      // Fall through to the selection route.
    }
  }
  return { outcome: copyWithSelection(text, doc) ? 'copied' : 'failed', text };
}

/** A friendly date and time for a snapshot, or null when the stored value is not a real date. */
export function formatSnapshotDate(iso: string | undefined, locale?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
