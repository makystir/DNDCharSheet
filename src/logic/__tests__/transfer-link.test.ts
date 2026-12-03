import { describe, it, expect } from 'vitest';
import { buildShareLink, buildTransferLink, parseTransferLink } from '../share-link';
import { encodeSharePayload } from '../share-codec';
import { createCharacter } from '../../storage/character-store';

const where = { origin: 'https://x.test', pathname: '/app/' };

describe('transfer link (O25)', () => {
  it('round-trips a character, with notes, as a new character (identity reset, retired cleared)', async () => {
    const c = { ...createCharacter('Mover'), level: 6, retired: true, playerNotes: [{ id: 'n1', text: 'remember the key', at: 1767225600000 }] };
    const built = await buildTransferLink(c, where);
    expect(built.href.startsWith('https://x.test/app/#view/')).toBe(true);
    const parsed = await parseTransferLink(built.href);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.character.name).toBe('Mover');
    expect(parsed.character.level).toBe(6);
    expect(parsed.character.id).not.toBe(c.id);
    expect(parsed.character.retired).toBeUndefined();
    expect('transfer' in parsed.character).toBe(false);
    expect(parsed.character.playerNotes?.[0]?.text).toBe('remember the key');
  });
  it('accepts just the #view part of the link', async () => {
    const built = await buildTransferLink(createCharacter('Hash Only'), where);
    const parsed = await parseTransferLink(built.href.slice(built.href.indexOf('#')));
    expect(parsed.ok).toBe(true);
  });
  it('refuses an ordinary read-only share link with a clear message', async () => {
    const built = await buildShareLink(createCharacter('Viewer'), where);
    const parsed = await parseTransferLink(built.href);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/read-only share link/);
  });
  it('refuses text that is not a link and links that are corrupted', async () => {
    expect((await parseTransferLink('hello')).ok).toBe(false);
    expect((await parseTransferLink('https://x.test/app/#view/!!!notbase64')).ok).toBe(false);
  });
  it('an old link made before the transfer flag existed is still just a read-only link', async () => {
    const encoded = await encodeSharePayload(JSON.stringify(createCharacter('Old')));
    const parsed = await parseTransferLink(`https://x.test/app/#view/${encoded}`);
    expect(parsed.ok).toBe(false);
  });
});
