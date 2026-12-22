import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BLANK_CHARACTER } from '../../../types/character';
import { SaveStatusBanner } from '../SaveStatusBanner';
import { DATA_BACKUP_HASH, DATA_BACKUP_LINK_TEXT } from '../../../logic/data-backup';

const exportToFile = vi.fn().mockResolvedValue(undefined);
vi.mock('../../../storage/export-import', () => ({
  exportToFile: (...args: unknown[]) => exportToFile(...args),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  exportToFile.mockClear();
});

const character = { ...BLANK_CHARACTER, id: 'c1', name: 'Mira' };

describe('SaveStatusBanner (UX report P2)', () => {
  it('shows a persistent alert with a one-tap export when a save failed', () => {
    render(<SaveStatusBanner state="failed" character={character} savedTick={0} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/not being saved/i);
    fireEvent.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(exportToFile).toHaveBeenCalledWith(character, 'c1');
  });

  it('also points to Data & Backup, the one place, with the same words and link as everywhere else', () => {
    render(<SaveStatusBanner state="failed" character={character} savedTick={0} />);
    const link = screen.getByRole('link', { name: DATA_BACKUP_LINK_TEXT });
    expect(link).toHaveAttribute('href', DATA_BACKUP_HASH);
    expect(DATA_BACKUP_HASH).toBe('#settings//data-backup');
  });
  it('shows a quiet Saved tick after a save, then hides it', () => {
    vi.useFakeTimers();
    const { rerender } = render(<SaveStatusBanner state="idle" character={character} savedTick={0} />);
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    rerender(<SaveStatusBanner state="saved" character={character} savedTick={1} />);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
