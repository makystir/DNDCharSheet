import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
    onOpenDataBackup: vi.fn(),
    onAddCompanion: vi.fn(),
    onClose: vi.fn(),
  };
  render(<ActionSheet character={createCharacter('Tester')} history={[entry]} canUndo {...handlers} {...props} />);
  return handlers;
}

/** The top-level rows of the Quick tools list (not the rows inside the More list). */
function topRows(): string[] {
  const dialog = screen.getByRole('dialog', { name: 'Quick tools' });
  const list = dialog.querySelector('ul') as HTMLElement;
  return Array.from(list.children).map((li) => (li.querySelector('button')?.textContent ?? '').replace(/\s+/g, ' ').trim());
}

afterEach(() => localStorage.clear());
describe('ActionSheet (Quick tools)', () => {
  it('is named Quick tools and has six rows: Roll a check, Bonus die, Short rest, Long rest, Undo and More', () => {
    renderSheet();
    const rows = topRows();
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatch(/^Roll a check/);
    expect(rows[1]).toMatch(/^Bonus die/);
    expect(rows[2]).toMatch(/^Short rest/);
    expect(rows[3]).toMatch(/^Long rest/);
    expect(rows[4]).toMatch(/^Undo last change/);
    expect(rows[5]).toMatch(/^More/);
  });

  it('shows Add a note on the first level, between Bonus die and Short rest, when a note handler is given (audit I-10)', () => {
    renderSheet({ onAddNote: () => true });
    const rows = topRows();
    expect(rows).toHaveLength(7);
    const starts = [/^Roll a check/, /^Bonus die/, /^Add a note/, /^Short rest/, /^Long rest/, /^Undo last change/, /^More/];
    starts.forEach((re, i) => expect(rows[i]).toMatch(re));
    expect(screen.getByRole('button', { name: /^Add a note/ })).toBeInTheDocument();
  });
  it('keeps the rarer actions behind More: Roll history, Redeem a code, Share and Add a companion, mount or hireling', () => {
    renderSheet({ onAddNote: () => true });
    const sheet = within(screen.getByRole('dialog', { name: 'Quick tools' }));
    for (const name of [/^Roll history/, /^Redeem a code/, /^Share/, /^Add a companion, mount or hireling/]) {
      expect(sheet.queryByRole('button', { name })).toBeNull();
    }
    fireEvent.click(sheet.getByRole('button', { name: /^More/ }));
    expect(sheet.getByRole('button', { name: /^More/ })).toHaveAttribute('aria-expanded', 'true');
    for (const name of [/^Roll history \(1\)/, /^Redeem a code/, /^Share/, /^Add a companion, mount or hireling/]) {
      expect(sheet.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('runs the custom d20 roll from inside Roll a check and closes the sheet', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Roll a check/ }));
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

  it('lists recently rolled checks above the filter, newest first, one tap to roll again (audit I-5)', () => {
    renderSheet({ startOnChecks: true });
    expect(screen.queryByRole('region', { name: 'Recent checks' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Dexterity saving throw' }));
    const recent = within(screen.getByRole('region', { name: 'Recent checks' }));
    const names = recent.getAllByRole('button', { name: /again$/ }).map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Roll Dexterity saving throw again', 'Roll Perception check again']);
    fireEvent.click(recent.getByRole('button', { name: 'Roll Perception check again' }));
    const after = within(screen.getByRole('region', { name: 'Recent checks' })).getAllByRole('button', { name: /again$/ });
    expect(after[0]).toHaveAttribute('aria-label', 'Roll Perception check again');
    // The list is a device convenience, kept for the next time the sheet opens.
    expect(JSON.parse(localStorage.getItem('dnd-recent-checks') ?? '[]')).toEqual(['skill-perception', 'save-dex']);
  });
  it('hides the Recent row while a filter is typed', () => {
    renderSheet({ startOnChecks: true });
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception check' }));
    fireEvent.change(screen.getByLabelText('Filter checks'), { target: { value: 'stealth' } });
    expect(screen.queryByRole('region', { name: 'Recent checks' })).toBeNull();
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

  it('undoes, and redeems from More', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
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
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
    expect(screen.queryByText('Stealth')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Roll history/ }));
    expect(screen.getByText('Stealth')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    expect(h.onClearHistory).toHaveBeenCalledTimes(1);
  });

  it('can open on the roll history, with More already open', () => {
    renderSheet({ startOnHistory: true });
    expect(screen.getByRole('button', { name: /^More/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Stealth')).toBeInTheDocument();
  });

  it('closes with Close and Escape', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(h.onClose).toHaveBeenCalledTimes(2);
  });

  it('Share opens Data & Backup (the one place) and closes the sheet', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
    const share = screen.getByRole('button', { name: /^Share/ });
    expect(share).toHaveTextContent('Data & Backup');
    expect(screen.queryByRole('button', { name: 'Copy link for my DM' })).toBeNull();
    fireEvent.click(share);
    expect(h.onOpenDataBackup).toHaveBeenCalledTimes(1);
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('Add a companion, mount or hireling opens the Companions page and closes the sheet', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Add a companion, mount or hireling/ }));
    expect(h.onAddCompanion).toHaveBeenCalledTimes(1);
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('has no Share or companion row without a character', () => {
    renderSheet({ character: undefined });
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
    expect(screen.queryByRole('button', { name: /^Share/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Add a companion, mount or hireling/ })).toBeNull();
  });
});

describe('ActionSheet quick note (FEAT-007)', () => {
  it('saves a note in two taps plus typing from Quick tools and closes the sheet', () => {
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
