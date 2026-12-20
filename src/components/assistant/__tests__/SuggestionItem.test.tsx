import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SuggestionItem } from '../SuggestionItem';
import { fileBackupSuggestions } from '../../../logic/assistant/rules/file-backup';
import { createCharacter } from '../../../storage/character-store';

afterEach(cleanup);

describe('file backup reminder in the Assistant', () => {
  const [suggestion] = fileBackupSuggestions(createCharacter('Aric'), { inCombat: false, lastBackupAt: null, now: Date.now() });

  it('offers a one-tap Save a backup file button that runs the backup-file action (All my characters)', () => {
    const onAction = vi.fn();
    render(<SuggestionItem suggestion={suggestion} onAction={onAction} onDismiss={vi.fn()} onSnooze={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save a backup file' }));
    expect(onAction).toHaveBeenCalledWith({ kind: 'backup-file' });
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  });

  it('uses the same words as the Settings buttons', () => {
    expect(suggestion.rationale).toContain('backup file');
  });
});