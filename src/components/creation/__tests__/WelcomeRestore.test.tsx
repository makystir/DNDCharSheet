import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WelcomeScreen } from '../WelcomeScreen';
import { buildTransferLink, buildShareLink } from '../../../logic/share-link';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

vi.mock('../../../storage/snapshot-store', () => ({
  getSnapshotStore: () => ({
    init: async () => {},
    listSnapshots: async () => ({
      ok: true,
      value: [{ seq: 1, exportedAt: '2026-01-02T03:04:05.000Z', characterCount: 2 }],
    }),
  }),
}));

afterEach(cleanup);

describe('WelcomeScreen restore (UX report P3)', () => {
  it('offers restore from a backup file and automatic backups when the restore props are supplied', async () => {
    render(
      <WelcomeScreen onCharacterReady={vi.fn()} onAdopt={vi.fn()} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Restore from backup file' })).toBeInTheDocument();
    // The in-browser automatic backups appear once the snapshot list loads.
    expect(await screen.findByText(/2 characters/)).toBeInTheDocument();
  });

  it('does not offer restore without the restore props (creating from the manager sheet)', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Restore from backup file' })).not.toBeInTheDocument();
  });

  it('shows a clear error for a file that is not a character or backup', async () => {
    const { container } = render(
      <WelcomeScreen onCharacterReady={vi.fn()} onAdopt={vi.fn()} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['{"hello":"world"}'], 'x.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('WelcomeScreen file import', () => {
  it('hands a character file to onImport as a new record (never onAdopt)', async () => {
    const onAdopt = vi.fn(async (c: Character) => c);
    const onImport = vi.fn(async () => []);
    const { container } = render(
      <WelcomeScreen onCharacterReady={vi.fn()} onAdopt={onAdopt} onImport={onImport} onRestored={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const json = JSON.stringify({ ...createCharacter('Filed'), level: 2 });
    fireEvent.change(input, { target: { files: [new File([json], 'c.json', { type: 'application/json' })] } });
    await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
    expect((onImport.mock.calls[0] as unknown as [{ character: Character }[]])[0][0].character.name).toBe('Filed');
    expect(onAdopt).not.toHaveBeenCalled();
  });
});

describe('WelcomeScreen transfer link (O25)', () => {
  const where = { origin: 'https://x.test', pathname: '/app/' };
  async function pasteAndAdd(link: string, onAdopt: (next: Character) => Promise<Character>) {
    render(<WelcomeScreen onCharacterReady={vi.fn()} onAdopt={onAdopt} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a character from a transfer link' }));
    fireEvent.change(screen.getByLabelText('Transfer link'), { target: { value: link } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add character' }));
    });
  }
  it('adds the character from a pasted transfer link as a new character', async () => {
    const onAdopt = vi.fn(async (c: Character) => c);
    const built = await buildTransferLink({ ...createCharacter('Mover'), level: 3 }, where);
    await pasteAndAdd(built.href, onAdopt);
    await waitFor(() => expect(onAdopt).toHaveBeenCalledTimes(1));
    expect(onAdopt.mock.calls[0][0].name).toBe('Mover');
  });
  it('refuses an ordinary read-only link and adds nothing', async () => {
    const onAdopt = vi.fn(async (c: Character) => c);
    const built = await buildShareLink(createCharacter('Viewer'), where);
    await pasteAndAdd(built.href, onAdopt);
    expect(await screen.findByRole('alert')).toHaveTextContent(/read-only share link/);
    expect(onAdopt).not.toHaveBeenCalled();
  });
});
