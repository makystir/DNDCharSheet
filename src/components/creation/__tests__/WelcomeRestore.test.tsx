import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WelcomeScreen } from '../WelcomeScreen';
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
      <WelcomeScreen onCharacterReady={vi.fn()} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Import from a file' })).toBeInTheDocument();
    // The in-browser automatic backups appear once the snapshot list loads.
    expect(await screen.findByText(/2 characters/)).toBeInTheDocument();
  });

  it('does not offer restore without the restore props (creating from the manager sheet)', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Import from a file' })).not.toBeInTheDocument();
  });

  it('shows a clear error for a file that is not a character or backup', async () => {
    const { container } = render(
      <WelcomeScreen onCharacterReady={vi.fn()} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['{"hello":"world"}'], 'x.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('WelcomeScreen file import', () => {
  it('hands a character file to onImport as a new record', async () => {
    const onImport = vi.fn(async () => []);
    const { container } = render(
      <WelcomeScreen onCharacterReady={vi.fn()} onImport={onImport} onRestored={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const json = JSON.stringify({ ...createCharacter('Filed'), level: 2 });
    fireEvent.change(input, { target: { files: [new File([json], 'c.json', { type: 'application/json' })] } });
    await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
    expect((onImport.mock.calls[0] as unknown as [{ character: Character }[]])[0][0].character.name).toBe('Filed');
  });
});

describe('WelcomeScreen wording and removed controls', () => {
  it('uses the same words as Settings and has no transfer link input', async () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} onImport={vi.fn(async () => [])} onRestored={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Import from a file' })).toBeInTheDocument();
    expect(await screen.findByText(/Restore an automatic backup from this browser/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /transfer link/i })).toBeNull();
    expect(screen.queryByLabelText(/transfer link/i)).toBeNull();
    expect(screen.queryByText(/Move to another device/i)).toBeNull();
    expect(screen.getByText(/Save to\s+file/)).toBeInTheDocument();
  });
});