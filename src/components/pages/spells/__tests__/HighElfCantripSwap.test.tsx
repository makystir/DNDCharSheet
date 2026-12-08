import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { HighElfCantripSwap } from '../HighElfCantripSwap';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';

// PHB 2024 "Elf" > High Elf (p.190): replace the cantrip with a Wizard cantrip after a Long Rest.
afterEach(cleanup);
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <HighElfCantripSwap character={character} onChange={update} />;
}
const highElf = (over: Partial<Character> = {}): Character => ({
  ...createCharacter('Lia'),
  level: 3,
  classes: [{ id: 'wizard', level: 3 }],
  species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' } as never,
  spellcasting: { byClass: { wizard: { cantrips: ['light'] } } } as never,
  ...over,
});
const select = () => screen.getByLabelText(/High Elf cantrip/) as HTMLSelectElement;

describe('HighElfCantripSwap', () => {
  it('renders nothing for a character that is not a High Elf', () => {
    const { container } = render(<Harness initial={highElf({ species: { id: 'elf', elvenLineage: 'drow' } as never })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is locked until a Long Rest has finished', () => {
    render(<Harness initial={highElf()} />);
    expect(select()).toBeDisabled();
    expect(screen.getByTestId('high-elf-cantrip-locked')).toBeInTheDocument();
    expect(document.getElementById('fix-high-elf-cantrip')).not.toBeNull();
  });

  it('disables a cantrip another source grants with the source named, and saves a free one', () => {
    render(<Harness initial={highElf({ lastLongRestAt: 9 })} />);
    const light = Array.from(select().options).find((o) => o.value === 'light')!;
    expect(light.disabled).toBe(true);
    expect(light.textContent).toMatch(/already granted by your Wizard spells/);
    fireEvent.change(select(), { target: { value: 'fire-bolt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace cantrip' }));
    expect(latest.species?.highElfCantrip).toBe('fire-bolt');
    expect(select()).toBeDisabled();
    expect(screen.getByTestId('high-elf-cantrip-status').textContent).toMatch(/Fire Bolt replaces Prestidigitation/);
  });
});
