import { describe, it, expect } from 'vitest';
import { buildShareLink } from '../share-link';
import { encodeSharePayload, decodeSharePayload } from '../share-codec';
import { validateSharedPayload } from '../share-validate';
import { importCharacterFromText } from '../dm-import';
import { buildTableCard, parseTableCardPayload } from '../table-card';
import { formatViewHref } from '../view-route';
import { createCharacter } from '../../storage/character-store';

/**
 * Links made by earlier versions of the app must keep opening after the Move to another device and short
 * card features were removed from the player side. The payloads below are the exact shapes the old code
 * wrote (a character export with 	ransfer: true; a 	ableCard object), run through the same codec.
 */
const where = { origin: 'https://x.test', pathname: '/app/' };

async function oldTransferLink(name: string): Promise<string> {
  const payload = { ...createCharacter(name), level: 6, playerNotes: [{ id: 'n1', text: 'remember the key', at: 1767225600000 }], sharedAt: '2026-03-04T05:06:07.000Z', transfer: true };
  return formatViewHref(where.origin, where.pathname, await encodeSharePayload(JSON.stringify(payload)));
}
async function oldShortCardLink(name: string): Promise<string> {
  const card = buildTableCard({ ...createCharacter(name), level: 4 });
  return formatViewHref(where.origin, where.pathname, await encodeSharePayload(JSON.stringify({ tableCard: card, sharedAt: '2026-03-04T05:06:07.000Z' })));
}

describe('an old transfer link', () => {
  it('still decodes and validates as an ordinary read-only sheet (no transfer flag leaks anywhere)', async () => {
    const href = await oldTransferLink('Mover');
    const decoded = await decodeSharePayload(href.slice(href.indexOf('#view/') + '#view/'.length));
    if (!decoded.ok) throw new Error('decode failed');
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    expect(valid.character.name).toBe('Mover');
    expect(valid.character.level).toBe(6);
    expect(valid.character.playerNotes?.[0]?.text).toBe('remember the key');
    expect(valid.sharedAt).toBe('2026-03-04T05:06:07.000Z');
    expect('transfer' in valid).toBe(false);
    expect('transfer' in valid.character).toBe(false);
  });
  it('can still be pasted into the DM Party', async () => {
    const result = await importCharacterFromText(await oldTransferLink('Mover'));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.character.name).toBe('Mover');
  });
});

describe('an old short card link', () => {
  it('is still recognised as a card', async () => {
    const href = await oldShortCardLink('Carded');
    const decoded = await decodeSharePayload(href.slice(href.indexOf('#view/') + '#view/'.length));
    if (!decoded.ok) throw new Error('decode failed');
    expect(parseTableCardPayload(decoded.json)?.card.name).toBe('Carded');
  });
  it('gets a clear message in the DM Party paste box (it holds a few numbers, not a character)', async () => {
    const result = await importCharacterFromText(await oldShortCardLink('Carded'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/old short card link/);
  });
});

describe('a full sheet link made now', () => {
  it('is what the DM Party accepts', async () => {
    const built = await buildShareLink({ ...createCharacter('Fresh'), level: 2 }, where);
    const result = await importCharacterFromText(built.href);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.character.level).toBe(2);
  });
});