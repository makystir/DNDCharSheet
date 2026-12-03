import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FeatureActiveChips } from '../FeatureActiveChips';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState<Character>(initial);
  return (
    <FeatureActiveChips
      character={character}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
    />
  );
}

const barbarian: Character = { ...createCharacter('Tester'), level: 1, classes: [{ id: 'barbarian' as const, level: 1 }] };

describe('FeatureActiveChips', () => {
  it('renders nothing for a character without a timed feature', () => {
    const fighter = { ...createCharacter('F'), level: 1, classes: [{ id: 'fighter' as const, level: 1 }] };
    const { container } = render(<Harness initial={fighter} />);
    expect(container.firstChild).toBeNull();
  });

  it('Start Rage adds the timed effect, then disables with a reason', () => {
    render(<Harness initial={barbarian} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Rage' }));
    expect(latest.effects?.[0]).toMatchObject({ name: 'Rage', rounds: 100, featureId: 'barbarian/rage' });
    expect(screen.getByRole('button', { name: 'Start Rage' })).toBeDisabled();
    expect(screen.getByText('Already active. End the effect first.')).toBeInTheDocument();
  });
});
