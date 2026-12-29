import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CraftingCard } from '../CraftingCard';
import type { Character } from '../../../types/character';

const base = { inventory: [{ id: 'p', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }] } as unknown as Character;

describe('CraftingCard', () => {
  it('renders nothing while the setting is off', () => {
    const { container } = render(<CraftingCard character={base} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('shows materials and days for a chosen item when on', () => {
    render(<CraftingCard character={{ ...base, houseRules: { crafting: true } } as Character} />);
    fireEvent.change(screen.getByLabelText('Item to craft'), { target: { value: 'p' } });
    const result = screen.getByTestId('crafting-result');
    expect(result).toHaveTextContent('750');
    expect(result).toHaveTextContent('150');
    expect(screen.getByRole('table', { name: 'Spell scroll costs' })).toBeInTheDocument();
  });
});