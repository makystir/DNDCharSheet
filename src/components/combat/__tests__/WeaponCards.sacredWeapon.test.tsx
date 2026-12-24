import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

afterEach(cleanup);

/** A level 3 Oath of Devotion Paladin with a Longsword and a Shortbow (PHB 2024 p.113: Sacred Weapon). */
function paladin(subclassId?: 'devotion', picked?: string): Character {
  return {
    ...createCharacter('Pal'),
    level: 3,
    classes: [{ id: 'paladin', level: 3, ...(subclassId ? { subclassId } : {}) }],
    abilities: { str: 16, dex: 10, con: 12, int: 10, wis: 10, cha: 16 },
    inventory: [
      { id: 'sw', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      { id: 'bw', kind: 'weapon', catalogId: 'shortbow', quantity: 1 },
    ],
    equipped: { weaponItemIds: ['sw', 'bw'], ...(picked ? { sacredWeaponItemId: picked } : {}) },
  } as Character;
}

describe('Attacks card: Sacred Weapon pick', () => {
  it('offers the pick on a Melee weapon only, for a Devotion Paladin', () => {
    render(<WeaponCards character={paladin('devotion')} onChange={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Use Longsword as my Sacred Weapon' })).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /Shortbow as my Sacred Weapon/ })).toBeNull();
  });
  it('is hidden for another Paladin oath', () => {
    render(<WeaponCards character={paladin()} onChange={vi.fn()} />);
    expect(screen.queryByRole('checkbox', { name: /Sacred Weapon/ })).toBeNull();
  });
  it('stores the pick on tick', () => {
    const onChange = vi.fn();
    render(<WeaponCards character={paladin('devotion')} onChange={onChange} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use Longsword as my Sacred Weapon' }));
    expect((onChange.mock.calls[0][0] as Character).equipped?.sacredWeaponItemId).toBe('sw');
    cleanup();
    render(<WeaponCards character={paladin('devotion', 'sw')} onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Use Longsword as my Sacred Weapon' })).toBeChecked();
  });
});