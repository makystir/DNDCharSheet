import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SuggestionItem } from '../SuggestionItem';
import { fileBackupSuggestions } from '../../../logic/assistant/rules/file-backup';
import type { Suggestion } from '../../../logic/assistant/types';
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

describe('SuggestionItem menu', () => {
  const item: Suggestion = {
    id: 'advancement:level-up:2',
    title: 'You can level up',
    rationale: 'Your XP total has reached the next level threshold.',
    category: 'advancement',
    urgency: 'recommended',
    action: { kind: 'navigate', page: 'advancement' },
    secondaryAction: { kind: 'navigate', page: 'settings' },
    citation: 'PHB 2024 "Character Advancement"',
  };
  it('shows at most two controls and no citation until More is opened', () => {
    render(<SuggestionItem suggestion={item} onAction={vi.fn()} onDismiss={vi.fn()} onSnooze={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByText(/PHB 2024/)).toBeNull();
    expect(screen.getByText('You can level up')).toHaveAttribute('title', item.citation);
  });
  it('keeps the secondary action, Hide, Remind me later and the source inside the menu', () => {
    const onAction = vi.fn();
    render(<SuggestionItem suggestion={item} onAction={onAction} onDismiss={vi.fn()} onSnooze={vi.fn()} />);
    const more = screen.getByRole('button', { name: 'More: You can level up' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Source: PHB 2024/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remind me later' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(onAction).toHaveBeenCalledWith(item.secondaryAction);
  });
  it('Escape closes only the menu and returns focus to More', () => {
    render(<SuggestionItem suggestion={item} onAction={vi.fn()} onDismiss={vi.fn()} onSnooze={vi.fn()} />);
    const more = screen.getByRole('button', { name: 'More: You can level up' });
    fireEvent.click(more);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Hide' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(more).toHaveFocus();
  });
});