import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SpellcastingQuickCard } from '../SpellcastingQuickCard';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { castSlotOptions, planCast } from '../../../logic/spell-slot-spend';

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

/** Level 3 Wizard: four level 1 and two level 2 slots (PHB 2024 Wizard Features). */
function wizard(overrides: Partial<Character> = {}): Character {
  const base = createCharacter('Caster');
  return {
    ...base,
    level: 3,
    classes: [{ id: 'wizard', level: 3 }],
    spellcasting: {
      byClass: {
        wizard: { cantrips: ['fire-bolt'], spellbook: ['magic-missile', 'fog-cloud'], prepared: ['magic-missile', 'fog-cloud'] },
      },
    },
    ...overrides,
  };
}

function setup(overrides: Partial<Character> = {}) {
  const initial = wizard(overrides);
  latest = initial;
  notify.mockClear();
  render(<Harness initial={initial} />);
}

/** One tap on Cast spends the lowest slot that can cast the spell (owner decision D-4). */
function castLowest(spell: string, _level: number) {
  fireEvent.click(screen.getByRole('button', { name: `Cast ${spell}` }));
}

describe('Cast action', () => {
  it('casting a cantrip spends no slot', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fire Bolt' }));
    expect(latest.spellcasting?.slotsExpended?.[1] ?? 0).toBe(0);
    expect(latest.spellcasting?.slotsExpended?.[2] ?? 0).toBe(0);
    expect(screen.getByTestId('slots-Level 1')).toHaveTextContent('Level 1: 4/4');
  });

  it('spends a slot of the spell\'s own level first', () => {
    setup();
    castLowest('Magic Missile', 1);
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(1);
    expect(latest.spellcasting?.slotsExpended?.[2] ?? 0).toBe(0);
    expect(notify).toHaveBeenCalledWith('Cast Magic Missile with a level 1 slot.');
  });

  it('escalates to the lowest higher slot only when the spell\'s own level is spent', () => {
    setup({ spellcasting: { ...wizard().spellcasting, slotsExpended: { 1: 4 } } });
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile' }));
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(4);
    expect(latest.spellcasting?.slotsExpended?.[2]).toBe(1);
    expect(screen.getByTestId('slots-Level 2')).toHaveTextContent('Level 2: 1/2');
  });

  it('is disabled with a reason when no valid slot remains', () => {
    setup({ spellcasting: { ...wizard().spellcasting, slotsExpended: { 1: 4, 2: 2 } } });
    expect(screen.getByRole('button', { name: 'Cast Magic Missile' })).toBeDisabled();
    expect(screen.getAllByRole('note').some((n) => n.textContent === 'No 1st-level+ slots remaining')).toBe(true);
    // A cantrip is still castable.
    expect(screen.getByRole('button', { name: 'Cast Fire Bolt' })).toBeEnabled();
  });

  it('a concentration spell ends the previous Concentration through the shared logic', () => {
    setup({ concentration: { spellId: 'bless' } });
    castLowest('Fog Cloud', 1);
    expect(latest.concentration?.spellId).toBe('fog-cloud');
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(1);
    expect(notify).toHaveBeenCalledWith(
      'Cast Fog Cloud with a level 1 slot. Now concentrating on Fog Cloud. Concentration on Bless ended.',
      expect.objectContaining({ label: 'Track 600 rounds' }), // Fog Cloud: Concentration, up to 1 hour
    );
  });

  it('a non-concentration spell leaves current Concentration alone', () => {
    setup({ concentration: { spellId: 'bless' } });
    castLowest('Magic Missile', 1);
    expect(latest.concentration?.spellId).toBe('bless');
  });

  it('leaves the same state as tapping the matching pip by hand', () => {
    setup();
    castLowest('Magic Missile', 1);
    const viaCast = latest;
    const castPips = screen.getByTestId('slots-Level 1').textContent;

    document.body.innerHTML = '';
    setup();
    fireEvent.click(within(screen.getByTestId('slots-Level 1')).getAllByRole('button', { name: 'Spend a Level 1 slot' })[0]!);
    expect(latest.spellcasting?.slotsExpended).toEqual(viaCast.spellcasting?.slotsExpended);
    expect(screen.getByTestId('slots-Level 1').textContent).toBe(castPips);
  });
});

describe('Slot picker (UX report P8)', () => {
  it('Cast spends the lowest slot in one tap', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile' }));
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(1);
    expect(latest.spellcasting?.slotsExpended?.[2] ?? 0).toBe(0);
    expect(notify).toHaveBeenCalledWith('Cast Magic Missile with a level 1 slot.');
  });
  it('the Higher slot control offers the slots, lowest first', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile at a higher slot' }));
    const picker = within(screen.getByRole('group', { name: 'Slot for Magic Missile' }));
    expect(picker.getAllByRole('button').map((b) => b.textContent).slice(1)).toEqual(['Level 1', 'Level 2', 'Cancel']);
    expect(latest.spellcasting?.slotsExpended).toBeUndefined();
  });

  it('spends the chosen higher slot and nothing else', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile at a higher slot' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile with a level 2 slot' }));
    expect(latest.spellcasting?.slotsExpended?.[2]).toBe(1);
    expect(latest.spellcasting?.slotsExpended?.[1] ?? 0).toBe(0);
    expect(notify).toHaveBeenCalledWith('Cast Magic Missile with a level 2 slot.');
    expect(screen.queryByRole('group', { name: 'Slot for Magic Missile' })).toBeNull();
  });

  it('Cancel closes the picker without spending a slot', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile at a higher slot' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Slot for Magic Missile' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Slot for Magic Missile' })).toBeNull();
    expect(latest.spellcasting?.slotsExpended).toBeUndefined();
  });

  it('has no Higher slot control when no higher slot is available', () => {
    setup({ spellcasting: { ...wizard().spellcasting, slotsExpended: { 2: 2 } } });
    expect(screen.queryByRole('button', { name: 'Cast Magic Missile at a higher slot' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cast Magic Missile' }));
    expect(screen.queryByRole('group', { name: 'Slot for Magic Missile' })).toBeNull();
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(1);
  });
});

describe('planCast', () => {
  it('lists every slot that can cast a spell, lowest first', () => {
    expect(castSlotOptions(wizard(), 1).map((o) => o.level)).toEqual([1, 2]);
    expect(castSlotOptions(wizard(), 2).map((o) => o.level)).toEqual([2]);
    expect(castSlotOptions(wizard(), 0)).toEqual([]);
  });

  it('treats level 0 as a cantrip', () => {
    expect(planCast(wizard(), 0)).toEqual({ kind: 'cantrip' });
  });
  it('picks the lowest available slot at or above the spell level', () => {
    expect(planCast(wizard(), 1)).toEqual({ kind: 'slot', source: 'spellcasting', level: 1 });
    expect(planCast(wizard(), 2)).toEqual({ kind: 'slot', source: 'spellcasting', level: 2 });
    expect(planCast(wizard(), 3)).toEqual({ kind: 'none', reason: 'No 3rd-level+ slots remaining' });
  });
});
