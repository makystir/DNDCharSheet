import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AttackRollControls } from '../AttackRollControls';
import { RollLogContext } from '../../shared/rollLogContext';
import { createCharacter } from '../../../storage/character-store';
import { setDiceEntryModeStorage } from '../../../hooks/useDiceEntryMode';
import type { Character, RollEventPayload } from '../../../types/character';
import type { WeaponDamage } from '../../../logic/attacks';

const damage: WeaponDamage = {
  dice: '1d4',
  flat: 3,
  breakdown: { total: 3, components: [{ label: 'Dex mod', value: 3 }] },
  damageType: 'piercing',
};

function renderControls(character: Character, logRoll: (p: RollEventPayload) => void = vi.fn()) {
  return render(
    <RollLogContext.Provider value={{ logRoll }}>
      <AttackRollControls character={character} name="Dagger" attackModifiers={[]} damage={damage} />
    </RollLogContext.Provider>,
  );
}

function rogue(level: number): Character {
  return { ...createCharacter('Rogue'), level, classes: [{ id: 'rogue', level }] };
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('weapon damage riders (O34)', () => {
  it('shows no rider list for a character without riders', () => {
    renderControls({ ...createCharacter('Fighter'), level: 2, classes: [{ id: 'fighter', level: 2 }] });
    expect(screen.queryByRole('list', { name: /Extra damage/ })).toBeNull();
  });

  it('a level 5 Rogue ticks 3d6 Sneak Attack and gets one logged total with a breakdown', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const logRoll = vi.fn();
    renderControls(rogue(5), logRoll);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add +3d6 Sneak Attack to Dagger damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Damage: 25');
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Sneak Attack');
    const payload = logRoll.mock.calls[0]![0] as RollEventPayload;
    expect(payload).toMatchObject({ name: 'Dagger damage', total: 25, kind: 'damage' });
  });

  it('without a tick the damage is the plain weapon roll', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    renderControls(rogue(5));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Damage: 7 piercing');
  });

  it('with physical dice it lists what to roll including the ticked rider', () => {
    setDiceEntryModeStorage('manual');
    renderControls(rogue(5));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add +3d6 Sneak Attack to Dagger damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('1d4+3 piercing + 3d6 Sneak Attack');
  });

  it('the Rage rider is disabled with its reason until Rage is active', () => {
    const barbarian: Character = { ...createCharacter('Barb'), level: 3, classes: [{ id: 'barbarian', level: 3 }] };
    renderControls(barbarian);
    const box = screen.getByRole('checkbox', { name: 'Add +2 Rage Damage to Dagger damage' }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(screen.getByText(/Start Rage first/)).toBeDefined();
  });
});
