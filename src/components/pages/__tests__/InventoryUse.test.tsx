import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { createCharacter } from '../../../storage/character-store';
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

describe('Use item (UX report P17)', () => {
  it('shows Use on a consumable and not on ordinary gear', () => {
    renderWith([
      { id: 'p', kind: 'equipment', catalogId: 'potion-of-healing', quantity: 2 },
      { id: 'b', kind: 'equipment', catalogId: 'backpack', quantity: 1 },
    ]);
    expect(screen.getByRole('button', { name: 'Use Potion of Healing' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use Backpack' })).toBeNull();
  });

  it('takes one from a stack and leaves the rest', () => {
    const { get } = renderWith([{ id: 'p', kind: 'equipment', catalogId: 'potion-of-healing', quantity: 3 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Use Potion of Healing' }));
    expect(get().inventory![0].quantity).toBe(2);
  });

  it('uses the last one: it leaves the list with an Undo toast that puts it back', () => {
    const { get } = renderWith([{ id: 'p', kind: 'equipment', catalogId: 'potion-of-healing', quantity: 1 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Use Potion of Healing' }));
    expect(get().inventory).toHaveLength(0);
    expect(screen.getByText('Potion of Healing used')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(get().inventory!.map((i) => i.id)).toEqual(['p']);
  });

  it('offers Use on a Potion that came from a DM code', () => {
    renderWith([{ id: 'e', kind: 'equipment', name: 'Elixir of Calm', quantity: 1, notes: 'Potion, Rare. No attunement.\nSoothing.' }]);
    expect(screen.getByRole('button', { name: 'Use Elixir of Calm' })).toBeInTheDocument();
  });
});
