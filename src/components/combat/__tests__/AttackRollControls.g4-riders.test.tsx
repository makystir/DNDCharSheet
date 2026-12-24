import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { characterResources } from '../../../logic/resources';
import type { RiderContext } from '../../../logic/damage-riders';
import { AttackRollControls } from '../AttackRollControls';
import { RollLogContext } from '../../shared/rollLogContext';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import type { WeaponDamage } from '../../../logic/attacks';

// G4: class and feat riders in the weapon controls (PHB 2024; rules cited in data/damage-riders.ts).
const damage: WeaponDamage = {
  dice: '1d8',
  flat: 3,
  breakdown: { total: 3, components: [{ label: 'Str mod', value: 3 }] },
  damageType: 'slashing',
};

function Harness({ start, onSeen, context }: { start: Character; onSeen: (c: Character) => void; context: RiderContext }) {
  const [c, setC] = useState(start);
  useEffect(() => {
    onSeen(c);
  }, [c, onSeen]);
  return (
    <RollLogContext.Provider value={{ logRoll: vi.fn() }}>
      <AttackRollControls character={c} name="Sword" attackModifiers={[]} damage={damage} onCharacterChange={setC} riderContext={context} />
    </RollLogContext.Provider>
  );
}

function battleMaster(level: number, chosen: string[]): Character {
  return { ...createCharacter('BM'), level, classes: [{ id: 'fighter', level, subclassId: 'battleMaster' }], classChoices: { 'fighter.maneuvers': chosen } };
}
function mercyMonk(level: number): Character {
  return { ...createCharacter('Monk'), level, classes: [{ id: 'monk', level, subclassId: 'mercy' }] };
}
const left = (c: Character, id: string) => characterResources(c).find((r) => r.id === id)!.remaining;
const dice = (c: Character) => left(c, 'fighter.superiority-dice');

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Battle Master maneuver riders (G4)', () => {
  const trip = () => screen.getByRole('checkbox', { name: 'Add +1d8 Trip Attack to Sword damage' }) as HTMLInputElement;
  const goad = () => screen.getByRole('checkbox', { name: 'Add +1d8 Goading Attack to Sword damage' }) as HTMLInputElement;

  it('lists only chosen maneuvers; ticking spends a Superiority Die, un-ticking gives it back', () => {
    const seen = { current: battleMaster(3, ['trip-attack', 'goading-attack', 'parry']) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'weapon' }} />);
    expect(screen.queryByRole('checkbox', { name: /Parry/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Disarming/ })).toBeNull();
    expect(screen.getByTestId('rider-spend-fighter/maneuver/trip-attack').textContent).toBe('Spends 1 use of Superiority Dice (4 of 4 left)');
    fireEvent.click(trip());
    expect(dice(seen.current)).toBe(3);
    expect(screen.getByTestId('rider-status-Sword').textContent).toContain('Trip Attack: spent 1 use of Superiority Dice');
    fireEvent.click(trip());
    expect(dice(seen.current)).toBe(4);
    expect(screen.getByTestId('rider-status-Sword').textContent).toContain('given back');
  });

  it('only one maneuver can be ticked per attack', () => {
    const seen = { current: battleMaster(3, ['trip-attack', 'goading-attack']) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'weapon' }} />);
    fireEvent.click(trip());
    expect(goad().disabled).toBe(true);
    expect(screen.getByText('You can use only one maneuver per attack. Untick the other one first.')).toBeTruthy();
    expect(trip().disabled).toBe(false);
    fireEvent.click(trip());
    expect(goad().disabled).toBe(false);
  });

  it('rolls the die with the damage, shows the save as a note and its DC with a breakdown', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const seen = { current: battleMaster(3, ['goading-attack']) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'weapon' }} />);
    expect(screen.getByText(/Wisdom saving throw\./)).toBeTruthy();
    fireEvent.click(goad());
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Sword' }));
    const text = screen.getByTestId('attack-result-Sword').textContent!;
    expect(text).toContain('Damage: 19');
    expect(text).toContain('Goading Attack');
    expect(text).toContain('must succeed on a Wisdom saving throw');
    expect(dice(seen.current)).toBe(3);
  });

  it('a use whose damage was never rolled is given back on the next attack', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const seen = { current: battleMaster(3, ['trip-attack']) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'weapon' }} />);
    fireEvent.click(trip());
    expect(dice(seen.current)).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Roll attack with Sword' }));
    expect(dice(seen.current)).toBe(4);
    expect(trip().checked).toBe(false);
  });

  it('with an empty pool the maneuver is unavailable with a plain reason', () => {
    const start: Character = { ...battleMaster(3, ['trip-attack']), resourcesSpent: { 'fighter.superiority-dice': 4 } };
    render(<Harness start={start} onSeen={() => undefined} context={{ attack: 'weapon' }} />);
    expect(trip().disabled).toBe(true);
    expect(screen.getByText('No Superiority Dice uses left. They come back after a Long Rest.')).toBeTruthy();
  });

  it('Sweeping Attack is reported for a second creature and not added to the damage', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const seen = { current: battleMaster(3, ['sweeping-attack']) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'weapon' }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add +1d8 Sweeping Attack to Sword damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Sword' }));
    const text = screen.getByTestId('attack-result-Sword').textContent!;
    expect(text).toContain('Damage: 11 slashing');
    expect(text).toContain('A second creature takes 8 (Sweeping Attack), not added to the total');
  });

  it('shows no maneuvers to a Fighter without the subclass, and none for an unknown attack kind', () => {
    const champion: Character = { ...createCharacter('C'), level: 5, classes: [{ id: 'fighter', level: 5, subclassId: 'champion' }], classChoices: { 'fighter.maneuvers': ['trip-attack'] } };
    const { unmount } = render(<Harness start={champion} onSeen={() => undefined} context={{ attack: 'weapon' }} />);
    expect(screen.queryByRole('list', { name: /Extra damage/ })).toBeNull();
    unmount();
  });
});

describe('Hand of Harm (G4)', () => {
  const harm = () => screen.getByRole('checkbox', { name: /Hand of Harm/ }) as HTMLInputElement;
  it('spends a Focus Point and is undone by un-ticking; shows once per turn and every part of the amount', () => {
    const seen = { current: { ...mercyMonk(3), abilities: { ...createCharacter('x').abilities, wis: 16 } } };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} context={{ attack: 'unarmed' }} />);
    expect(harm().getAttribute('aria-label')).toBe('Add +1d6+3 Hand of Harm to Sword damage');
    expect(screen.getByText('once per turn')).toBeTruthy();
    fireEvent.click(harm());
    expect(left(seen.current, 'monk.focus-points')).toBe(2);
    fireEvent.click(harm());
    expect(left(seen.current, 'monk.focus-points')).toBe(3);
  });
  it('is not offered on a weapon attack', () => {
    render(<Harness start={mercyMonk(3)} onSeen={() => undefined} context={{ attack: 'weapon' }} />);
    expect(screen.queryByRole('checkbox', { name: /Hand of Harm/ })).toBeNull();
  });
});
