import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useD20Roller } from '../useD20Roller';
import { RollLogContext } from '../rollLogContext';
import { describeRoll } from '../../../logic/one-tap-roll';
import type { RollEventPayload } from '../../../types/character';
import type { D20Mode } from '../../../logic/dice';

function Harness({ initialMode = 'normal' as D20Mode }: { initialMode?: D20Mode }) {
  const [text, setText] = useState('');
  const roller = useD20Roller((roll, info) => setText(`${info.reroll ? 'again' : 'first'}: ${describeRoll(roll)}`));
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          roller.start({ title: 'Perception check', exhaustionLevel: 0, modifiers: [{ label: 'Wisdom', value: 2 }], initialMode })
        }
      >
        Roll it
      </button>
      <p data-testid="out">{text}</p>
      {roller.chips}
      {roller.prompt}
    </div>
  );
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useD20Roller', () => {
  it('rolls in one tap in the suggested mode, with no dialog, and offers chips to reroll', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // face 11
    render(<Harness initialMode="disadvantage" />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('out')).toHaveTextContent('first: 13 (rolled 11 of 11 and 11, Disadvantage)');
    expect(screen.getByRole('button', { name: 'Disadvantage', pressed: true })).toBeInTheDocument();
  });

  it('a chip rerolls on the same line in the chosen mode', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValueOnce(0.05).mockReturnValueOnce(0.95);
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.getByTestId('out')).toHaveTextContent('first: 13 (rolled 11)');
    fireEvent.click(screen.getByRole('button', { name: 'Advantage' }));
    expect(screen.getByTestId('out')).toHaveTextContent('again: 22 (rolled 20 of 2 and 20, Advantage)');
    expect(screen.getByRole('button', { name: 'Advantage', pressed: true })).toBeInTheDocument();
  });

  it('records every roll in the roll log', () => {
    const logged: RollEventPayload[] = [];
    render(
      <RollLogContext.Provider value={{ logRoll: (p) => logged.push(p) }}>
        <Harness />
      </RollLogContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disadvantage' }));
    expect(logged.map((p) => [p.name, p.mode])).toEqual([
      ['Perception check', 'normal'],
      ['Perception check', 'disadvantage'],
    ]);
  });

  it('opens the dialog for manual dice and hands back the typed die', () => {
    localStorage.setItem('dnd-dice-entry-mode', 'manual');
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
    expect(screen.getByTestId('out')).toHaveTextContent('first: 17 (rolled 15)');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
