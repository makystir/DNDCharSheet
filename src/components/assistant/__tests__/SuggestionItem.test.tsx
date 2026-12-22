import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SuggestionItem } from '../SuggestionItem';
import { fileBackupSuggestions } from '../../../logic/assistant/rules/file-backup';
import { createCharacter } from '../../../storage/character-store';
import { DATA_BACKUP_ANCHOR, DATA_BACKUP_LINK_TEXT, DATA_BACKUP_WHERE } from '../../../logic/data-backup';

afterEach(cleanup);

describe('file backup reminder in the Assistant', () => {
  const [suggestion] = fileBackupSuggestions(createCharacter('Aric'), { inCombat: false, lastBackupAt: null, now: Date.now() });

  it('points to the Data & Backup card, the one place, with the same words as Settings', () => {
    const onAction = vi.fn();
    render(<SuggestionItem suggestion={suggestion} onAction={onAction} onDismiss={vi.fn()} onSnooze={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: DATA_BACKUP_LINK_TEXT }));
    expect(onAction).toHaveBeenCalledWith({ kind: 'navigate', page: 'settings', anchor: DATA_BACKUP_ANCHOR, label: DATA_BACKUP_LINK_TEXT });
    expect(screen.queryByRole('button', { name: 'Save a backup file' })).toBeNull();
  });

  it('names Data & Backup in its explanation', () => {
    expect(suggestion.rationale).toContain('backup file');
    expect(suggestion.rationale).toContain(DATA_BACKUP_WHERE);
  });
});