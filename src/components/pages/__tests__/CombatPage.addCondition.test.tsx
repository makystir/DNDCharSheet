import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CombatPage } from '../CombatPage';
import { createCharacter } from '../../../storage/character-store';

/** G5 (audit I-12, owner decision D-3): Add a condition near the top of Combat at narrow widths. */
describe('CombatPage Add a condition at the top', () => {
  beforeEach(() => localStorage.clear());

  it('has a button in the quiet row that opens the same condition picker as the Affecting you card', () => {
    render(<CombatPage character={createCharacter('Tester')} onChange={vi.fn()} />);
    const top = screen.getByRole('button', { name: 'Add a condition' });
    // Under the strip, in the row that holds the jump links (CSS hides it from 900px of page).
    expect(top.closest('[class*="quietRow"]')).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(top);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('still opens the picker from the Affecting you card button', () => {
    render(<CombatPage character={createCharacter('Tester')} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add condition' }));
    expect(within(screen.getByRole('dialog')).getAllByRole('button').length).toBeGreaterThan(0);
  });
});
