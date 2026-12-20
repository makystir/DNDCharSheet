import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ActionSheet } from '../ActionSheet';
import { createCharacter } from '../../../storage/character-store';
import type { RollHistoryEntry } from '../../shared/rollHistoryAdapter';

const entry: RollHistoryEntry = {
  id: 'r1',
  name: 'Stealth',
  total: 14,
  natural: 11,
  mode: 'normal',
  kind: 'd20',
  isCrit: false,
  isFumble: false,
  timestamp: 1,
};

function renderSheet(props: Partial<Parameters<typeof ActionSheet>[0]> = {}) {
  const handlers = {
    onClearHistory: vi.fn(),
    onUndo: vi.fn(),
    onRollCheck: vi.fn(),
    onRest: vi.fn(),
    onRedeem: vi.fn(),
    onClose: vi.fn(),
  };
  render(<ActionSheet character={createCharacter('Tester')} history={[entry]} canUndo {...handlers} {...props} />);
  return handlers;
}

describe('ActionSheet', () => {
  it('lists Roll a check, Roll history, both rests, Undo and Redeem', () => {
    renderSheet();
    const sheet = within(screen.getByRole('dialog', { name: 'Menu' }));
    for (const name of [/^Roll a check/, /^Custom d20 roll/, /^Roll history \(1\)/, /^Short rest/, /^Long rest/, /^Undo last change/, /^Redeem a code/]) {
      expect(sheet.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('runs the custom d20 roll and closes the sheet', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Custom d20 roll/ }));
    expect(h.onClose).toHaveBeenCalledTimes(1);
    expect(h.onRollCheck).toHaveBeenCalledTimes(1);
  });

  it('Roll a check lists abilities, saves and skills, and one tap rolls with the bonus (UX report P7)', () => {
    const h = renderSheet();
    expect(screen.queryByRole('button', { name: 'Roll Perception check' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Roll a check/ }));
    expect(screen.getByRole('button', { name: 'Roll Strength check' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll Dexterity saving throw' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception check' }));
    expect(screen.getByTestId('roll-result-bar')).toHaveTextContent(/^Perception check: -?\d+ \(rolled \d+\)/);
    expect(screen.getByRole('button', { name: 'Normal', pressed: true })).toBeInTheDocument();
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('filters the check list and can open already expanded', () => {
    renderSheet({ startOnChecks: true });
    fireEvent.change(screen.getByLabelText('Filter checks'), { target: { value: 'stealth' } });
    expect(screen.getByRole('button', { name: 'Roll Stealth check' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Roll Arcana check' })).toBeNull();
  });

  it('asks for the right rest', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Short rest/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Long rest/ }));
    expect(h.onRest.mock.calls).toEqual([['short'], ['long']]);
  });

  it('redeems and undoes', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Redeem a code/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Undo last change/ }));
    expect(h.onRedeem).toHaveBeenCalledTimes(1);
    expect(h.onUndo).toHaveBeenCalledTimes(1);
  });

  it('disables Undo when there is nothing to undo', () => {
    renderSheet({ canUndo: false });
    expect(screen.getByRole('button', { name: /^Undo last change/ })).toBeDisabled();
  });

  it('keeps the roll history behind its button, then shows it inside the sheet and can clear it', () => {
    const h = renderSheet();
    expect(screen.queryByText('Stealth')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Roll history/ }));
    expect(screen.getByText('Stealth')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    expect(h.onClearHistory).toHaveBeenCalledTimes(1);
  });

  it('can open on the roll history', () => {
    renderSheet({ startOnHistory: true });
    expect(screen.getByText('Stealth')).toBeInTheDocument();
  });

  it('closes with Close and Escape', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(h.onClose).toHaveBeenCalledTimes(2);
  });
  it('has a Share with your DM row that opens the one Copy link for my DM button', () => {
    renderSheet();
    expect(screen.queryByRole('button', { name: 'Copy link for my DM' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Share with your DM/ }));
    expect(screen.getByRole('button', { name: 'Copy link for my DM' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Short card/i })).toBeNull();
  });
  it('Copy link for my DM copies a full sheet link from the sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    vi.stubGlobal('ClipboardItem', undefined);
    renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Share with your DM/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(String(writeText.mock.calls[0][0])).toContain('#view/');
    vi.unstubAllGlobals();
  });
  it('has no Share row without a character', () => {
    renderSheet({ character: undefined });
    expect(screen.queryByRole('button', { name: /^Share with your DM/ })).toBeNull();
  });
});
describe('ActionSheet quick note (FEAT-007)', () => {
  it('saves a note in two taps from the Menu and closes the sheet', () => {
    const onAddNote = vi.fn(() => true);
    const h = renderSheet({ onAddNote });
    fireEvent.click(screen.getByRole('button', { name: /^Add a note/ }));
    const field = screen.getByRole('textbox', { name: 'Note text' });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: 'Hilda hides a key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onAddNote).toHaveBeenCalledWith('Hilda hides a key');
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the sheet open when the note is refused, and disables Save for blank text', () => {
    const h = renderSheet({ onAddNote: () => false, startOnNote: true });
    expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note text' }), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('hides the row when no note handler is given', () => {
    renderSheet();
    expect(screen.queryByRole('button', { name: /^Add a note/ })).toBeNull();
  });
});
