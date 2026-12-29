import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useD20Roller } from '../useD20Roller';
import { RollLogContext } from '../rollLogContext';
import { BonusDiceContext, useBonusDice } from '../bonusDiceContext';
import { HeroicInspirationContext } from '../heroicInspirationContext';
import { useBonusDiceState } from '../../../hooks/useBonusDiceState';
import { describeRoll } from '../../../logic/one-tap-roll';
import type { RollEventPayload } from '../../../types/character';
function Inner({ held }: { held: boolean }) {
  const bonus = useBonusDice();
  const [text, setText] = useState('');
  const roller = useD20Roller((roll) => setText(describeRoll(roll)));
  return (
    <div>
      <button type="button" onClick={() => bonus.add(4, 'Bless')}>
        add bless
      </button>
      <button
        type="button"
        onClick={() => roller.start({ title: 'Perception check', exhaustionLevel: 0, modifiers: [{ label: 'Wisdom', value: 2 }] })}
      >
        Roll it
      </button>
      <p data-testid="out">{text}</p>
      <p data-testid="held">{String(held)}</p>
      <p data-testid="pending">{bonus.pending.length}</p>
      {roller.chips}
    </div>
  );
}
function Harness({ held: initialHeld = true }: { held?: boolean }) {
  const [held, setHeld] = useState(initialHeld);
  const bonus = useBonusDiceState();
  return (
    <BonusDiceContext.Provider value={bonus}>
      <HeroicInspirationContext.Provider value={{ held, spend: () => setHeld(false), restore: () => setHeld(true) }}>
        <Inner held={held} />
      </HeroicInspirationContext.Provider>
    </BonusDiceContext.Provider>
  );
}function renderLogged(ui: React.ReactElement) {
  const logged: RollEventPayload[] = [];
  render(<RollLogContext.Provider value={{ logRoll: (p) => logged.push(p) }}>{ui}</RollLogContext.Provider>);
  return logged;
}
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
// PHB 2024 "Heroic Inspiration" (Docs/PlayersHandbook.md L498-L500): reroll a die after rolling it and use the new roll.
describe('Heroic Inspiration reroll (improvement program A1)', () => {
  it('offers no reroll when Heroic Inspiration is not held', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    renderLogged(<Harness held={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.queryByRole('button', { name: /Heroic Inspiration/ })).toBeNull();
  });
  it('rerolls the die, must use the new roll, clears the flag and logs it; Undo restores both', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.0); // face 1
    const logged = renderLogged(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.getByTestId('out')).toHaveTextContent('3 (rolled 1)');
    random.mockReturnValue(0.4); // face 9
    fireEvent.click(screen.getByRole('button', { name: 'Spend Heroic Inspiration: reroll this roll' }));
    expect(screen.getByTestId('out')).toHaveTextContent('11 (rolled 9)');
    expect(screen.getByTestId('held')).toHaveTextContent('false');
    expect(screen.getByTestId('heroic-reroll-result')).toHaveTextContent('the 1 became 9');
    expect(logged.map((p) => [p.name, p.natural, p.total])).toEqual([
      ['Perception check', 1, 3],
      ['Perception check (Heroic Inspiration reroll)', 9, 11],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('out')).toHaveTextContent('3 (rolled 1)');
    expect(screen.getByTestId('held')).toHaveTextContent('true');
  });
  it('with Advantage the player picks which one of the two dice to reroll', () => {
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.5).mockReturnValueOnce(0.1); // 11 and 3
    renderLogged(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Advantage' })); // rerolls both
    random.mockReset();
    random.mockReturnValueOnce(0.5).mockReturnValueOnce(0.1);
    fireEvent.click(screen.getByRole('button', { name: 'Advantage' }));
    random.mockReturnValue(0.95); // new face 20
    fireEvent.click(screen.getByRole('button', { name: /reroll the second die/ }));
    expect(screen.getByTestId('out')).toHaveTextContent('22 (rolled 20 of 11 and 20, Advantage)');
  });
});
describe('Bonus dice on the next roll (improvement program A2)', () => {
  it('rolls the die with the next roll, shows it in the text and the roll log, then clears it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // d4 shows 4, d20 shows 20
    const logged = renderLogged(<Harness held={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'add bless' }));
    expect(screen.getByTestId('pending')).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.getByTestId('out')).toHaveTextContent('26 (rolled 20, Bless (1d4) +4)'); // 20 + 2 + 4
    expect(screen.getByTestId('pending')).toHaveTextContent('0');
    expect(logged[0]).toMatchObject({ total: 26, detail: 'Bless (1d4) +4' });
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(screen.getByTestId('out')).toHaveTextContent('22 (rolled 20)');
    expect(logged[1].detail).toBeUndefined();
  });
  it('keeps the same bonus die when Advantage or Disadvantage rerolls the series', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // d4 shows 3, d20 shows 11
    renderLogged(<Harness held={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'add bless' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Advantage' }));
    expect(screen.getByTestId('out')).toHaveTextContent('16 (rolled 11 of 11 and 11, Advantage, Bless (1d4) +3)');
  });
});