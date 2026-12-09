// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildShareLink,
  canWebShare,
  copyText,
  formatSnapshotDate,
  linkLimitSentence,
  notesLinkAdvice,
  shareDataFor,
  shareViaSheet,
  type ShareNavigator,
} from '../share-link';
import { parseViewRoute } from '../view-route';
import { decodeSharePayload, encodeSharePayload } from '../share-codec';
import { validateSharedPayload } from '../share-validate';
import { createCharacter } from '../../storage/character-store';

afterEach(() => {
  vi.unstubAllGlobals();
});

const data = shareDataFor('Aric', 'https://x.test/#view/abc');

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

describe('buildShareLink', () => {
  it('makes a #view link whose payload decodes to the character plus a sharedAt date', async () => {
    const c = { ...createCharacter('Aric'), level: 4 };
    const built = await buildShareLink(c, { origin: 'https://x.test', pathname: '/app/' }, () => new Date('2026-03-04T05:06:07.000Z'));
    expect(built.sharedAt).toBe('2026-03-04T05:06:07.000Z');
    const encoded = parseViewRoute(built.href.slice(built.href.indexOf('#')));
    expect(encoded).toBeTruthy();
    const decoded = await decodeSharePayload(encoded!);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    expect(valid.character.name).toBe('Aric');
    expect(valid.character.level).toBe(4);
    expect(valid.sharedAt).toBe('2026-03-04T05:06:07.000Z');
    // The date is not copied onto the character.
    expect('sharedAt' in valid.character).toBe(false);
  });
});

describe('an older link without a date still decodes (saved links stay valid)', () => {
  it('validates with no sharedAt and the same character', async () => {
    const c = createCharacter('Old Link');
    const encoded = await encodeSharePayload(JSON.stringify(c));
    const decoded = await decodeSharePayload(encoded);
    if (!decoded.ok) throw new Error('decode failed');
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.character.name).toBe('Old Link');
      expect('sharedAt' in valid).toBe(false);
    }
  });
  it('drops a sharedAt that is not a real date', () => {
    const c = { ...createCharacter('Bad Date'), sharedAt: 'not a date' };
    const valid = validateSharedPayload(JSON.stringify(c));
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect('sharedAt' in valid).toBe(false);
      expect('sharedAt' in valid.character).toBe(false);
    }
  });
});

describe('canWebShare', () => {
  it('is false when the browser has no share function', () => {
    expect(canWebShare(undefined, data)).toBe(false);
    expect(canWebShare({}, data)).toBe(false);
  });
  it('is true with share and no canShare', () => {
    expect(canWebShare({ share: vi.fn() }, data)).toBe(true);
  });
  it('follows canShare, and treats a throwing canShare as false', () => {
    expect(canWebShare({ share: vi.fn(), canShare: () => false }, data)).toBe(false);
    expect(canWebShare({ share: vi.fn(), canShare: () => true }, data)).toBe(true);
    expect(
      canWebShare(
        {
          share: vi.fn(),
          canShare: () => {
            throw new Error('x');
          },
        },
        data,
      ),
    ).toBe(false);
  });
});

describe('shareViaSheet', () => {
  it('reports shared, cancelled, blocked, failed and unsupported', async () => {
    expect(await shareViaSheet({ share: vi.fn().mockResolvedValue(undefined) }, data)).toBe('shared');
    expect(await shareViaSheet({ share: vi.fn().mockRejectedValue(domError('AbortError')) }, data)).toBe('cancelled');
    expect(await shareViaSheet({ share: vi.fn().mockRejectedValue(domError('NotAllowedError')) }, data)).toBe('blocked');
    expect(await shareViaSheet({ share: vi.fn().mockRejectedValue(domError('DataError')) }, data)).toBe('failed');
    expect(await shareViaSheet({}, data)).toBe('unsupported');
  });
});

describe('copyText', () => {
  it('uses a ClipboardItem with a promise when given a promise, so the tap stays active', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    class FakeItem {
      items: Record<string, Promise<Blob>>;
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items;
      }
    }
    vi.stubGlobal('ClipboardItem', FakeItem);
    const nav: ShareNavigator = { clipboard: { write, writeText: vi.fn() } };
    const r = await copyText(Promise.resolve('LINK'), nav, undefined);
    expect(r).toEqual({ outcome: 'copied', text: 'LINK' });
    expect(write).toHaveBeenCalledTimes(1);
    expect(nav.clipboard!.writeText).not.toHaveBeenCalled();
  });
  it('falls back to writeText when ClipboardItem is not available', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const r = await copyText(Promise.resolve('LINK'), { clipboard: { writeText } }, undefined);
    expect(r).toEqual({ outcome: 'copied', text: 'LINK' });
    expect(writeText).toHaveBeenCalledWith('LINK');
  });
  it('writes a plain string with writeText straight away', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyText('LINK', { clipboard: { writeText } }, undefined)).toEqual({ outcome: 'copied', text: 'LINK' });
  });
  it('falls back to the selection route when the Clipboard API refuses', async () => {
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;
    const writeText = vi.fn().mockRejectedValue(domError('NotAllowedError'));
    const r = await copyText('LINK', { clipboard: { writeText } }, document);
    expect(r).toEqual({ outcome: 'copied', text: 'LINK' });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelectorAll('textarea')).toHaveLength(0);
  });
  it('reports failed (and still returns the text) when every route fails', async () => {
    document.execCommand = vi.fn().mockReturnValue(false);
    const writeText = vi.fn().mockRejectedValue(domError('NotAllowedError'));
    expect(await copyText('LINK', { clipboard: { writeText } }, document)).toEqual({ outcome: 'failed', text: 'LINK' });
    expect(await copyText('LINK', undefined, undefined)).toEqual({ outcome: 'failed', text: 'LINK' });
  });
  it('rejects when the link itself could not be built', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    await expect(copyText(Promise.reject(new Error('build failed')), { clipboard: { writeText: vi.fn() } }, undefined)).rejects.toThrow('build failed');
  });
});

describe('formatSnapshotDate', () => {
  it('formats a real date and returns null for missing or invalid values', () => {
    expect(formatSnapshotDate('2026-03-04T05:06:07.000Z', 'en-US')).toMatch(/2026/);
    expect(formatSnapshotDate(undefined)).toBeNull();
    expect(formatSnapshotDate('nope')).toBeNull();
  });
});

describe('shareDataFor', () => {
  it('names the sheet and falls back when the character has no name', () => {
    expect(shareDataFor('Aric', 'u').title).toContain('Aric');
    expect(shareDataFor('  ', 'u').title).toContain('My character');
    expect(shareDataFor('Aric', 'u').url).toBe('u');
  });
});
describe('player notes in the link (UX report P27)', () => {
  const where = { origin: 'https://x.test', pathname: '/app/' };
  async function validated(c: ReturnType<typeof createCharacter>, includeNotes?: boolean) {
    const built = await buildShareLink(c, where, undefined, { includeNotes });
    const encoded = parseViewRoute(built.href.slice(built.href.indexOf('#')))!;
    const decoded = await decodeSharePayload(encoded);
    if (!decoded.ok) throw new Error('decode failed');
    const valid = validateSharedPayload(decoded.json);
    if (!valid.ok) throw new Error('validate failed');
    return valid.character;
  }
  const withNote = { ...createCharacter('Aric'), playerNotes: [{ id: 'n', text: 'Hilda runs the inn', at: 5 }] };

  it('carries the notes by default and when asked', async () => {
    expect((await validated(withNote)).playerNotes).toEqual(withNote.playerNotes);
    expect((await validated(withNote, true)).playerNotes).toEqual(withNote.playerNotes);
  });

  it('leaves them out only when the player chose to, and a link without notes still decodes', async () => {
    const c = await validated(withNote, false);
    expect(c).not.toHaveProperty('playerNotes');
    expect(c.name).toBe('Aric');
  });

  it('says whether the notes are what push the link over the limits', () => {
    expect(notesLinkAdvice(5000, 4000)).toBe('fine');
    expect(notesLinkAdvice(9000, 4000)).toBe('notes-push-over');
    expect(notesLinkAdvice(17000, 4000)).toBe('notes-push-over');
    expect(notesLinkAdvice(9000, 8500)).toBe('long-anyway');
    expect(linkLimitSentence()).toContain('8,000');
    expect(linkLimitSentence()).toContain('16,000');
  });
});