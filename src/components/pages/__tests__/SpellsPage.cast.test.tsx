import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SpellsPage } from '../SpellsPage';
import { SpellcastingQuickCard } from '../../combat/SpellcastingQuickCard';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

let latest: Character;
const notify = vi.fn();

/** Level 3 Wizard: four level 1 and two level 2 slots. */
function wizard(): Character {
  return {
    ...createCharacter('Caster'),
    level: 3,
    classes: [{ id: 'wizard', level: 3 }],
    spellcasting: {
      byClass: {
        wizard: {
          cantrips: ['fire-bolt'],
          spellbook: ['magic-missile', 'fog-cloud', 'shield'],
          prepared: ['magic-missile', 'fog-cloud', 'shield'],
        },
      },
    },
  };
}

function renderSpells() {
  latest = wizard();
  notify.mockClear();
  function Harness() {
    const [character, setCharacter] = useState(latest);
    return (
      <SpellsPage
        character={character}
        onNotify={notify}
        onChange={(next) => {
          latest = next;
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
}

function renderCombatCard() {
  latest = wizard();
  notify.mockClear();
  function Harness() {
    const [character, setCharacter] = useState(latest);
    return (
      <SpellcastingQuickCard
        character={character}
        onNotify={notify}
        onChange={(next) => {
          latest = next;
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
}

beforeEach(() => {
  localStorage.clear();
});

describe('Cast on the Spells page (UX report P8)', () => {
  it('casts a cantrip and a spell from the Your spells list, with the slot picker for a higher slot', () => {
    renderSpells();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fire Bolt' }));
    expect(notify).toHaveBeenLastCalledWith('Cast Fire Bolt.');
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile' }));
    expect(screen.getByRole('group', { name: 'Slot for Magic Missile' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile with a level 2 slot' }));
    expect(latest.spellcasting?.slotsExpended?.[2]).toBe(1);
    expect(notify).toHaveBeenLastCalledWith('Cast Magic Missile with a level 2 slot.');
  });

  it('a Concentration spell cast here starts Concentration', () => {
    renderSpells();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fog Cloud' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fog Cloud with a level 1 slot' }));
    expect(latest.concentration?.spellId).toBe('fog-cloud');
  });
});

describe('Pinned spells (UX report P18)', () => {
  it('pins from the Spells page and lists the pinned spell first', () => {
    renderSpells();
    fireEvent.click(screen.getByRole('button', { name: 'Pin Shield to the top' }));
    expect(latest.pinnedSpells).toEqual(['shield']);
    const level1 = screen.getByRole('list', { name: /level 1 prepared spells/ });
    expect(within(level1).getAllByRole('listitem')[0]).toHaveTextContent('Shield');
  });

  it('the Combat card shows pinned spells under a Pinned heading and not twice', () => {
    renderCombatCard();
    expect(screen.queryByRole('region', { name: 'Pinned spells' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pin Shield to the top' }));
    const pinned = within(screen.getByRole('region', { name: 'Pinned spells' }));
    expect(pinned.getByRole('button', { name: 'Cast Shield' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Cast Shield' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Shield' }));
    expect(screen.queryByRole('region', { name: 'Pinned spells' })).toBeNull();
    expect(latest.pinnedSpells).toBeUndefined();
  });

  it('ignores a pinned id that is not on the sheet', () => {
    latest = { ...wizard(), pinnedSpells: ['not-a-spell', 'fireball'] };
    render(<SpellcastingQuickCard character={latest} onChange={() => {}} />);
    expect(screen.queryByRole('region', { name: 'Pinned spells' })).toBeNull();
  });

  it('hides the concentration tracker while a slot can cast the spell (audit I-11)', () => {
    renderCombatCard();
    expect(screen.queryByRole('button', { name: /Track concentration on Fog Cloud/ })).toBeNull();
  });
  it('labels the concentration tracker so it is not mistaken for Cast', () => {
    latest = { ...wizard(), spellcasting: { ...wizard().spellcasting!, slotsExpended: { 1: 4, 2: 2 } } };
    render(<SpellcastingQuickCard character={latest} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Track concentration on Fog Cloud (cast another way)' })).toHaveTextContent(
      'Track concentration',
    );
  });
});
