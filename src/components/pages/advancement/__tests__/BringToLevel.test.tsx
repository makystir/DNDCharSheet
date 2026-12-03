import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { BringToLevel } from '../BringToLevel';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';

const fighter1: Character = {
  ...createCharacter('Tester'),
  level: 1,
  classes: [{ id: 'fighter', level: 1 }],
};

describe('BringToLevel', () => {
  it('shows the choices per level and commits the batch with ONE onChange (one undo entry)', () => {
    const onChange = vi.fn();
    render(<BringToLevel character={fighter1} onChange={onChange} now={() => 5} />);
    fireEvent.change(screen.getByLabelText('Bring me to level'), { target: { value: '5' } });
    const plan = screen.getByTestId('bring-to-level-plan');
    expect(within(plan).getByText(/Level 3: .*Subclass/)).toBeInTheDocument();
    expect(within(plan).getByText(/Level 4: .*Feat or Ability Score Improvement/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bring me to level 5' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].level).toBe(5);
    // The input character is untouched, so restoring the previous snapshot restores level 1 in one step.
    expect(fighter1.level).toBe(1);
  });

  it('is hidden when fewer than two levels can be gained', () => {
    const capped: Character = { ...fighter1, level: 20, classes: [{ id: 'fighter', level: 20 }] };
    render(<BringToLevel character={capped} onChange={vi.fn()} now={() => 1} />);
    expect(screen.queryByTestId('bring-to-level')).toBeNull();
  });
});
