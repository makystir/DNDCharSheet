import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SummonSpiritPanel } from '../SummonSpiritPanel';

describe('SummonSpiritPanel', () => {
  it('renders nothing for a spell without a stat block', () => {
    const { container } = render(<SummonSpiritPanel spellId="fireball" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the spell\'s own block and rescales with the slot level and the form', () => {
    render(<SummonSpiritPanel spellId="summon-fiend" spellAttack={{ total: 7, components: [{ label: 'Proficiency Bonus', value: 3 }, { label: 'Charisma modifier', value: 4 }] }} />);
    expect(screen.getByRole('heading', { name: 'Fiendish Spirit' })).toBeInTheDocument();
    // Level 6, Demon: AC 12 + 6, HP 50.
    expect(screen.getByRole('button', { name: 'Armor Class: 18' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hit Points: 50' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Spell slot level'), { target: { value: '8' } });
    expect(screen.getByRole('button', { name: 'Armor Class: 20' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hit Points: 80' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'devil' } });
    expect(screen.getByRole('button', { name: 'Hit Points: 70' })).toBeInTheDocument();
    expect(screen.getByText(/Fiery Strike \(Devil Only\)/)).toBeInTheDocument();
  });
});
