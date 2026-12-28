import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ResourcesCard } from '../ResourcesCard';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

/** Audit I-1, owner decision D-1: one pool folds to a single line with Spend. */
const fighter = (level: number): Character => ({
  ...createCharacter('Tester'),
  level,
  classes: [{ id: 'fighter', level }],
});

describe('ResourcesCard with one pool', () => {
  it('shows one line with Spend and keeps Regain and Remaining under Details', () => {
    const onChange = vi.fn();
    render(<ResourcesCard character={fighter(1)} onChange={onChange} />);
    expect(screen.getAllByTestId('resource-row')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Resources' })).toBeNull();
    const summary = screen.getByText('Details');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    expect(summary.closest('details')).toContainElement(screen.getByLabelText('Second Wind remaining'));
    fireEvent.click(screen.getByRole('button', { name: 'Spend one use of Second Wind' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Spend one use of Second Wind' }).closest('details')).toBeNull();
  });

  it('keeps the full card when there is more than one pool', () => {
    render(<ResourcesCard character={fighter(3)} onChange={vi.fn()} />);
    expect(screen.getAllByTestId('resource-row')).toHaveLength(2);
    expect(screen.queryByText('Details')).toBeNull();
  });
});
