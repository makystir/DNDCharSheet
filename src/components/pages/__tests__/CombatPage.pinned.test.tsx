import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CombatPage } from '../CombatPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { grantStartingEquipment } from '../../../logic/starting-equipment';

/** Audit I-1, owner decision D-1: the pinned quick row at the top of Combat. */
function cleric(extra: Partial<Character> = {}): Character {
  const base = {
    ...createCharacter('Mira'),
    level: 5,
    classes: [{ id: 'cleric', level: 5 }],
    abilities: { str: 12, dex: 10, con: 14, int: 10, wis: 16, cha: 10 },
    hpMax: 38,
    hpCurrent: 38,
    spellcasting: { byClass: { cleric: { cantrips: ['sacred-flame'], prepared: ['bless', 'cure-wounds'] } } },
  } as Character;
  const geared = grantStartingEquipment(base, {
    items: [{ id: 'mc', kind: 'weapon', catalogId: 'mace', quantity: 1 }],
    goldGp: 0,
    spentCopper: 0,
    purchasedItemIds: [],
  });
  return { ...geared, ...extra };
}

describe('CombatPage pinned quick row', () => {
  beforeEach(() => localStorage.clear());

  it('shows the pinned weapon with the same Attack and Damage controls as its Attacks row', () => {
    render(<CombatPage character={cleric({ pinnedWeapons: ['mc'] })} onChange={vi.fn()} />);
    const row = screen.getByTestId('pinned-quick-row');
    expect(within(row).getByRole('button', { name: 'Roll attack with Mace' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Roll damage for Mace' })).toBeInTheDocument();
    // The main Attacks row keeps its own controls.
    const attacks = screen.getByTestId('combat-item-attacks');
    expect(within(attacks).getByRole('button', { name: 'Roll attack with Mace' })).toBeInTheDocument();
  });

  it('shows a pinned spell with a Cast button that spends a slot through the same handler', () => {
    const onChange = vi.fn();
    render(<CombatPage character={cleric({ pinnedSpells: ['bless'] })} onChange={onChange} />);
    const row = screen.getByTestId('pinned-quick-row');
    const cast = within(row).getByRole('button', { name: 'Cast Bless' });
    fireEvent.click(cast);
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.spellcasting?.slotsExpended?.[1] ?? 0).toBeGreaterThan(0);
  });

  it('leaves out a pinned weapon that is no longer equipped', () => {
    render(<CombatPage character={cleric({ pinnedWeapons: ['gone'] })} onChange={vi.fn()} />);
    expect(screen.queryByTestId('pinned-quick-row')).toBeNull();
    expect(screen.getByTestId('pinned-row-hint')).toBeInTheDocument();
  });

  it('with nothing pinned shows the hint once, until it is dismissed', () => {
    const { unmount } = render(<CombatPage character={cleric()} onChange={vi.fn()} />);
    expect(screen.getByTestId('pinned-row-hint')).toHaveTextContent('Pin a weapon or spell to get one-tap buttons here');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('pinned-row-hint')).toBeNull();
    unmount();
    render(<CombatPage character={cleric()} onChange={vi.fn()} />);
    expect(screen.queryByTestId('pinned-row-hint')).toBeNull();
  });

  it('shows no hint for a character with nothing to pin', () => {
    render(<CombatPage character={createCharacter('Plain')} onChange={vi.fn()} />);
    expect(screen.queryByTestId('pinned-row-hint')).toBeNull();
    expect(screen.queryByTestId('pinned-quick-row')).toBeNull();
  });
});
