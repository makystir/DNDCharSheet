import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ShellRestHost } from '../ShellRestHost';
import { createCharacter } from '../../../storage/character-store';
import { effectiveHp } from '../../../logic/hit-points-state';
import { DICE_ENTRY_MODE_KEY } from '../../../hooks/useDiceEntryMode';
import type { Character } from '../../../types/character';

const fighter = (): Character => ({
  ...createCharacter('Tester'),
  level: 3,
  classes: [{ id: 'fighter', level: 3 }],
  hpMax: 40,
  currentHp: 10,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(DICE_ENTRY_MODE_KEY, 'manual');
});

describe('ShellRestHost', () => {
  it('opens the Long Rest dialog, and confirming rests and closes', () => {
    const onChange = vi.fn();
    const onNotify = vi.fn();
    const onClose = vi.fn();
    render(<ShellRestHost character={fighter()} request="long" onChange={onChange} onNotify={onNotify} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: /Long Rest/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm|Take|Finish)/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(effectiveHp(onChange.mock.calls[0][0])).toBe(40);
    expect(onNotify).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens the Short Rest dialog', () => {
    render(<ShellRestHost character={fighter()} request="short" onChange={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: /Short Rest/i })).toBeInTheDocument();
  });

  it('Cancel closes without changing the character', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<ShellRestHost character={fighter()} request="long" onChange={onChange} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});
