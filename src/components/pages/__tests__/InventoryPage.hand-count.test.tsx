import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { AdvancementPage } from '../AdvancementPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

// PHB 2024 Weapons: Two-Handed property ("requires two hands when you attack with it"), one Shield in one hand.
function withGear(weaponIds: string[], shield: boolean): Character {
  return {
    ...createCharacter('Tester'),
    inventory: [
      { id: 'g', kind: 'weapon', catalogId: 'greatsword', quantity: 1 },
      { id: 'd', kind: 'weapon', catalogId: 'dagger', quantity: 1 },
      { id: 'sh', kind: 'armor', catalogId: 'shield', quantity: 1 },
    ],
    equipped: { weaponItemIds: weaponIds, shieldItemId: shield ? 'sh' : undefined },
  };
}

describe('Inventory hand count warning', () => {
  it('names the Greatsword and the Shield and does not block', () => {
    render(<InventoryPage character={withGear(['g'], true)} onChange={vi.fn()} />);
    const note = screen.getByTestId('hand-count-warning');
    expect(note).toHaveTextContent(/Shield \(1\)/);
    expect(note).toHaveTextContent(/Greatsword \(2\)/);
    expect(note).toHaveTextContent('= 3 hands');
  });
  it('is absent when two hands are enough', () => {
    render(<InventoryPage character={withGear(['d'], true)} onChange={vi.fn()} />);
    expect(screen.queryByTestId('hand-count-warning')).toBeNull();
  });
});

describe('Level Up Spell Change note', () => {
  it('shows for a character with Magic Initiate and not otherwise', () => {
    const plain = createCharacter('Plain');
    const { unmount } = render(<AdvancementPage character={plain} onChange={vi.fn()} />);
    expect(screen.queryByText('Spell change')).toBeNull();
    unmount();
    const mi: Character = {
      ...plain,
      advancement: { ...plain.advancement, feats: [{ featId: 'magic-initiate-cleric', level: 0 } as never] },
    };
    render(<AdvancementPage character={mi} onChange={vi.fn()} />);
    expect(screen.getByText('Spell change')).toBeInTheDocument();
    expect(screen.getByTestId('spell-change-magic-initiate-cleric-0')).toHaveTextContent('Magic Initiate (Cleric)');
  });
});
