import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { characterResources } from '../../../logic/resources';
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

  it('Rage Damage is no longer a tick: the weapon damage already includes it (FEAT-004)', () => {
    const barbarian: Character = { ...createCharacter('Barb'), level: 3, classes: [{ id: 'barbarian', level: 3 }] };
    renderControls(barbarian);
    expect(screen.queryByRole('checkbox', { name: /Rage Damage/ })).toBeNull();
  });
});

function goliath(ancestry: string, level = 5): Character {
  return {
    ...createCharacter('Goliath'),
    level,
    classes: [{ id: 'fighter', level }],
    species: { id: 'goliath', giantAncestry: ancestry } as Character['species'],
  };
}
const giantLeft = (c: Character) => characterResources(c).find((r) => r.id === 'species-trait.giant-ancestry')!.remaining;
/** Holds the character like the sheet does, so a spend or a refund shows up in the next render. */
function Harness({ start, onSeen }: { start: Character; onSeen: (c: Character) => void }) {
  const [c, setC] = useState(start);
  useEffect(() => {
    onSeen(c);
  }, [c, onSeen]);
  return (
    <RollLogContext.Provider value={{ logRoll: vi.fn() }}>
      <AttackRollControls character={c} name="Dagger" attackModifiers={[]} damage={damage} onCharacterChange={setC} />
    </RollLogContext.Provider>
  );
}

describe('riders that spend a use (G3, decision A4)', () => {
  const box = () => screen.getByRole('checkbox', { name: "Add +1d10 Fire's Burn to Dagger damage" }) as HTMLInputElement;
  it('ticking spends one Giant Ancestry use and shows it; un-ticking gives it back', () => {
    const seen = { current: goliath('fire') };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} />);
    expect(screen.getByTestId("rider-spend-species/goliath/fire-s-burn").textContent).toBe('Spends 1 use of Giant Ancestry (3 of 3 left)');
    fireEvent.click(box());
    expect(giantLeft(seen.current)).toBe(2);
    expect(screen.getByTestId('rider-status-Dagger').textContent).toContain("Fire's Burn: spent 1 use of Giant Ancestry");
    expect(screen.getByTestId("rider-spend-species/goliath/fire-s-burn").textContent).toContain('Spent 1 use of Giant Ancestry (2 of 3 left)');
    fireEvent.click(box());
    expect(giantLeft(seen.current)).toBe(3);
    expect(screen.getByTestId('rider-status-Dagger').textContent).toContain('given back');
  });
  it('the rolled damage includes the rider and the use stays spent', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const seen = { current: goliath('fire') };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} />);
    fireEvent.click(box());
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain("Fire's Burn");
    expect(giantLeft(seen.current)).toBe(2);
  });
  it('when the pool is empty the rider is unavailable with a plain reason', () => {
    const start: Character = { ...goliath('fire', 1), resourcesSpent: { 'species-trait.giant-ancestry': 2 } };
    render(<Harness start={start} onSeen={() => undefined} />);
    expect(box().disabled).toBe(true);
    expect(screen.getByText('No Giant Ancestry uses left. They come back after a Long Rest.')).toBeTruthy();
  });
  it('spending the last use leaves the box tickable so it can be undone', () => {
    const start: Character = { ...goliath('fire', 1), resourcesSpent: { 'species-trait.giant-ancestry': 1 } };
    const seen = { current: start };
    render(<Harness start={start} onSeen={(c) => { seen.current = c; }} />);
    fireEvent.click(box());
    expect(giantLeft(seen.current)).toBe(0);
    expect(box().disabled).toBe(false);
    fireEvent.click(box());
    expect(giantLeft(seen.current)).toBe(1);
  });  it('a use whose damage was never rolled is given back when the next attack is rolled', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const seen = { current: goliath('fire') };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} />);
    fireEvent.click(box());
    expect(giantLeft(seen.current)).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Roll attack with Dagger' }));
    expect(giantLeft(seen.current)).toBe(3);
    expect(box().checked).toBe(false);
  });
  it("Frost's Chill shows its Speed note with the damage and Hill's Tumble adds no dice", () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const frost = { current: goliath('frost') };
    const view = render(<Harness start={frost.current} onSeen={(c) => { frost.current = c; }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: "Add +1d6 Frost's Chill to Dagger damage" }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Speed is reduced by 10 feet');
    view.unmount();
    const hill = { current: goliath('hill') };
    render(<Harness start={hill.current} onSeen={(c) => { hill.current = c; }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: "Use Hill's Tumble" }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Damage: 7 piercing');
    expect(screen.getByTestId('attack-result-Dagger').textContent).toContain('Prone');
    expect(giantLeft(hill.current)).toBe(2);
  });
  it('a free rider spends nothing, and spending riders are not offered without a way to save', () => {
    const seen = { current: rogue(5) };
    render(<Harness start={seen.current} onSeen={(c) => { seen.current = c; }} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add +3d6 Sneak Attack to Dagger damage' }));
    expect(seen.current.resourcesSpent).toBeUndefined();
    expect(screen.getByTestId('rider-status-Dagger').textContent).toBe('');
    renderControls(goliath('fire'));
    expect(screen.queryByRole('checkbox', { name: /Fire's Burn/ })).toBeNull();
  });
});