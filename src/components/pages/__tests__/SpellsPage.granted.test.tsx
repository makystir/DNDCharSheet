import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SpellsPage } from '../SpellsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { visibleNavItems } from '../../layout/navItems';
import { rechargeResources } from '../../../logic/resources';

let latest: Character;
const notify = vi.fn();

function render_(start: Character) {
  latest = start;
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

/** A level 5 Tiefling (Infernal, Charisma 16) Fighter: no class spellcasting. */
function tieflingFighter(): Character {
  return {
    ...createCharacter('Ash'),
    level: 5,
    classes: [{ id: 'fighter', level: 5 }],
    abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 16 },
    species: { id: 'tiefling', fiendishLegacy: 'infernal', spellcastingAbility: 'cha', size: 'medium' },
  };
}

beforeEach(() => {
  localStorage.clear();
  notify.mockClear();
});
afterEach(cleanup);

describe('Species and feat spells on the Spells page (FEAT-007)', () => {
  it('shows a Tiefling Fighter the Spells tab and a Species spells section with DC and attack', () => {
    const c = tieflingFighter();
    expect(visibleNavItems(c).some((i) => i.id === 'spells')).toBe(true);
    render_(c);
    const section = screen.getByRole('region', { name: 'Tiefling (Infernal) spells' });
    expect(within(section).getByText(/Spellcasting ability: Charisma/)).toBeInTheDocument();
    // PB 3 + Cha 3: DC 14, attack +6 (PHB 2024 ch.7 Spellcasting).
    expect(within(section).getByRole('button', { name: /Tiefling \(Infernal\) spell save DC/ })).toHaveTextContent('14');
    expect(within(section).getByRole('button', { name: /Tiefling \(Infernal\) spell attack/ })).toHaveTextContent('+6');
    const cantrips = within(section).getByRole('list', { name: 'Tiefling (Infernal) cantrips' });
    expect(cantrips).toHaveTextContent('Fire Bolt');
    expect(cantrips).toHaveTextContent('Thaumaturgy');
    const spells = within(section).getByRole('list', { name: 'Tiefling (Infernal) prepared spells' });
    expect(spells).toHaveTextContent('Hellish Rebuke');
    expect(spells).toHaveTextContent('Darkness');
  });

  it('casts a lineage spell once per Long Rest without a slot', () => {
    render_(tieflingFighter());
    const free = screen.getByRole('button', { name: 'Cast Darkness without a spell slot' });
    fireEvent.click(free);
    expect(latest.resourcesSpent?.['species.darkness']).toBe(1);
    expect(screen.getByRole('button', { name: 'Cast Darkness without a spell slot' })).toBeDisabled();
    expect(rechargeResources(latest, 'long').character.resourcesSpent?.['species.darkness']).toBeUndefined();
  });

  it('shows an Acolyte its Magic Initiate spells and free cast in a Feat spells section', () => {
    const c: Character = {
      ...createCharacter('Mira'),
      level: 1,
      classes: [{ id: 'fighter', level: 1 }],
      abilities: { str: 15, dex: 12, con: 14, int: 10, wis: 14, cha: 8 },
      advancement: {
        feats: [
          {
            featId: 'magic-initiate-cleric',
            level: 0,
            choices: { spells: { cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' } },
          },
        ],
      },
    };
    render_(c);
    const section = screen.getByRole('region', { name: 'Magic Initiate (Cleric) spells' });
    expect(within(section).getByRole('list', { name: 'Magic Initiate (Cleric) cantrips' })).toHaveTextContent('Sacred Flame');
    expect(within(section).getByText(/1 of 1 free cast per Long Rest/)).toBeInTheDocument();
    fireEvent.click(within(section).getByRole('button', { name: 'Cast Bless without a spell slot' }));
    expect(latest.resourcesSpent?.['feat:magic-initiate-cleric.free-cast']).toBe(1);
  });

  it('keeps the Spells tab hidden for a character with no spells of any kind', () => {
    const c: Character = { ...createCharacter('Bo'), classes: [{ id: 'fighter', level: 1 }], species: { id: 'dwarf' } };
    expect(visibleNavItems(c).some((i) => i.id === 'spells')).toBe(false);
  });
});
