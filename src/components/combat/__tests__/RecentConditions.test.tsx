import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AffectingYouCard } from '../AffectingYouCard';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { RECENT_CONDITIONS_KEY } from '../../../hooks/useRecentConditions';

let latest: Character;
function Harness() {
  const [character, setCharacter] = useState<Character>(createCharacter('Tester'));
  return (
    <AffectingYouCard
      character={character}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
    />
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('Recent condition chips (UX report P28)', () => {
  it('shows no chips before any condition was added', () => {
    render(<Harness />);
    expect(screen.queryByRole('group', { name: 'Recent conditions' })).toBeNull();
  });

  it('remembers a condition added through the picker, then re-adds it in one tap after it ends', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Condition' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Condition Picker' })).getByRole('button', { name: 'Apply Prone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close condition picker' }));
    expect(latest.conditions?.map((c) => c.id)).toContain('prone');
    expect(JSON.parse(localStorage.getItem(RECENT_CONDITIONS_KEY)!)).toEqual(['prone']);
    // Already active: no chip for it.
    expect(screen.queryByRole('button', { name: 'Add Prone' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Prone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Prone' }));
    expect(latest.conditions?.map((c) => c.id)).toContain('prone');
  });

  it('reads recents saved on this device and ignores unknown ids', () => {
    localStorage.setItem(RECENT_CONDITIONS_KEY, JSON.stringify(['blinded', 'nonsense']));
    render(<Harness />);
    const group = within(screen.getByRole('group', { name: 'Recent conditions' }));
    expect(group.getAllByRole('button')).toHaveLength(1);
    expect(group.getByRole('button', { name: 'Add Blinded' })).toBeInTheDocument();
  });
});
