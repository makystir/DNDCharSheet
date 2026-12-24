import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

afterEach(cleanup);

function make(classes: NonNullable<Character['classes']>, abilities: Character['abilities']): Character {
  return {
    ...createCharacter('G5'),
    level: classes.reduce((n, c) => n + c.level, 0),
    classes,
    abilities,
  } as Character;
}

describe('Attacks card: Soulknife Psychic Blades', () => {
  it('lists both blades with attack and damage values for a Soulknife', () => {
    const c = make([{ id: 'rogue', level: 3, subclassId: 'soulknife' }], { str: 8, dex: 16, con: 12, int: 10, wis: 10, cha: 10 });
    render(<WeaponCards character={c} onChange={vi.fn()} />);
    const first = screen.getByTestId('psychic-blade-row-psychic-blade');
    expect(within(first).getByLabelText(/Psychic Blade attack bonus/)).toHaveTextContent('+5');
    expect(first).toHaveTextContent('1d6+3 psychic');
    expect(first).toHaveTextContent('Vex (mastery)');
    expect(first).toHaveTextContent('Thrown (60/120)');
    const second = screen.getByTestId('psychic-blade-row-psychic-blade-bonus');
    expect(second).toHaveTextContent('1d4+3 psychic');
  });

  it('is absent for other Rogues', () => {
    const c = make([{ id: 'rogue', level: 3, subclassId: 'thief' }], { str: 8, dex: 16, con: 12, int: 10, wis: 10, cha: 10 });
    render(<WeaponCards character={c} onChange={vi.fn()} />);
    expect(screen.queryByTestId('psychic-blade-row-psychic-blade')).toBeNull();
  });
});

describe('Attacks card: Extra Attack line', () => {
  const abilities = { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 };

  it('shows the number of attacks and a breakdown that names the source', () => {
    render(<WeaponCards character={make([{ id: 'fighter', level: 11 }], abilities)} onChange={vi.fn()} />);
    const line = screen.getByTestId('extra-attack-line');
    expect(line).toHaveTextContent('Attack action: 3 attacks');
    expect(within(line).getByLabelText('Number of attacks: 3 attacks')).toHaveAttribute(
      'aria-description',
      expect.stringContaining('Fighter: Two Extra Attacks'),
    );
  });

  it('is hidden without Extra Attack', () => {
    render(<WeaponCards character={make([{ id: 'fighter', level: 4 }], abilities)} onChange={vi.fn()} />);
    expect(screen.queryByTestId('extra-attack-line')).toBeNull();
  });
});

describe('Attacks card: Unarmed Strike notes', () => {
  it('shows the Monk Force damage note from level 6', () => {
    const c = make([{ id: 'monk', level: 6 }], { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 10 });
    render(<WeaponCards character={c} onChange={vi.fn()} />);
    expect(screen.getByTestId('unarmed-strike-card')).toHaveTextContent(/Empowered Strikes \(Monk\).*Force damage/);
  });

  it('shows Bardic Damage dice for a College of Dance Bard', () => {
    const c = make([{ id: 'bard', level: 5, subclassId: 'dance' }], { str: 8, dex: 16, con: 12, int: 10, wis: 10, cha: 14 });
    render(<WeaponCards character={c} onChange={vi.fn()} />);
    expect(screen.getByTestId('unarmed-strike-card')).toHaveTextContent('1d8+3 bludgeoning');
  });
});
