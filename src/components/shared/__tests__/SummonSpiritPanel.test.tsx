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
describe('SummonSpiritPanel Giant Insect form gating', () => {
  it('shows Fly and the form-only actions only for the matching form, with labelled selects', () => {
    render(<SummonSpiritPanel spellId="giant-insect" />);
    expect(screen.getByLabelText('Spell slot level')).toBeInTheDocument();
    const form = screen.getByLabelText('Form');
    fireEvent.change(form, { target: { value: 'wasp' } });
    expect(screen.getByText(/Fly 40 ft\./)).toBeInTheDocument();
    expect(screen.queryByText(/Web Bolt/)).toBeNull();
    fireEvent.change(form, { target: { value: 'spider' } });
    expect(screen.queryByText(/Fly 40 ft\./)).toBeNull();
    expect(screen.getByText(/Web Bolt \(Spider Only\)/)).toBeInTheDocument();
    fireEvent.change(form, { target: { value: 'centipede' } });
    expect(screen.getByText(/Venomous Spew \(Centipede Only\)/)).toBeInTheDocument();
  });
});
