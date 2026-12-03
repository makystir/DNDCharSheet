import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TransferLinkCard } from '../TransferLinkCard';
import { parseTransferLink } from '../../../logic/share-link';
import { createCharacter } from '../../../storage/character-store';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TransferLinkCard (O25)', () => {
  it('copies a link that another device can add as a new character', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<TransferLinkCard character={{ ...createCharacter('Traveller'), level: 2 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy transfer link' }));
    expect(await screen.findByText(/Transfer link copied/)).toBeInTheDocument();
    const copied = (writeText.mock.calls as unknown as string[][])[0][0];
    const parsed = await parseTransferLink(copied);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.character.name).toBe('Traveller');
  });
});
