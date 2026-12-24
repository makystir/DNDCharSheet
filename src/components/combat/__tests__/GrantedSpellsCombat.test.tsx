import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SpellcastingQuickCard } from '../SpellcastingQuickCard';
import { CombatPage } from '../../pages/CombatPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { characterResources } from '../../../logic/resources';
import { combatGrantedSources } from '../../../logic/granted-spells';

let latest: Character;
const notify = vi.fn();

function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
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

/** A level 3 Infernal Tiefling Fighter: no class spellcasting, Charisma 16 (+3), Proficiency Bonus +2. */
function tieflingFighter(overrides: Partial<Character> = {}, species: Record<string, unknown> = {}): Character {
  return {
    ...createCharacter('Tiefling'),
    level: 3,
    classes: [{ id: 'fighter', level: 3 }],
    abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 16 },
    species: { id: 'tiefling', fiendishLegacy: 'infernal', spellcastingAbility: 'cha', ...species } as unknown as Character['species'],
    ...overrides,
  } as Character;
}

function setup(character: Character) {
  latest = character;
  notify.mockClear();
  return render(<Harness initial={character} />);
}

describe('Granted spells on Combat for a character with no class spellcasting', () => {
  it('shows a Spellcasting card with only the granted spells (PHB 2024 p.197 Fiendish Legacy)', () => {
    setup(tieflingFighter());
    expect(screen.getByRole('heading', { name: 'Spellcasting' })).toBeInTheDocument();
    const list = screen.getByRole('region', { name: /Tiefling \(Infernal\) spells to cast/ });
    expect(within(list).getByText('Fire Bolt')).toBeInTheDocument();
    expect(within(list).getByText('Hellish Rebuke')).toBeInTheDocument();
    // No class slots for a Fighter.
    expect(screen.queryByRole('group', { name: 'Spell slots' })).toBeNull();
  });

  it('renders nothing for a character with no class spells and no granted spells', () => {
    const { container } = setup({ ...createCharacter('Plain'), classes: [{ id: 'fighter', level: 1 }] });
    expect(container).toBeEmptyDOMElement();
  });

  it('explains the save DC and spell attack: 8 + Proficiency + Charisma mod, Proficiency + Charisma mod (PHB 2024 ch.7)', () => {
    setup(tieflingFighter());
    const list = screen.getByRole('region', { name: /Tiefling \(Infernal\) spells to cast/ });
    expect(within(list).getByText('Save DC')).toBeInTheDocument();
    // DC 8 + 2 + 3 = 13, attack 2 + 3 = +5.
    expect(within(list).getByText('13')).toBeInTheDocument();
    expect(within(list).getByText('+5')).toBeInTheDocument();
  });

  it('casting a granted cantrip spends nothing and offers Roll damage', () => {
    setup(tieflingFighter());
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fire Bolt' }));
    expect(notify).toHaveBeenCalledWith('Cast Fire Bolt.');
    expect(screen.getByRole('button', { name: 'Roll damage for Fire Bolt' })).toBeInTheDocument();
  });

  it('a free cast spends one use of species.<spellId>, then offers Roll damage; no slot Cast button without slots', () => {
    setup(tieflingFighter());
    expect(screen.queryByRole('button', { name: 'Cast Hellish Rebuke' })).toBeNull();
    expect(characterResources(latest).find((r) => r.id === 'species.hellish-rebuke')).toMatchObject({ remaining: 1, max: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Cast Hellish Rebuke without a spell slot' }));
    expect(characterResources(latest).find((r) => r.id === 'species.hellish-rebuke')?.remaining).toBe(0);
    expect(screen.getByRole('button', { name: 'Cast Hellish Rebuke without a spell slot' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Roll damage for Hellish Rebuke' })).toBeInTheDocument();
  });

  it('asks for a spellcasting ability when none is chosen, with no DC or attack', () => {
    setup(tieflingFighter({}, { spellcastingAbility: undefined }));
    expect(screen.getByRole('note')).toHaveTextContent('Pick Intelligence, Wisdom or Charisma');
    expect(screen.queryByText('Save DC')).toBeNull();
  });
});

describe('Combat page headings for a character with only granted spells', () => {
  it('calls the group "Spells and turn options" and renders the Spellcasting card', () => {
    render(<CombatPage character={tieflingFighter()} onChange={() => {}} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Spells and turn options' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spellcasting' })).toBeInTheDocument();
  });
});

describe('Granted spells for a class caster', () => {
  /** A level 3 Infernal Tiefling Wizard who prepared Fire Bolt as a Wizard cantrip. */
  function tieflingWizard(): Character {
    return {
      ...tieflingFighter({
        classes: [{ id: 'wizard', level: 3 }],
        spellcasting: { byClass: { wizard: { cantrips: ['fire-bolt'], spellbook: ['magic-missile'], prepared: ['magic-missile'] } } },
      }),
    };
  }

  it('lists a spell the class already shows once, but keeps a free-cast spell', () => {
    const c = tieflingWizard();
    const shown = new Set(['fire-bolt', 'magic-missile']);
    const [source] = combatGrantedSources(c, shown);
    expect(source?.cantrips).toEqual(['thaumaturgy']);
    expect(source?.spells).toEqual(['hellish-rebuke']);
    setup(c);
    expect(screen.getAllByText('Fire Bolt')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Cast Hellish Rebuke without a spell slot' })).toBeInTheDocument();
  });
});
