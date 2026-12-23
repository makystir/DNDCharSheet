import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CalculatedValue } from '../CalculatedValue';

const BREAKDOWN = {
  total: 15,
  components: [
    { label: 'Base', value: 10 },
    { label: 'Dexterity modifier', value: 2 },
    { label: 'Shield', value: 2 },
    { label: 'Ring', value: 1 },
  ],
};

describe('CalculatedValue accessible name (AX-7)', () => {
  it('is short: the label and the shown value, not the whole formula', () => {
    render(<CalculatedValue label="Armor Class" breakdown={BREAKDOWN}>{15}</CalculatedValue>);
    const button = screen.getByRole('button', { name: 'Armor Class: 15' });
    expect(button.getAttribute('aria-label')).not.toMatch(/Base|Shield|=/);
  });

  it('carries the formula in the description, and in the tooltip once opened', () => {
    render(<CalculatedValue label="Armor Class" breakdown={BREAKDOWN}>{15}</CalculatedValue>);
    const button = screen.getByRole('button', { name: 'Armor Class: 15' });
    expect(button.getAttribute('aria-description')).toBe('10 (Base) + 2 (Dexterity modifier) + 2 (Shield) + 1 (Ring) = 15');
    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Dexterity modifier');
  });

  it('names the total when the visible text has no figure', () => {
    render(<CalculatedValue label="To do" breakdown={{ total: 3, components: [{ label: 'Required', value: 3 }] }}>How counted</CalculatedValue>);
    expect(screen.getByRole('button', { name: 'To do: 3' })).toHaveTextContent('How counted');
  });
});
