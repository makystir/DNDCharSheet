import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WelcomeScreen } from '../WelcomeScreen';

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
      <WelcomeScreen onCharacterReady={vi.fn()} onAdopt={vi.fn()} onRestored={vi.fn()} />,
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
      <WelcomeScreen onCharacterReady={vi.fn()} onAdopt={vi.fn()} onRestored={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['{"hello":"world"}'], 'x.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
