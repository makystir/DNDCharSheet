import { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

afterEach(cleanup);

function renderInventory(overrides: Partial<Character>) {
  let latest: Character = { ...createCharacter('Tester'), level: 7, ...overrides } as Character;
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <InventoryPage
        character={character}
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

describe('Inventory Properties card (Bastions rule)', () => {
  it('is hidden while the rule is off', () => {
    renderInventory({});
    expect(screen.queryByTestId('properties-card')).toBeNull();
    expect(screen.queryByText('Properties')).toBeNull();
  });

  it('shows facility tracking from the DMG data when the rule is on', () => {
    const get = renderInventory({ houseRules: { bastions: true } });
    expect(screen.getByTestId('properties-card')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add basic facility' }));
    expect(screen.getAllByTestId('property-facility')).toHaveLength(1);
    expect(get().bastion?.facilities[0]).toMatchObject({ kind: 'basic', name: 'Bedroom' });
    fireEvent.change(screen.getByLabelText('Special facility to add'), { target: { value: 'armory' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    expect(get().bastion?.facilities.some((f) => f.catalogId === 'armory')).toBe(true);
  });

  it('rolls a Bastion event from the turn panel', () => {
    renderInventory({ houseRules: { bastions: true } });
    expect(screen.getByTestId('bastion-turn-counter').textContent).toContain('0');
    fireEvent.click(screen.getByRole('button', { name: /Roll Bastion event/ }));
    expect(screen.getAllByTestId('bastion-event').length).toBeGreaterThan(0);
  });
});
