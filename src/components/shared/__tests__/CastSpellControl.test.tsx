import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CastSpellControl } from '../CastSpellControl';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { trackedEffects } from '../../../logic/combat-effects';

function cleric(): Character {
  return {
    ...createCharacter('Cleric'),
    level: 3,
    classes: [{ id: 'cleric', level: 3 }],
    spellcasting: { byClass: { cleric: { cantrips: [], prepared: ['bless', 'detect-magic'] } } },
  };
}

let latest: Character;

function Harness({ spellId, onNotify }: { spellId: string; onNotify: (m: string, a?: { label: string; onAction: () => void }) => void }) {
  const [character, setCharacter] = useState<Character>(cleric());
  return (
    <CastSpellControl
      character={character}
      spellId={spellId}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
      onNotify={onNotify}
    />
  );
}

describe('CastSpellControl timed effects and rituals', () => {
  it('offers "Track 10 rounds" for Bless; taking it adds the linked effect', () => {
    const notify = vi.fn();
    render(<Harness spellId="bless" onNotify={notify} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Bless' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cast Bless with a level 1 slot' }));
    const [message, action] = notify.mock.calls[0]!;
    expect(message).toContain('Cast Bless');
    expect(action.label).toBe('Track 10 rounds');
    act(() => action.onAction());
    expect(trackedEffects(latest)).toMatchObject([{ name: 'Bless', rounds: 10, spellId: 'bless', concentration: true }]);
    expect(latest.concentration?.spellId).toBe('bless');
  });

  it('shows Cast as Ritual only for a Ritual spell, spends no slot and offers no slot picker', () => {
    const notify = vi.fn();
    const { unmount } = render(<Harness spellId="bless" onNotify={notify} />);
    expect(screen.queryByRole('button', { name: /as a Ritual/ })).toBeNull();
    unmount();

    render(<Harness spellId="detect-magic" onNotify={notify} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Detect Magic as a Ritual' }));
    expect(screen.queryByRole('group', { name: /Slot for/ })).toBeNull();
    expect(latest.spellcasting?.slotsExpended).toBeUndefined();
    expect(notify.mock.calls[0]![0]).toContain('+10 minutes');
  });
});
