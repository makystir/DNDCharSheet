import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character, InventoryItem } from '../../../types/character';

const magic = (id: string, name: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  kind: 'equipment',
  name,
  quantity: 1,
  notes: 'Ring, Rare. Requires attunement.\nText',
  ...extra,
});

function renderWith(inventory: InventoryItem[], houseRules?: Character['houseRules']) {
  let latest: Character = { ...createCharacter('Tester'), inventory, houseRules };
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

describe('Attunement tracker (UX report P22)', () => {
  it('shows no Attunement card when no item needs attunement', () => {
    renderWith([{ id: 'r', kind: 'equipment', catalogId: 'rope-hempen-50-feet', quantity: 1 }]);
    expect(screen.queryByRole('heading', { name: 'Attunement' })).toBeNull();
  });

  it('lists an item that requires attunement and attunes to it, counting 1 of 3', () => {
    const { get } = renderWith([magic('a', 'Ring of Protection')]);
    expect(screen.getByRole('heading', { name: 'Attunement' })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Attuned to Ring of Protection'));
    expect(get().inventory![0].attuned).toBe(true);
    expect(screen.getByText(/Attuned to/)).toHaveTextContent('Attuned to 1 of 3 magic items');
  });

  it('reminds at the limit and refuses a fourth item with the reason', () => {
    const { get } = renderWith([
      magic('a', 'A', { attuned: true }),
      magic('b', 'B', { attuned: true }),
      magic('c', 'C', { attuned: true }),
      magic('d', 'D'),
    ]);
    expect(screen.getByText(/most items the rules allow \(3\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Attuned to D'));
    expect(get().inventory![3].attuned).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent(/already attuned to 3 magic items/);
    // Ending one makes room.
    fireEvent.click(screen.getByLabelText('Attuned to A'));
    fireEvent.click(screen.getByLabelText('Attuned to D'));
    expect(get().inventory![3].attuned).toBe(true);
  });

  it('refuses a second copy of the same item', () => {
    renderWith([magic('a', 'Ring of Protection', { attuned: true }), magic('b', 'Ring of Protection')]);
    fireEvent.click(screen.getAllByLabelText('Attuned to Ring of Protection')[1]);
    expect(screen.getByRole('alert')).toHaveTextContent(/another copy/);
  });

  it('explains the rule with the book page', () => {
    renderWith([magic('a', 'Ring')]);
    expect(screen.getByText(/Short Rest spent focused on only that item/)).toHaveTextContent('PHB 2024 p.217');
  });
});

describe('House rule indicator on Inventory (UX report P23)', () => {
  it('shows variant encumbrance when it is on, and nothing when it is off', () => {
    const on = renderWith([], { variantEncumbrance: true });
    expect(screen.getByRole('note', { name: 'Active house rules' })).toHaveTextContent('Variant Encumbrance');
    on.get();
  });

  it('does not list other house rules here', () => {
    renderWith([], { rolledHp: true });
    expect(screen.queryByRole('note', { name: 'Active house rules' })).toBeNull();
  });
});