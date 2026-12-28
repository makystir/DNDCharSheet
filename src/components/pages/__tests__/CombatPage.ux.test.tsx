import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CombatPage } from '../CombatPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

/** Stateful Combat page harness that also records Toast notices. */
function renderCombat(overrides: Partial<Character> = {}) {
  const onNotify = vi.fn();
  const latest: { current: Character } = { current: { ...createCharacter('Tester'), ...overrides } };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest.current);
    return (
      <CombatPage
        character={character}
        onChange={(next) => {
          latest.current = next;
          setCharacter(next);
        }}
        onNotify={onNotify}
      />
    );
  }
  render(<Harness />);
  return { latest, onNotify };
}

const wizard: Partial<Character> = {
  level: 5,
  classes: [{ id: 'wizard', level: 5 }],
  spellcasting: {
    byClass: {
      wizard: {
        spellbook: ['magic-missile', 'hold-person', 'web'],
        prepared: ['magic-missile', 'hold-person', 'web'],
      },
    },
  },
};

// The same Wizard with every slot spent, so no slot can cast a spell and Track concentration shows (audit I-11).
const wizardNoSlots: Partial<Character> = {
  ...wizard,
  spellcasting: { ...wizard.spellcasting!, slotsExpended: { 1: 4, 2: 3, 3: 2 } },
};
describe('Combat status strip: conditions and resources (UX audit E2.3, E2.7)', () => {
  it('shows a chip for each active condition', () => {
    renderCombat({ conditions: [{ id: 'prone' }, { id: 'frightened' }] });
    const strip = screen.getByRole('group', { name: 'Combat summary' });
    expect(within(strip).getByTestId('strip-condition-prone')).toHaveTextContent('Prone');
    expect(within(strip).getByTestId('strip-condition-frightened')).toHaveTextContent('Frightened');
  });

  it('shows Exhaustion with its level', () => {
    renderCombat({ exhaustionLevel: 2 });
    const strip = screen.getByRole('group', { name: 'Combat summary' });
    expect(within(strip).getByTestId('strip-condition-exhaustion')).toHaveTextContent('Exhaustion (2)');
  });

  it('shows no condition chips when there are none', () => {
    renderCombat();
    const strip = screen.getByRole('group', { name: 'Combat summary' });
    expect(strip.querySelector('[data-testid^="strip-condition-"]')).toBeNull();
  });

  it('shows remaining / max for a limited-use feature', () => {
    renderCombat({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const strip = screen.getByRole('group', { name: 'Combat summary' });
    const chip = strip.querySelector('[data-testid^="strip-resource-"]');
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toMatch(/Second Wind \d+\/\d+/);
  });
});

describe('Combat spell list: track concentration (UX audit Summary-1, renamed in UX report P18)', () => {
  it('starts, swaps and stops Concentration with the shared logic and Toast text', () => {
    const { latest, onNotify } = renderCombat(wizardNoSlots);
    expect(screen.queryByRole('button', { name: /Track concentration on Magic Missile/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Track concentration on Hold Person (cast another way)' }));
    expect(latest.current.concentration?.spellId).toBe('hold-person');
    expect(onNotify).toHaveBeenLastCalledWith('Now concentrating on Hold Person.');
    expect(screen.getByTestId('strip-concentration')).toHaveTextContent('Concentrating: Hold Person');

    fireEvent.click(screen.getByRole('button', { name: 'Track concentration on Web (cast another way)' }));
    expect(latest.current.concentration?.spellId).toBe('web');
    expect(onNotify).toHaveBeenLastCalledWith('Now concentrating on Web. Concentration on Hold Person ended.');

    fireEvent.click(screen.getByRole('button', { name: 'Stop tracking concentration on Web' }));
    expect(latest.current.concentration).toBeUndefined();
    expect(onNotify).toHaveBeenLastCalledWith('Concentration on Web ended.');
  });
});

describe('Combat spell list: quieter rows (audit I-11)', () => {
  it('hides Track concentration while a slot can cast the spell, and keeps Stop tracking when tracking', () => {
    const { latest } = renderCombat({ ...wizard, concentration: { spellId: 'web' } });
    expect(screen.queryByRole('button', { name: /Track concentration on Hold Person/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop tracking concentration on Web' })).toBeInTheDocument();
    expect(latest.current.concentration?.spellId).toBe('web');
  });
});
describe('Exhaustion text agrees with the code (UX audit U2.5)', () => {
  // PHB 2024 "Exhaustion [Condition]": D20 Tests are reduced by 2 x level; Speed by 5 ft x level.
  it('does not claim the static totals are untouched, and the totals do apply it', () => {
    renderCombat({ exhaustionLevel: 2 });
    const note = screen.getByTestId('active-exhaustion');
    expect(note).not.toHaveTextContent(/not applied/i);
    expect(note).toHaveTextContent(/attacks, spell attacks, skills, saving throws, Initiative/);
    // Speed in the strip is reduced by 5 x 2 = 10 ft (base 30 ft).
    expect(screen.getByTestId('strip-speed')).toHaveTextContent('20 ft');
  });
});

describe('Hit Points card wording (UX audit U2.6)', () => {
  it('uses one Amount field with Damage, Heal and Temp HP buttons, like the HP sheet', () => {
    renderCombat({ hpMax: 20 });
    expect(screen.getByRole('heading', { name: 'Change Hit Points' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Amount')).toHaveLength(1);
    for (const name of ['Damage', 'Heal', 'Temp HP']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Heal' })).toBeNull();
    expect(screen.getAllByText('Heal')).toHaveLength(1);
  });
});
