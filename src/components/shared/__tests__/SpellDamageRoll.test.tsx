import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CastSpellControl } from '../CastSpellControl';
import { RollLogContext } from '../rollLogContext';
import { createCharacter } from '../../../storage/character-store';
import { setDiceEntryModeStorage } from '../../../hooks/useDiceEntryMode';
import type { Character, RollEventPayload } from '../../../types/character';
function wizard(prepared: string[], cantrips: string[] = []): Character {
  return {
    ...createCharacter('Wizard'),
    level: 9,
    classes: [{ id: 'wizard', level: 9 }],
    spellcasting: { byClass: { wizard: { cantrips, prepared, spellbook: prepared } } },
  } as Character;
}
function Harness({ spellId, start }: { spellId: string; start: Character }) {
  const [character, setCharacter] = useState<Character>(start);
  return <CastSpellControl character={character} spellId={spellId} onChange={setCharacter} />;
}
function renderWith(spellId: string, start: Character, logRoll: (p: RollEventPayload) => void) {
  return render(
    <RollLogContext.Provider value={{ logRoll }}>
      <Harness spellId={spellId} start={start} />
    </RollLogContext.Provider>,
  );
}
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});
describe('Roll damage after a cast (O32)', () => {
  it('shows no roll button before the spell is cast', () => {
    renderWith('fireball', wizard(['fireball']), vi.fn());
    expect(screen.queryByRole('button', { name: /Roll damage/ })).toBeNull();
  });
  it('rolls 10d6 for Fireball cast with a level 5 slot and logs it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const logRoll = vi.fn();
    renderWith('fireball', wizard(['fireball']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fireball' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fireball with a level 5 slot' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Fireball' }));
    expect(screen.getByRole('status').textContent).toContain('60 Fire');
    expect(logRoll).toHaveBeenCalledTimes(1);
    const payload = logRoll.mock.calls[0]![0] as RollEventPayload;
    expect(payload).toMatchObject({ name: 'Fireball damage', total: 60, kind: 'damage' });
    expect(payload.detail).toContain('10d6 Fire');
  });
  it('rolls a cantrip by character level (Fire Bolt at level 9 is 2d10)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const logRoll = vi.fn();
    renderWith('fire-bolt', wizard([], ['fire-bolt']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fire Bolt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Fire Bolt' }));
    expect(logRoll.mock.calls[0]![0]).toMatchObject({ total: 2 });
  });
  it('with physical dice, asks for the dice total instead of rolling, then logs it', () => {
    setDiceEntryModeStorage('manual');
    const logRoll = vi.fn();
    renderWith('fireball', wizard(['fireball']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fireball' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cast Fireball with a level 3 slot' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Fireball' }));
    expect(logRoll).not.toHaveBeenCalled();
    expect(screen.getByText(/Roll 8d6 Fire and enter/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Fire dice total'), { target: { value: '28' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(logRoll.mock.calls[0]![0]).toMatchObject({ name: 'Fireball damage', total: 28 });
  });
  it('shows no roll button for a spell whose damage is not in the data', () => {
    renderWith('spirit-guardians', wizard(['spirit-guardians']), vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'Cast Spirit Guardians' }));
    fireEvent.click(screen.getByRole('button', { name: /Cast Spirit Guardians with a level 3 slot/ }));
    expect(screen.queryByRole('button', { name: /Roll damage/ })).toBeNull();
  });
});

describe('Eldritch Blast beams and modifiers', () => {
  function blaster(level: number, invocations: string[]): Character {
    return {
      ...createCharacter('Blaster'),
      level,
      classes: [{ id: 'warlock', level }],
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 18 },
      spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast'], prepared: [] } } },
      classChoices: { 'warlock.invocations': invocations },
    } as Character;
  }

  it('rolls one beam on its own with Agonizing Blast added, and logs it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const logRoll = vi.fn();
    renderWith('eldritch-blast', blaster(5, ['agonizing-blast#eldritch-blast']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Eldritch Blast' }));
    expect(screen.getByRole('button', { name: 'Roll damage for beam 2 of Eldritch Blast' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for beam 1 of Eldritch Blast' }));
    expect(logRoll).toHaveBeenCalledTimes(1);
    expect(logRoll.mock.calls[0]![0]).toMatchObject({ name: 'Eldritch Blast beam 1 damage', total: 14, kind: 'damage' });
    expect(screen.getByRole('status').textContent).toContain('14 Force');
  });

  it('rolls all beams together and shows the Agonizing Blast row as 0 without the invocation', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const logRoll = vi.fn();
    renderWith('eldritch-blast', blaster(11, []), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Eldritch Blast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Eldritch Blast' }));
    expect(logRoll.mock.calls[0]![0]).toMatchObject({ name: 'Eldritch Blast damage', total: 30 });
    expect(screen.getAllByRole('button', { name: /Roll damage for beam \d of Eldritch Blast/ })).toHaveLength(3);
  });

  it('with physical dice, asks for each beam separately', () => {
    setDiceEntryModeStorage('manual');
    const logRoll = vi.fn();
    renderWith('eldritch-blast', blaster(5, ['agonizing-blast#eldritch-blast']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Eldritch Blast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for beam 2 of Eldritch Blast' }));
    fireEvent.change(screen.getByLabelText('Beam 2 dice total'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(logRoll.mock.calls[0]![0]).toMatchObject({ name: 'Eldritch Blast beam 2 damage', total: 10 });
  });
});

describe('damage type and die choices', () => {
  it('Chromatic Orb rolls the chosen type', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const logRoll = vi.fn();
    renderWith('chromatic-orb', wizard(['chromatic-orb']), logRoll);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Chromatic Orb' }));
    fireEvent.click(screen.getByRole('button', { name: /Cast Chromatic Orb with a level 1 slot/ }));
    fireEvent.change(screen.getByLabelText('Damage type'), { target: { value: 'Thunder' } });
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Chromatic Orb' }));
    expect(screen.getByRole('status').textContent).toContain('3 Thunder');
  });

  it('Toll the Dead offers the d12 for a target missing Hit Points', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    renderWith('toll-the-dead', wizard([], ['toll-the-dead']), vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'Cast Toll the Dead' }));
    fireEvent.change(screen.getByLabelText('Damage die'), { target: { value: 'hurt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Toll the Dead' }));
    expect(screen.getByRole('status').textContent).toContain('24 Necrotic');
  });
});