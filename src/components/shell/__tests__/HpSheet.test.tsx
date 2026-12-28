import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { HpSheet } from '../HpSheet';
import { createCharacter } from '../../../storage/character-store';
import { effectiveHp } from '../../../logic/hit-points-state';
import { DICE_ENTRY_MODE_KEY } from '../../../hooks/useDiceEntryMode';
import type { Character } from '../../../types/character';

let latest: Character;
const onClose = vi.fn();
const onOpenCombat = vi.fn();
const onNotify = vi.fn();

function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  return (
    <HpSheet
      character={character}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
      onNotify={onNotify}
      onClose={onClose}
      onOpenCombat={onOpenCombat}
    />
  );
}

function fighter(overrides: Partial<Character> = {}): Character {
  const base = createCharacter('Tester');
  return {
    ...base,
    level: 3,
    classes: [{ id: 'fighter', level: 3 }],
    abilities: { ...base.abilities, con: 14 },
    hpMax: 40,
    currentHp: 30,
    ...overrides,
  };
}

function renderSheet(overrides: Partial<Character> = {}) {
  latest = fighter(overrides);
  render(<Harness initial={latest} />);
}

const amount = () => screen.getByLabelText('Amount');
function enter(value: string) {
  fireEvent.change(amount(), { target: { value } });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(DICE_ENTRY_MODE_KEY, 'manual');
  onClose.mockClear();
  onOpenCombat.mockClear();
  onNotify.mockClear();
});

describe('HpSheet', () => {
  it('is a dialog with one amount field and Damage, Heal and Temp HP buttons', () => {
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Hit Points' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Amount')).toHaveLength(1);
    for (const name of ['Damage', 'Heal', 'Temp HP']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('shows current and max Hit Points with breakdowns', () => {
    renderSheet();
    expect(screen.getByRole('button', { name: /^Current HP:/ })).toHaveTextContent('30');
    expect(screen.getByRole('button', { name: /^Max HP:/ })).toHaveTextContent('40');
  });

  it('a plain Damage lowers Hit Points and closes the sheet (audit I-3, decision D-2)', () => {
    renderSheet();
    enter('7');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(latest.currentHp).toBe(23);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('Enter in the amount field applies Damage', () => {
    renderSheet();
    enter('7');
    fireEvent.keyDown(amount(), { key: 'Enter' });
    expect(latest.currentHp).toBe(23);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('Enter with no amount does nothing', () => {
    renderSheet();
    fireEvent.keyDown(amount(), { key: 'Enter' });
    expect(latest.currentHp).toBe(30);
    expect(onClose).not.toHaveBeenCalled();
  });
  it('stays open when the hit drops you to 0 Hit Points (death saves need you)', () => {
    renderSheet();
    enter('30');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('hp-sheet-status')).toHaveTextContent('Dropped to 0 Hit Points.');
  });
  it('stays open when the hit kills the character (Massive Damage)', () => {
    renderSheet();
    enter('200');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('hp-sheet-status')).toHaveTextContent('Massive Damage');
  });

  it('Damage is absorbed by Temp HP first', () => {
    renderSheet({ tempHp: 5 });
    enter('8');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(latest.tempHp ?? 0).toBe(0);
    expect(latest.currentHp).toBe(27);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Heal restores Hit Points up to the maximum', () => {
    renderSheet();
    enter('25');
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));
    expect(effectiveHp(latest)).toBe(40);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Temp HP grants Temp HP when there are none', () => {
    renderSheet();
    enter('6');
    fireEvent.click(screen.getByRole('button', { name: 'Temp HP' }));
    expect(latest.tempHp).toBe(6);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Temp HP does not stack: it asks to keep or replace, and Replace applies the new value', () => {
    renderSheet({ tempHp: 4 });
    enter('9');
    fireEvent.click(screen.getByRole('button', { name: 'Temp HP' }));
    const prompt = screen.getByRole('group', { name: 'Keep or replace Temporary Hit Points' });
    expect(latest.tempHp).toBe(4);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(within(prompt).getByRole('button', { name: 'Replace with 9' }));
    expect(latest.tempHp).toBe(9);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: 'Keep or replace Temporary Hit Points' })).toBeNull();
  });

  it('Keep leaves the Temp HP you had', () => {
    renderSheet({ tempHp: 12 });
    enter('3');
    fireEvent.click(screen.getByRole('button', { name: 'Temp HP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep 12' }));
    expect(latest.tempHp).toBe(12);
  });

  it('asks for a Concentration check after damage while concentrating', () => {
    renderSheet({ concentration: { spellId: 'fog-cloud' } });
    enter('10');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(screen.getByTestId('concentration-prompt')).toBeInTheDocument();
    expect(screen.getByTestId('hp-sheet-status')).toHaveTextContent('Constitution save DC 10');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows no Concentration check when not concentrating', () => {
    renderSheet();
    enter('10');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(screen.queryByTestId('concentration-prompt')).toBeNull();
  });

  it('turns the controls off and says why when no maximum is set', () => {
    renderSheet({ hpMax: undefined, currentHp: undefined, classes: [], level: 1 });
    expect(screen.getByTestId('hp-sheet-no-max')).toBeInTheDocument();
    expect(amount()).toBeDisabled();
  });

  it('Done and Escape close the sheet; the Combat link opens Combat', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: /Damage type and modifiers/ }));
    expect(onOpenCombat).toHaveBeenCalledTimes(1);
  });

  it('Escape inside a nested roll dialog does not close the sheet', () => {
    renderSheet({ concentration: { spellId: 'fog-cloud' } });
    enter('10');
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Constitution save' }));
    const rollDialog = screen.getByRole('dialog', { name: 'Concentration Constitution Save' });
    fireEvent.keyDown(within(rollDialog).getByLabelText('Your d20 roll'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
