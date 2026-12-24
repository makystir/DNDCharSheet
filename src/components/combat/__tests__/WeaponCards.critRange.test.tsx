import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

// G7: the attack tooltip names the Critical range (PHB 2024 L4319, L4329).
afterEach(cleanup);
const make = (classes: NonNullable<Character['classes']>): Character =>
  ({
    ...createCharacter('Champ'),
    level: classes.reduce((n, c) => n + c.level, 0),
    classes,
    abilities: { str: 16, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
    inventory: [{ id: 'ls', kind: 'weapon', catalogId: 'longsword', quantity: 1 }],
    equipped: { weaponItemIds: ['ls'] },
  }) as Character;
const tipOf = (c: Character) => {
  render(<WeaponCards character={c} onChange={vi.fn()} />);
  return within(screen.getByTestId('unarmed-strike-card')).getByLabelText(/Unarmed Strike attack bonus/).getAttribute('aria-description') ?? '';
};
const weaponTip = () => screen.getAllByLabelText(/Longsword attack bonus/)[0]!.getAttribute('aria-description') ?? '';

describe('Attack tooltip Critical range', () => {
  it('shows Improved Critical for a level 3 Champion on weapon and Unarmed Strike', () => {
    expect(tipOf(make([{ id: 'fighter', level: 3, subclassId: 'champion' }]))).toContain('Critical on 19-20 (Improved Critical)');
    expect(weaponTip()).toContain('Critical on 19-20 (Improved Critical)');
  });
  it('shows Superior Critical for a level 15 Champion', () => {
    tipOf(make([{ id: 'fighter', level: 15, subclassId: 'champion' }]));
    expect(weaponTip()).toContain('Critical on 18-20 (Superior Critical)');
  });
  it('shows no Critical range note for a non-Champion', () => {
    expect(tipOf(make([{ id: 'fighter', level: 15, subclassId: 'battle-master' }]))).not.toContain('Critical on');
    expect(weaponTip()).not.toContain('Critical on');
  });
});
