import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TurnOptionsCard } from '../TurnOptionsCard';
import { CombatRoundCard } from '../CombatRoundCard';
import { ActiveConditions } from '../ActiveConditions';
import { CheckRollList } from '../../shell/CheckRollList';
import { createCharacter } from '../../../storage/character-store';
import { nextRound } from '../../../logic/combat-round';
import type { Character } from '../../../types/character';

let latest: Character;

function Harness({ initial, onState, children }: { initial: Character; onState: (c: Character) => void; children: (c: Character, set: (n: Character) => void) => React.ReactNode }) {
  const [character, setCharacter] = useState<Character>(initial);
  return <>{children(character, (n) => { setCharacter(n); onState(n); })}</>;
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('turn chips', () => {
  it('toggle, mark the Reaction list used, never disable anything, and clear on Next round', () => {
    render(
      <Harness initial={createCharacter('T')} onState={(n) => { latest = n; }}>
        {(c, set) => (
          <>
            <CombatRoundCard character={c} onChange={set} />
            <TurnOptionsCard character={c} onChange={set} />
          </>
        )}
      </Harness>,
    );
    // The chips live on the Fight card (audit I-2), once.
    expect(screen.getAllByRole('group', { name: 'Used this turn' })).toHaveLength(1);
    const group = screen.getByRole('group', { name: 'Used this turn' });
    const labels = within(group).getAllByRole('button').map((b) => b.textContent);
    expect(labels).toEqual(['Action', 'Bonus Action', 'Reaction', 'Move', 'Free Object Interaction']);

    fireEvent.click(within(group).getByRole('button', { name: 'Reaction' }));
    expect(within(group).getByRole('button', { name: 'Reaction' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Reaction already used/)).toBeInTheDocument();
    fireEvent.click(within(group).getByRole('button', { name: 'Action' }));
    for (const b of screen.getAllByRole('button')) expect(b).not.toBeDisabled();

    expect(nextRound(latest).character.combat?.turn).toBeUndefined();
  });
});

describe('Save ends', () => {
  it('rolls the entered save, compares to the DC and offers to remove the condition on success', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.95); // face 20
    const c = { ...createCharacter('T'), conditions: [{ id: 'frightened' }] } as Character;
    render(
      <Harness initial={c} onState={(n) => { latest = n; }}>
        {(ch, set) => <ActiveConditions character={ch} onChange={set} pickerOpen={false} onClosePicker={() => {}} />}
      </Harness>,
    );
    expect(screen.getByRole('button', { name: 'Roll Frightened save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Frightened save ability'), { target: { value: 'wis' } });
    fireEvent.change(screen.getByLabelText('Frightened save DC'), { target: { value: '15' } });
    expect(latest.conditions).toEqual([{ id: 'frightened', saveAbility: 'wis', saveDc: 15 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Frightened save' }));
    expect(screen.getByRole('status')).toHaveTextContent('against DC 15: success');
    fireEvent.click(screen.getByRole('button', { name: 'End Frightened' }));
    expect(latest.conditions ?? []).toEqual([]);
  });

  it('a failed re-save keeps the condition and offers no removal', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // face 1
    const c = { ...createCharacter('T'), conditions: [{ id: 'poisoned', saveAbility: 'con', saveDc: 30 }] } as Character;
    render(
      <Harness initial={c} onState={(n) => { latest = n; }}>
        {(ch, set) => <ActiveConditions character={ch} onChange={set} pickerOpen={false} onClosePicker={() => {}} />}
      </Harness>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Roll Poisoned save' }));
    expect(screen.getByRole('status')).toHaveTextContent('failure');
    expect(screen.queryByRole('button', { name: 'End Poisoned' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Poisoned' })).toBeInTheDocument();
  });
});

describe('check advice on the Actions sheet', () => {
  it('a Poisoned character rolls a skill check with Disadvantage suggested', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const c = { ...createCharacter('T'), conditions: [{ id: 'poisoned' }] } as Character;
    render(<CheckRollList character={c} />);
    expect(screen.getByTestId('check-condition-note')).toHaveTextContent('Poisoned: Disadvantage on ability checks');
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth check' }));
    expect(screen.getByRole('button', { name: 'Disadvantage', pressed: true })).toBeInTheDocument();
  });

  it('a saving throw is not suggested Disadvantage by Poisoned', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const c = { ...createCharacter('T'), conditions: [{ id: 'poisoned' }] } as Character;
    render(<CheckRollList character={c} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Wisdom saving throw' }));
    expect(screen.getByRole('button', { name: 'Normal', pressed: true })).toBeInTheDocument();
  });

  it('Frightened asks with a tick before suggesting Disadvantage', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const c = { ...createCharacter('T'), conditions: [{ id: 'frightened' }] } as Character;
    render(<CheckRollList character={c} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth check' }));
    expect(screen.getByRole('button', { name: 'Normal', pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Source of your fear is in line of sight'));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth check' }));
    expect(screen.getByRole('button', { name: 'Disadvantage', pressed: true })).toBeInTheDocument();
  });
});
