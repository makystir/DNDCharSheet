import { useState } from 'react';
import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { PlayerNotesCard } from '../PlayerNotesCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';

function renderWith(initial: Character) {
  let latest = initial;
  let n = 0;
  function Harness() {
    const [c, setC] = useState(initial);
    return (
      <PlayerNotesCard
        character={c}
        onChange={(next) => {
          latest = next;
          setC(next);
        }}
        now={() => 1700000000000}
        makeId={() => `id${++n}`}
      />
    );
  }
  render(<Harness />);
  return { get: () => latest };
}

beforeEach(() => localStorage.clear());

describe('Player notes (UX report P27)', () => {
  it('is collapsed by default and opens on request', () => {
    renderWith(createCharacter('Tester'));
    const header = screen.getByRole('button', { name: /^Notes/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows the note count in the header', () => {
    renderWith({ ...createCharacter('Tester'), playerNotes: [{ id: 'a', text: 'one', at: 1 }] });
    expect(screen.getByRole('button', { name: 'Notes (1)' })).toBeInTheDocument();
  });

  it('adds a note, saves it on the character and clears the box', () => {
    const { get } = renderWith(createCharacter('Tester'));
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    const add = screen.getByRole('button', { name: 'Add note' });
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Add a note'), { target: { value: 'Hilda runs the inn' } });
    fireEvent.click(add);
    expect(get().playerNotes).toEqual([{ id: 'id1', text: 'Hilda runs the inn', at: 1700000000000 }]);
    expect(screen.getByLabelText('Add a note')).toHaveValue('');
    expect(screen.getByText('Hilda runs the inn')).toBeInTheDocument();
  });

  it('edits a note and keeps its date', () => {
    const { get } = renderWith({ ...createCharacter('Tester'), playerNotes: [{ id: 'a', text: 'old', at: 5 }] });
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Edit note'), { target: { value: 'new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(get().playerNotes).toEqual([{ id: 'a', text: 'new', at: 5 }]);
  });

  it('asks before deleting, and Keep leaves the note alone', () => {
    const { get } = renderWith({ ...createCharacter('Tester'), playerNotes: [{ id: 'a', text: 'keep me', at: 5 }] });
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(get().playerNotes).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(get()).not.toHaveProperty('playerNotes');
  });

  it('offers search once there are several notes and filters the list', () => {
    const notes = ['alpha clue', 'beta loot', 'gamma npc', 'delta npc'].map((text, i) => ({ id: `n${i}`, text, at: i + 1 }));
    renderWith({ ...createCharacter('Tester'), playerNotes: notes });
    fireEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'npc' } });
    const list = screen.getByRole('list', { name: /Your notes/ });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'zzz' } });
    expect(screen.getByText('No note matches that search.')).toBeInTheDocument();
  });

  it('states that notes are saved with the character and may be left out of a share link', () => {
    renderWith(createCharacter('Tester'));
    expect(screen.getByText(/exports and backups/)).toBeInTheDocument();
  });
});