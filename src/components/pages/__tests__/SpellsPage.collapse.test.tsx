import { useState } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SpellsPage } from '../SpellsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { spellsForClass } from '../../../data/spells';
import { cantripsKnown } from '../../../logic/spellcasting';
import { openMoreChoices } from '../../../test-utils/render-helpers';

function renderPrepared(overrides: Partial<Character>) {
  const latest: { current: Character } = { current: { ...createCharacter('Caster'), ...overrides } };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest.current);
    return (
      <SpellsPage
        character={character}
        subTab="prepared"
        onChange={(next) => {
          latest.current = next;
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
  return latest;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const cleric5 = { level: 5, classes: [{ id: 'cleric', level: 5 }] } satisfies Partial<Character>;
const clericCantrips = spellsForClass('cleric').filter((s) => s.level === 0);
const capFor = (base: Partial<Character>) => cantripsKnown({ ...createCharacter('Caster'), ...base });

describe('Spells > Prepared: chosen spells show, the rest fold', () => {
  it('shows only the chosen cantrips and a closed fold when the cap is met', () => {
    const cap = capFor(cleric5);
    const chosen = clericCantrips.slice(0, cap).map((s) => s.id);
    renderPrepared({ ...cleric5, spellcasting: { byClass: { cleric: { cantrips: chosen } } } });
    const counter = screen.getByTestId('cantrips-counter').closest('div')!;
    const lists = within(counter.parentElement!).getAllByRole('list', { name: 'Spell choices' });
    expect(within(lists[0]).getAllByRole('checkbox')).toHaveLength(cap);
    const header = screen.getByRole('button', { name: new RegExp(`More cantrips you can learn \\(${clericCantrips.length - cap}\\)`) });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    const other = clericCantrips.find((s) => !chosen.includes(s.id))!;
    expect(screen.queryByRole('checkbox', { name: other.name })).toBeNull();
  });

  it('opens the fold with To do while a cantrip is still to pick', () => {
    const cap = capFor(cleric5);
    renderPrepared(cleric5);
    const header = screen.getByRole('button', { name: new RegExp(`More cantrips you can learn \\(${clericCantrips.length}\\)`) });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(within(header).getByText('To do')).toBeInTheDocument();
    expect(within(header).getByText(`0 of ${cap} chosen`)).toBeInTheDocument();
  });

  it('moves a cantrip picked in the fold into the list and stores the same ids in the same order', () => {
    const cap = capFor(cleric5);
    const before = clericCantrips.slice(0, cap - 1).map((s) => s.id);
    const pick = clericCantrips[cap];
    const latest = renderPrepared({ ...cleric5, spellcasting: { byClass: { cleric: { cantrips: before } } } });
    fireEvent.click(screen.getByRole('checkbox', { name: pick.name }));
    expect(latest.current.spellcasting?.byClass?.cleric?.cantrips).toEqual([...before, pick.id]);
    expect(screen.getByTestId('cantrips-counter')).toHaveTextContent(`${cap}`);
    const chosenList = screen.getAllByRole('list', { name: 'Spell choices' })[0];
    expect(within(chosenList).getByRole('checkbox', { name: pick.name })).toHaveFocus();
    // The pick that was owed is done, so the fold closes by itself.
    expect(screen.getByRole('button', { name: /More cantrips you can learn/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('reopens a closed fold on request and lets a cantrip be swapped', () => {
    const cap = capFor(cleric5);
    const chosen = clericCantrips.slice(0, cap).map((s) => s.id);
    const latest = renderPrepared({ ...cleric5, spellcasting: { byClass: { cleric: { cantrips: chosen } } } });
    const other = clericCantrips[cap];
    openMoreChoices(/cantrips/);
    expect(screen.getByRole('checkbox', { name: other.name })).toBeDisabled();
    fireEvent.click(screen.getAllByRole('checkbox', { name: clericCantrips[0].name })[0]);
    expect(latest.current.spellcasting?.byClass?.cleric?.cantrips).toEqual(chosen.slice(1));
  });

  it('gives each class of a multiclass character its own fold', () => {
    renderPrepared({
      level: 6,
      classes: [
        { id: 'wizard', level: 3 },
        { id: 'cleric', level: 3 },
      ],
    });
    expect(screen.getByRole('button', { name: /More Wizard cantrips you can learn/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /More Cleric cantrips you can learn/ })).toBeInTheDocument();
  });
});
