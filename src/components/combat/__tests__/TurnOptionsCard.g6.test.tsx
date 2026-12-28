import { useState } from 'react';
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
    expect(row).toHaveTextContent(/Damage: \d+ Necrotic/);
  });

  let latest: Character;
  function Harness({ start }: { start: Character }) {
    const [c, setC] = useState(start);
    latest = c;
    return <TurnOptionsCard character={c} onChange={setC} />;
  }
  const spentCount = () => latest.resourcesSpent?.['cleric.channel-divinity'] ?? 0;
  const box = (row: HTMLElement) => within(row).getByRole('checkbox', { name: 'Use spent for Divine Spark' });
  it('spends the use on the first roll, and a second roll of the same use spends nothing', () => {
    localStorage.clear();
    render(<Harness start={make([{ id: 'cleric', level: 7 }])} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    expect(box(row)).not.toBeChecked();
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(spentCount()).toBe(1);
    expect(box(row)).toBeChecked();
    expect(row).toHaveTextContent('Already spent for this use');
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark healing' }));
    expect(spentCount()).toBe(1);
  });
  it('unticking gives the use back, and Next use makes the next roll spend again', () => {
    localStorage.clear();
    render(<Harness start={make([{ id: 'cleric', level: 7 }])} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    fireEvent.click(box(row));
    expect(spentCount()).toBe(0);
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(spentCount()).toBe(1);
    fireEvent.click(within(row).getByRole('button', { name: 'Start a new use of Divine Spark' }));
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(spentCount()).toBe(2);
  });
  it('ticking the box spends by hand', () => {
    localStorage.clear();
    render(<Harness start={make([{ id: 'cleric', level: 7 }])} />);
    fireEvent.click(box(screen.getByTestId('feature-roll-divine-spark')));
    expect(spentCount()).toBe(1);
  });
  it('with no uses left a roll spends nothing and says so', () => {
    localStorage.clear();
    const c = { ...make([{ id: 'cleric', level: 2 }]), resourcesSpent: { 'cleric.channel-divinity': 2 } } as Character;
    render(<Harness start={c} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    expect(box(row)).toBeDisabled();
    fireEvent.click(within(row).getByRole('button', { name: 'Roll Divine Spark damage' }));
    expect(spentCount()).toBe(2);
    expect(row).toHaveTextContent('nothing was spent');
  });
  it('a use given back elsewhere (a rest) clears the spent state', () => {
    localStorage.clear();
    const base = make([{ id: 'cleric', level: 7 }]);
    const { rerender } = render(<TurnOptionsCard character={base} onChange={(next) => rerender(<TurnOptionsCard character={next} onChange={vi.fn()} />)} />);
    const row = screen.getByTestId('feature-roll-divine-spark');
    fireEvent.click(box(row));
    expect(box(row)).toBeChecked();
    rerender(<TurnOptionsCard character={base} onChange={vi.fn()} />);
    expect(box(row)).not.toBeChecked();
    // Another row (or the Resources card) spends the same resource later: this row must not look spent.
    rerender(<TurnOptionsCard character={{ ...base, resourcesSpent: { 'cleric.channel-divinity': 1 } } as Character} onChange={vi.fn()} />);
    expect(box(row)).not.toBeChecked();
    expect(row).not.toHaveTextContent('Already spent for this use');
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
