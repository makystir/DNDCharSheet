import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DiceModeChip } from '../DiceModeChip';
import { RollDialog } from '../RollDialog';
import { RollPrompt } from '../RollPrompt';
import { ActionSheet } from '../../shell/ActionSheet';
import { SettingsPage } from '../../pages/SettingsPage';
import { createCharacter } from '../../../storage/character-store';
import { DICE_ENTRY_MODE_KEY, getDiceEntryMode } from '../../../hooks/useDiceEntryMode';

afterEach(() => {
  localStorage.clear();
});

describe('DiceModeChip', () => {
  it('shows App rolls by default and persists "I roll dice" to the shared preference', () => {
    render(<DiceModeChip />);
    expect(screen.getByRole('button', { name: 'App rolls', pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'I roll dice' }));
    expect(screen.getByRole('button', { name: 'I roll dice', pressed: true })).toBeInTheDocument();
    expect(localStorage.getItem(DICE_ENTRY_MODE_KEY)).toBe('manual');
    expect(getDiceEntryMode()).toBe('manual');
    fireEvent.click(screen.getByRole('button', { name: 'App rolls' }));
    expect(getDiceEntryMode()).toBe('auto');
  });

  it('starts from the stored preference', () => {
    localStorage.setItem(DICE_ENTRY_MODE_KEY, 'manual');
    render(<DiceModeChip />);
    expect(screen.getByRole('button', { name: 'I roll dice', pressed: true })).toBeInTheDocument();
  });

  it('flips a RollDialog from auto-roll to typed entry without closing it', () => {
    render(<RollDialog label="Stealth" exhaustionLevel={0} onRoll={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByLabelText('Your d20 roll')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'I roll dice' }));
    expect(screen.getByLabelText('Your d20 roll')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
  });

  it('flips a RollPrompt from auto-roll to typed entry without closing it', () => {
    render(<RollPrompt title="Death save" exhaustionLevel={0} onResolve={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'I roll dice' }));
    expect(screen.getByLabelText('Your d20 roll')).toBeInTheDocument();
  });

  it('is not shown when a caller pins the mode (tests, overrides)', () => {
    render(<RollDialog label="Stealth" exhaustionLevel={0} diceEntryMode="auto" onRoll={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('group', { name: 'Dice mode' })).toBeNull();
  });

  it('is in the Quick tools sheet, and the Settings checkbox shows the same state', () => {
    const character = createCharacter('Tester');
    render(
      <>
        <ActionSheet
          character={character}
          history={[]}
          onClearHistory={vi.fn()}
          canUndo={false}
          onUndo={vi.fn()}
          onRollCheck={vi.fn()}
          onRest={vi.fn()}
          onRedeem={vi.fn()}
          onClose={vi.fn()}
        />
        <SettingsPage
          theme="dark"
          onThemeToggle={vi.fn()}
          character={character}
          onChange={vi.fn()}
          onImport={vi.fn()}
          onRestored={vi.fn()}
        />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Roll a check/ }));
    expect(screen.getByLabelText('Enter dice results manually')).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'I roll dice' }));
    expect(screen.getByLabelText('Enter dice results manually')).toBeChecked();
  });
});
