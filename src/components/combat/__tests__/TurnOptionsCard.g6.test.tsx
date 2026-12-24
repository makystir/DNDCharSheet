import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { TurnOptionsCard } from '../TurnOptionsCard';
import type { Character } from '../../../types/character';
import { BLANK_CHARACTER } from '../../../types/character';

afterEach(cleanup);

function make(classes: NonNullable<Character['classes']>, abilities: Partial<Character['abilities']> = {}): Character {
  const level = classes.reduce((n, c) => n + c.level, 0);
  return {
    ...BLANK_CHARACTER,
    level,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10, ...abilities },
    classes,
    inventory: [],
    equipped: {},
  } as Character;
}

describe('On your turn: feature rolls and class save DCs', () => {
  it('shows Divine Spark with its DC, dice and cost, and rolls into the result line', () => {
    localStorage.clear();
    render(<TurnOptionsCard character={make([{ id: 'cleric', level: 7 }])} onChange={vi.fn()} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    // DC 8 + Wis 3 + Proficiency 3 = 14; 2d8 at level 7.
    expect(within(row).getByRole('button', { name: /Divine Spark save DC/ })).toHaveTextContent('14');
    expect(row).toHaveTextContent('2d8');
    expect(row).toHaveTextContent('Costs 1 Channel Divinity use (3 of 3 left)');
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(within(row).getByRole('status')).toHaveTextContent(/Damage: \d+ Necrotic/);
  });

  it('does not spend on a roll, and spends only with the spend button', () => {
    localStorage.clear();
    const onChange = vi.fn();
    render(<TurnOptionsCard character={make([{ id: 'cleric', level: 7 }])} onChange={onChange} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(within(row).getByRole('button', { name: 'Spend 1 Channel Divinity for Divine Spark' }));
    expect((onChange.mock.calls[0][0] as Character).resourcesSpent?.['cleric.channel-divinity']).toBe(1);
  });

  it('disables the spend button when no uses are left', () => {
    localStorage.clear();
    const c = { ...make([{ id: 'cleric', level: 2 }]), resourcesSpent: { 'cleric.channel-divinity': 2 } } as Character;
    render(<TurnOptionsCard character={c} onChange={vi.fn()} />);
    expect(within(screen.getByTestId('feature-roll-divine-spark')).getByRole('button', { name: /Spend 1 Channel Divinity/ })).toBeDisabled();
  });

  it('shows a Monk Focus DC row only for a Monk', () => {
    localStorage.clear();
    render(<TurnOptionsCard character={make([{ id: 'monk', level: 5 }])} onChange={vi.fn()} />);
    expect(within(screen.getByTestId('class-dc-monk-focus')).getByRole('button', { name: /Monk Focus DC/ })).toHaveTextContent('14');
  });

  it('shows nothing for a character without these features', () => {
    localStorage.clear();
    render(<TurnOptionsCard character={make([{ id: 'wizard', level: 5 }])} onChange={vi.fn()} />);
    expect(screen.queryByTestId('class-save-dcs')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Feature rolls' })).toBeNull();
  });
});
