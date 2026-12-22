import { useState } from 'react';
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AdvancementPage } from '../AdvancementPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

// Retraining sits in the folded "More" area of Level Up; read it open.
beforeEach(() => localStorage.setItem('dnd-collapse-adv-more', 'true'));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** Retraining card (player improvements O21): hidden unless the house rule is on. */
function renderPage(overrides: Partial<Character>) {
  let latest: Character = { ...createCharacter('Tester'), ...overrides } as Character;
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <AdvancementPage
        character={character}
        now={() => 1000}
        onChange={(c) => {
          latest = c;
          setCharacter(c);
        }}
      />
    );
  }
  render(<Harness />);
  return () => latest;
}

const base: Partial<Character> = {
  level: 5,
  classes: [{ id: 'fighter', level: 5, subclassId: 'champion', skillChoices: ['athletics', 'perception'] }],
  coins: { pp: 0, gp: 500, ep: 0, sp: 0, cp: 0 },
};

describe('AdvancementPage retraining card', () => {
  it('shows nothing new when the rule is off', () => {
    renderPage(base);
    expect(screen.queryByText('Retraining')).toBeNull();
    expect(screen.queryByTestId('retraining-skills')).toBeNull();
  });

  it('swaps a skill and a subclass, showing days and cost, when the rule is on', () => {
    const get = renderPage({ ...base, houseRules: { retraining: true } });
    expect(screen.getByTestId('retraining-skills')).toBeTruthy();
    expect(screen.getByText('10 days')).toBeTruthy();
    expect(screen.getByText('500 gp')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Replace Athletics with'), { target: { value: 'history' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Swap skill' })[0]);
    expect(get().classes?.[0].skillChoices).toEqual(['history', 'perception']);

    fireEvent.click(screen.getByRole('button', { name: 'Swap subclass' }));
    expect(get().classes?.[0].subclassId).not.toBe('champion');
    expect(get().coins?.gp).toBe(500); // swapping never charges coins

    // The picker now points at a returning swap, which costs no gold, so there is no Pay button.
    expect(screen.queryByRole('button', { name: /Pay \d+ gp from purse/ })).toBeNull();
  });

  it('spends the gold only when Pay is pressed', () => {
    const get = renderPage({ ...base, houseRules: { retraining: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Pay 500 gp from purse' }));
    expect(get().coins?.gp).toBe(0);
    expect(get().classes?.[0].subclassId).toBe('champion');
  });
});
