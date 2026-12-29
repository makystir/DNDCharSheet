import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ActionSheet } from '../ActionSheet';
import { VitalsBar } from '../VitalsBar';
import { BonusDiceContext } from '../../shared/bonusDiceContext';
import { RollLogContext } from '../../shared/rollLogContext';
import { RollPrompt } from '../../shared/RollPrompt';
import { useBonusDiceState } from '../../../hooks/useBonusDiceState';
import { createCharacter } from '../../../storage/character-store';
import type { RollEventPayload } from '../../../types/character';
function Shell({ children }: { children: React.ReactNode }) {
  const state = useBonusDiceState();
  return <BonusDiceContext.Provider value={state}>{children}</BonusDiceContext.Provider>;
}
const character = { ...createCharacter('Tester'), hpMax: 10, currentHp: 10 };
function sheet() {
  return (
    <ActionSheet
      character={character}
      history={[]}
      onClearHistory={vi.fn()}
      canUndo={false}
      onUndo={vi.fn()}
      onRollCheck={vi.fn()}
      onRest={vi.fn()}
      onRedeem={vi.fn()}
      onClose={vi.fn()}
    />
  );
}
// Bless (PHB 2024 L11439), Guidance (L13773), Bardic Inspiration (L2735): dice the table adds by hand.
describe('Bonus die chips (improvement program A2)', () => {
  it('adds labelled dice, lists them and removes one', () => {
    render(
      <Shell>
        {sheet()}
        <VitalsBar character={character} onOpenHp={vi.fn()} onOpenActions={vi.fn()} />
      </Shell>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Bonus die/ }));
    fireEvent.change(screen.getByLabelText('Bonus die source'), { target: { value: 'Bless' } });
    fireEvent.click(screen.getByRole('button', { name: '+1d4' }));
    fireEvent.change(screen.getByLabelText('Bonus die source'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '+1d12' }));
    expect(screen.getByRole('button', { name: 'Remove Bless +1d4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Bonus die +1d12' })).toBeInTheDocument();
    expect(screen.getByTestId('vitals-bonus-dice')).toHaveAccessibleName(/Bless \+1d4, Bonus die \+1d12/);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Bless +1d4' }));
    expect(screen.queryByRole('button', { name: 'Remove Bless +1d4' })).toBeNull();
  });
  it('offers the five die sizes d4 to d12', () => {
    render(<Shell>{sheet()}</Shell>);
    fireEvent.click(screen.getByRole('button', { name: /^Bonus die/ }));
    for (const sides of [4, 6, 8, 10, 12]) expect(screen.getByRole('button', { name: `+1d${sides}` })).toBeInTheDocument();
  });
  it('a typed-dice roll prompt adds the die to the breakdown and the roll log', () => {
    const logged: RollEventPayload[] = [];
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // d4 shows 4
    function Add() {
      return null;
    }
    render(
      <Shell>
        <RollLogContext.Provider value={{ logRoll: (p) => logged.push(p) }}>
          {sheet()}
          <Add />
          <RollPrompt title="Strength saving throw" exhaustionLevel={0} onResolve={vi.fn()} onClose={vi.fn()} diceEntryMode="manual" />
        </RollLogContext.Provider>
      </Shell>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Bonus die/ }));
    fireEvent.change(screen.getByLabelText('Bonus die source'), { target: { value: 'Guidance' } });
    fireEvent.click(screen.getByRole('button', { name: '+1d4' }));
    fireEvent.change(screen.getAllByLabelText('Your d20 roll')[0], { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(screen.getByTestId('roll-total')).toHaveTextContent('14');
    fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
    expect(logged[0]).toMatchObject({ total: 14, detail: 'Guidance (1d4) +4' });
    vi.restoreAllMocks();
  });
});