import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import type { DmPage } from '../../../logic/dm-mode';
import { generateRandomCharacter } from '../../../logic/personal-details-generation';
import { createSeededRng } from '../../../logic/random';
import { exportToJSON } from '../../../storage/export-import';
import { encodeSharePayload } from '../../../logic/share-codec';
import { extractShareLinks, importCharactersFromLinks } from '../../../logic/dm-import';

function Routed() {
  const [page, setPage] = useState<DmPage>('campaign');
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
});

async function linkFor(seed: number, name: string, level = 1) {
  const c = { ...generateRandomCharacter(createSeededRng(seed), {}), name, level };
  return { character: c, href: `https://example.com/#view/${await encodeSharePayload(exportToJSON(c))}` };
}

describe('A4 option 2: several links in one pasted message', () => {
  it('extractShareLinks finds each #view link, ignores words, and reads repeats once', () => {
    const text = 'Hi DM, mine: https://x.io/a/#view/AAA_1\nand Bo: https://x.io/a/#view/BBB-2 thanks https://x.io/a/#view/AAA_1';
    expect(extractShareLinks(text)).toEqual(['AAA_1', 'BBB-2']);
    expect(extractShareLinks('https://x.io/#view/ONLY')).toEqual(['ONLY']);
    expect(extractShareLinks('no links here')).toEqual([]);
  });

  it('a bad link is reported by its place and does not stop the good ones', async () => {
    const good = await linkFor(1, 'Aria');
    const code = good.href.split('#view/')[1];
    const many = await importCharactersFromLinks([code, 'notacodeatall']);
    expect(many.characters.map((c) => c.name)).toEqual(['Aria']);
    expect(many.failures).toHaveLength(1);
    expect(many.failures[0]).toMatch(/^Link 2:/);
  });

  it('adds two new members and updates an existing one by name from one paste', async () => {
    const aria = await linkFor(1, 'Aria', 1);
    const borin = await linkFor(2, 'Borin', 2);
    const ariaLater = await linkFor(1, 'Aria', 5);
    render(<Routed />);
    fireEvent.change(screen.getByLabelText('New campaign name'), { target: { value: 'Test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create campaign' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.change(screen.getByLabelText(/Share link, code/), { target: { value: aria.href } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));
    await waitFor(() => expect(screen.getAllByTestId('party-member-card')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.change(screen.getByLabelText(/Share link, code/), {
      target: { value: `Here are ours:\n${ariaLater.href}\n${borin.href}\nand a broken one https://x.io/#view/zzzz` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));
    await waitFor(() => expect(screen.getAllByTestId('party-member-card')).toHaveLength(2));
    const names = screen.getAllByTestId('party-member-card').map((c) => c.textContent ?? '');
    expect(names.some((t) => t.includes('Aria'))).toBe(true);
    expect(names.some((t) => t.includes('Borin'))).toBe(true);
    expect(await screen.findByText(/1 updated, 1 added, 1 could not be read/)).toBeInTheDocument();
    void within;
    void vi;
  });
});
