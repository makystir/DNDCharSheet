import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HouseRuleIndicator } from '../HouseRuleIndicator';

describe('HouseRuleIndicator scope (UX report P23)', () => {
  it('lists the original three rules by default and leaves Sidekicks and Loyalty to the Companions page', () => {
    render(<HouseRuleIndicator houseRules={{ rolledHp: true, sidekicks: true, loyalty: true }} />);
    const note = screen.getByRole('note', { name: 'Active house rules' });
    expect(note).toHaveTextContent('Rolled HP');
    expect(note).not.toHaveTextContent('Sidekicks');
    expect(note).not.toHaveTextContent('Loyalty');
  });

  it('lists only the named rules when asked', () => {
    render(<HouseRuleIndicator houseRules={{ rolledHp: true, sidekicks: true, loyalty: true }} only={['sidekicks', 'loyalty']} />);
    const note = screen.getByRole('note', { name: 'Active house rules' });
    expect(note).toHaveTextContent('Sidekicks');
    expect(note).toHaveTextContent('Loyalty');
    expect(note).not.toHaveTextContent('Rolled HP');
  });

  it('renders nothing when none of the named rules is on', () => {
    const { container } = render(<HouseRuleIndicator houseRules={{ rolledHp: true }} only={['sidekicks']} />);
    expect(container).toBeEmptyDOMElement();
  });
});