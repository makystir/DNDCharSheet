import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

afterEach(cleanup);

/** A Warlock with a Longsword and a Shortbow equipped (PHB 2024 p.156: Pact of the Blade). */
function warlock(invocations: string[], bonded?: string): Character {
  return {
    ...createCharacter('Blade'),
    level: 1,
    classes: [{ id: 'warlock', level: 1 }],
    classChoices: { 'warlock.invocations': invocations },
    abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 16 },
    inventory: [
      { id: 'sw', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      { id: 'bw', kind: 'weapon', catalogId: 'shortbow', quantity: 1 },
    ],
    equipped: { weaponItemIds: ['sw', 'bw'], ...(bonded ? { pactWeaponItemId: bonded } : {}) },
  } as Character;
}

describe('Attacks card: Pact of the Blade weapon', () => {
  it('offers the pact weapon box on a melee weapon only, for a Pact of the Blade Warlock', () => {
    render(<WeaponCards character={warlock(['pact-of-the-blade'])} onChange={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Use Longsword as my Pact of the Blade weapon' })).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /Shortbow as my Pact/ })).toBeNull();
  });

  it('is hidden without the invocation', () => {
    render(<WeaponCards character={warlock(['pact-of-the-chain'])} onChange={vi.fn()} />);
    expect(screen.queryByRole('checkbox', { name: /Pact of the Blade weapon/ })).toBeNull();
  });

  it('bonds the weapon on tick and shows it as the pact weapon when stored', () => {
    const onChange = vi.fn();
    render(<WeaponCards character={warlock(['pact-of-the-blade'])} onChange={onChange} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use Longsword as my Pact of the Blade weapon' }));
    expect((onChange.mock.calls[0][0] as Character).equipped?.pactWeaponItemId).toBe('sw');
    cleanup();
    render(<WeaponCards character={warlock(['pact-of-the-blade'], 'sw')} onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Use Longsword as my Pact of the Blade weapon' })).toBeChecked();
    // Charisma +3 and Proficiency +2 on the bonded Longsword.
    expect(screen.getByTestId('weapon-list-row-sw')).toHaveTextContent('+5');
  });
});
