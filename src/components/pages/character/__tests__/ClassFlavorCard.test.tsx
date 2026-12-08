import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ClassFlavorCard } from '../ClassFlavorCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character, ClassEntry } from '../../../../types/character';
import { characterCompleteness } from '../../../../logic/completeness';

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  return (
    <ClassFlavorCard
      character={character}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
    />
  );
}
const fey = (): Character => ({
  ...createCharacter('Fey'),
  level: 3,
  classes: [{ id: 'ranger', level: 3, subclassId: 'feyWanderer' } as ClassEntry],
});
const openIds = (c: Character) => characterCompleteness(c).map((i) => i.id);

describe('ClassFlavorCard', () => {
  it('renders nothing for a character without the feature', () => {
    const { container } = render(<Harness initial={createCharacter('Blank')} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists the six Feywild Gifts, saves the choice and clears the info item', () => {
    const start = fey();
    expect(openIds(start)).toContain('class-flavor:feywild-gift');
    render(<Harness initial={start} />);
    expect(document.getElementById('fix-class-flavor')).not.toBeNull();
    const select = screen.getByLabelText('Choose your Feywild Gift') as HTMLSelectElement;
    expect(select.options).toHaveLength(7);
    expect(screen.getByRole('button', { name: 'Choose' })).toBeDisabled();
    fireEvent.change(select, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(latest.feywildGift).toBe(5);
    expect(openIds(latest)).not.toContain('class-flavor:feywild-gift');
    expect(screen.getByTestId('class-flavor-current-feywild-gift')).toHaveTextContent('Horns or antlers sprout from your head.');
    expect(screen.getByLabelText('Change Feywild Gift')).toBeInTheDocument();
  });
});
