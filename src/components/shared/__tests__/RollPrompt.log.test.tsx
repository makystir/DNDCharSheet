import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RollPrompt } from '../RollPrompt';
import { RollLogContext } from '../rollLogContext';

function renderPrompt(logRoll: () => void, exhaustionLevel = 0, attack = false) {
  const onResolve = vi.fn();
  render(
    <RollLogContext.Provider value={{ logRoll }}>
      <RollPrompt
        title="Strength saving throw"
        exhaustionLevel={exhaustionLevel}
        modifiers={[{ label: 'Strength modifier', value: 3 }]}
        attack={attack}
        onResolve={onResolve}
        onClose={vi.fn()}
        diceEntryMode="manual"
      />
    </RollLogContext.Provider>,
  );
  return { onResolve };
}

describe('RollPrompt roll log (UX report P25)', () => {
  it('records the applied roll, named after the prompt, with the kept die and the total', () => {
    const logRoll = vi.fn();
    const { onResolve } = renderPrompt(logRoll);
    fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(logRoll).not.toHaveBeenCalled(); // resolving only shows the result
    fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
    expect(logRoll).toHaveBeenCalledTimes(1);
    expect(logRoll).toHaveBeenCalledWith({
      name: 'Strength saving throw',
      natural: 14,
      total: 17,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
    });
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  it('records Exhaustion in the total and flags a natural 1 on an attack only', () => {
    const logRoll = vi.fn();
    renderPrompt(logRoll, 1, true);
    fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
    expect(logRoll).toHaveBeenCalledWith(expect.objectContaining({ natural: 1, total: 2, isFumble: true }));
  });

  it('does not flag a natural 1 or 20 on a save (PHB 2024 "Rolling 20 or 1": attack rolls only)', () => {
    for (const face of ['1', '20']) {
      const logRoll = vi.fn();
      const { unmount } = render(
        <RollLogContext.Provider value={{ logRoll }}>
          <RollPrompt title="Dexterity saving throw" exhaustionLevel={0} onResolve={vi.fn()} onClose={vi.fn()} diceEntryMode="manual" />
        </RollLogContext.Provider>,
      );
      fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: face } });
      fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
      expect(logRoll).toHaveBeenCalledWith(expect.objectContaining({ natural: Number(face), isCrit: false, isFumble: false }));
      unmount();
    }
  });
  it('does not record a roll that is cancelled', () => {
    const logRoll = vi.fn();
    renderPrompt(logRoll);
    fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit result' }));
    expect(logRoll).not.toHaveBeenCalled();
  });

  it('works without a provider (logging is a no-op)', () => {
    const onResolve = vi.fn();
    render(
      <RollPrompt title="Plain" exhaustionLevel={0} onResolve={onResolve} onClose={vi.fn()} diceEntryMode="manual" />,
    );
    fireEvent.change(screen.getByLabelText('Your d20 roll'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply result' }));
    expect(onResolve).toHaveBeenCalledTimes(1);
  });
});
