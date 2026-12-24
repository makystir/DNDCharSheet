import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { breathWeaponProfile } from '../../../logic/breath-weapon';
afterEach(cleanup);
function dragonborn(over: Partial<Character> = {}, ancestry: string | null = 'red'): Character {
  return {
    ...createCharacter('Drake'),
    level: 1,
    classes: [{ id: 'fighter', level: 1 }],
    abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
    species: { id: 'dragonborn', ...(ancestry ? { draconicAncestry: ancestry } : {}) },
    ...over,
  } as Character;
}
describe('Attacks card: Dragonborn Breath Weapon', () => {
  it('lists the Breath Weapon with DC, damage type, shapes and uses', () => {
    render(<WeaponCards character={dragonborn()} onChange={vi.fn()} />);
    const row = screen.getByTestId('breath-weapon-row');
    // DC 8 + Con +2 + Proficiency +2 = 12; 1d10 fire; 2 uses.
    expect(row).toHaveTextContent('Breath Weapon');
    expect(within(row).getByLabelText(/Breath weapon save DC/)).toHaveTextContent('12');
    expect(row).toHaveTextContent('1d10 Fire');
    expect(row).toHaveTextContent('15-foot Cone or 30-foot Line');
    expect(row).toHaveTextContent('2 / 2 uses');
  });
  it('spends a use from the shared resource tracker', () => {
    const onChange = vi.fn();
    render(<WeaponCards character={dragonborn()} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use breath weapon' }));
    expect((onChange.mock.calls[0][0] as Character).resourcesSpent?.['species-trait.breath-weapon']).toBe(1);
  });
  it('shows a To do hint when no Draconic Ancestry is chosen', () => {
    render(<WeaponCards character={dragonborn({}, null)} onChange={vi.fn()} />);
    expect(screen.getByTestId('breath-weapon-todo')).toHaveTextContent(/To do.*Draconic Ancestry/);
  });
  it('is absent for other species', () => {
    render(<WeaponCards character={dragonborn({ species: { id: 'human' } } as Partial<Character>)} onChange={vi.fn()} />);
    expect(screen.queryByTestId('breath-weapon-row')).toBeNull();
    expect(screen.queryByTestId('breath-weapon-todo')).toBeNull();
  });
});
describe('breathWeaponProfile', () => {
  const ancestries: Array<[string, string]> = [
    ['black', 'Acid'], ['blue', 'Lightning'], ['brass', 'Fire'], ['bronze', 'Lightning'], ['copper', 'Acid'],
    ['gold', 'Fire'], ['green', 'Poison'], ['red', 'Fire'], ['silver', 'Cold'], ['white', 'Cold'],
  ];
  it.each(ancestries)('%s ancestry deals %s damage (PHB 2024 Draconic Ancestors table)', (id, type) => {
    const p = breathWeaponProfile(dragonborn({}, id));
    expect(p?.status === 'ready' && p.damageType).toBe(type);
  });
  it.each([[1, '1d10'], [4, '1d10'], [5, '2d10'], [10, '2d10'], [11, '3d10'], [16, '3d10'], [17, '4d10'], [20, '4d10']])(
    'level %i rolls %s',
    (level, dice) => {
      const p = breathWeaponProfile(dragonborn({ level, classes: [{ id: 'fighter', level }] } as Partial<Character>));
      expect(p?.status === 'ready' && p.dice).toBe(dice);
    },
  );
  it.each([
    [10, 1, 8 + 0 + 2],
    [14, 1, 8 + 2 + 2],
    [20, 5, 8 + 5 + 3],
    [8, 9, 8 - 1 + 4],
  ])('Con %i at level %i gives DC %i', (con, level, dc) => {
    const p = breathWeaponProfile(
      dragonborn({ level, classes: [{ id: 'fighter', level }], abilities: { str: 10, dex: 10, con, int: 10, wis: 10, cha: 10 } } as Partial<Character>),
    );
    expect(p?.status === 'ready' && p.saveDc.total).toBe(dc);
    expect(p?.status === 'ready' && p.saveDc.components.reduce((s, c) => s + c.value, 0)).toBe(dc);
  });
  it('uses equal Proficiency Bonus (2 at level 1, 3 at level 5)', () => {
    const at = (level: number) => {
      const p = breathWeaponProfile(dragonborn({ level, classes: [{ id: 'fighter', level }] } as Partial<Character>));
      return p?.status === 'ready' ? p.resource?.max : undefined;
    };
    expect(at(1)).toBe(2);
    expect(at(5)).toBe(3);
  });
});

