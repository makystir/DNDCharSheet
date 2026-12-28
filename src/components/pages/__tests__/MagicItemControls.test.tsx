import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { createCharacter } from '../../../storage/character-store';
import { characterArmorClassBreakdown } from '../../../logic/armor-class';
import type { Character, InventoryItem } from '../../../types/character';

function renderWith(inventory: InventoryItem[]) {
  let latest: Character = { ...createCharacter('Tester'), inventory };
  function Harness() {
    const [c, setC] = useState(latest);
    return (
      <InventoryPage
        character={c}
        onChange={(n) => {
          latest = n;
          setC(n);
        }}
      />
    );
  }
  render(<Harness />);
  return { get: () => latest };
}

describe('Magic item controls on the Inventory page', () => {
  it('picks a magic item, wears it, attunes, and the Armor Class goes up', () => {
    const { get } = renderWith([{ id: 'g1', kind: 'equipment', name: 'Plain ring', quantity: 1 }]);
    const before = characterArmorClassBreakdown(get()).total;
    fireEvent.change(screen.getByLabelText('Magic item for Plain ring'), { target: { value: 'ring-of-protection' } });
    expect(get().inventory![0].magicItemId).toBe('ring-of-protection');
    expect(screen.getByText(/not worn/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Worn: Plain ring'));
    expect(get().inventory![0].worn).toBe(true);
    expect(screen.getByText(/not attuned/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Attuned to Plain ring'));
    expect(characterArmorClassBreakdown(get()).total).toBe(before + 1);
    expect(screen.getByText(/Counts toward your numbers now/)).toBeInTheDocument();
  });
  it('asks for the type of a Belt of Giant Strength and refuses a second cloak', () => {
    const { get } = renderWith([
      { id: 'b', kind: 'equipment', name: 'Belt', quantity: 1, magicItemId: 'belt-of-giant-strength' },
      { id: 'c1', kind: 'equipment', name: 'Cloak one', quantity: 1, magicItemId: 'cloak-of-protection', worn: true },
      { id: 'c2', kind: 'equipment', name: 'Cloak two', quantity: 1, magicItemId: 'cloak-of-protection' },
    ]);
    expect(screen.getByText(/Pick its type to apply it/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Type of Belt'), { target: { value: 'fire' } });
    expect(get().inventory![0].magicVariant).toBe('fire');
    fireEvent.click(screen.getByLabelText('Worn: Cloak two'));
    expect(screen.getByRole('alert')).toHaveTextContent(/same kind/);
    expect(get().inventory![2].worn).toBeUndefined();
  });
  it('choosing None removes the link', () => {
    const { get } = renderWith([{ id: 'r', kind: 'equipment', name: 'Ring', quantity: 1, magicItemId: 'ring-of-protection', worn: true }]);
    fireEvent.change(screen.getByLabelText('Magic item for Ring'), { target: { value: '' } });
    expect(get().inventory![0].magicItemId).toBeUndefined();
    expect(get().inventory![0].worn).toBeUndefined();
  });
});
