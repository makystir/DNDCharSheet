import { useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character, InventoryItem } from '../../../types/character';
import { effectiveHp } from '../../../logic/hit-points-state';
import { potionHealingOf } from '../../../logic/usable-items';
function renderWith(inventory: InventoryItem[], hp = { hpMax: 20, currentHp: 10 }) {
  let latest: Character = { ...createCharacter('Tester'), ...hp, inventory };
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
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
// PHB 2024 "Potion of Healing" (p. 228): 2d4 + 2. DMG 2024 "Potions of Healing" (p. 288): 4d4 + 4, 8d4 + 8, 10d4 + 20.
describe('Potion of Healing: printed healing (improvement program A5)', () => {
  it('names the four grades and ignores other items', () => {
    const named = (name: string): InventoryItem => ({ id: name, kind: 'equipment', name, quantity: 1 });
    expect(potionHealingOf({ id: 'p', kind: 'equipment', catalogId: 'potion-of-healing', quantity: 1 })).toMatchObject({ count: 2, flat: 2 });
    expect(potionHealingOf(named('Potion of Healing (greater)'))).toMatchObject({ count: 4, flat: 4 });
    expect(potionHealingOf(named('Potion of Healing (superior)'))).toMatchObject({ count: 8, flat: 8 });
    expect(potionHealingOf(named('Potion of Healing (supreme)'))).toMatchObject({ count: 10, flat: 20 });
    expect(potionHealingOf(named('Potion of Heroism'))).toBeNull();
    expect(potionHealingOf({ id: 'b', kind: 'equipment', catalogId: 'backpack', quantity: 1 })).toBeNull();
  });
  it('Use rolls 2d4 + 2 and applies it to Hit Points', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // each d4 shows 3
    const { get } = renderWith([{ id: 'p', kind: 'equipment', catalogId: 'potion-of-healing', quantity: 2 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Use Potion of Healing' }));
    expect(get().inventory![0].quantity).toBe(1);
    expect(screen.getByTestId('potion-healing-panel')).toHaveTextContent('2d4 + 2');
    fireEvent.click(screen.getByRole('button', { name: 'Roll healing' }));
    expect(screen.getByTestId('potion-healing-total')).toHaveTextContent('8');
    fireEvent.click(screen.getByRole('button', { name: 'Apply 8 to Hit Points' }));
    expect(effectiveHp(get())).toBe(18);
  });
  it('never heals above the Hit Point maximum', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // each d4 shows 4
    const { get } = renderWith(
      [{ id: 'p', kind: 'equipment', name: 'Potion of Healing (supreme)', quantity: 1, notes: 'Potion, Very Rare.' }],
      { hpMax: 30, currentHp: 25 },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use Potion of Healing (supreme)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll healing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply 60 to Hit Points' })); // 10 x 4 + 20
    expect(effectiveHp(get())).toBe(30);
  });
  it('shows no healing panel for another consumable', () => {
    renderWith([{ id: 'h', kind: 'equipment', catalogId: 'holy-water', quantity: 1 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Use Holy Water' }));
    expect(screen.queryByTestId('potion-healing-panel')).toBeNull();
  });
});