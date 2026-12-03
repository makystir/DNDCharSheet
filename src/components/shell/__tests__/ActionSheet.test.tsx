import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ActionSheet } from '../ActionSheet';
import type { RollHistoryEntry } from '../../shared/rollHistoryAdapter';

const entry: RollHistoryEntry = {
  id: 'r1',
  name: 'Stealth',
  total: 14,
  natural: 11,
  mode: 'normal',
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
  render(<ActionSheet history={[entry]} canUndo {...handlers} {...props} />);
  return handlers;
}

describe('ActionSheet', () => {
  it('lists Roll a check, Roll history, both rests, Undo and Redeem', () => {
    renderSheet();
    const sheet = within(screen.getByRole('dialog', { name: 'Actions' }));
    for (const name of [/^Roll a check/, /^Roll history \(1\)/, /^Short rest/, /^Long rest/, /^Undo last change/, /^Redeem a code/]) {
      expect(sheet.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('runs an action and closes the sheet', () => {
    const h = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Roll a check/ }));
    expect(h.onClose).toHaveBeenCalledTimes(1);
    expect(h.onRollCheck).toHaveBeenCalledTimes(1);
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
});
