import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CastSpellControl } from '../CastSpellControl';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { trackedEffects } from '../../../logic/combat-effects';
import { applyFeatSpellPicks } from '../../../logic/feat-spell-picks';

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
    expect(latest.spellcasting?.slotsExpended?.[1]).toBe(1);
    const [message, action] = notify.mock.calls[0]!;
    expect(message).toContain('Cast Bless');
    expect(action.label).toBe('Track 10 rounds');
    act(() => action.onAction());
    expect(trackedEffects(latest)).toMatchObject([{ name: 'Bless', rounds: 10, spellId: 'bless', concentration: true }]);
    expect(latest.concentration?.spellId).toBe('bless');
  });

  it('shows Cast as ritual only for a Ritual spell, spends no slot and offers no slot picker', () => {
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
describe('Quick Ritual button (Ritual Caster feat, PHB 2024 p.206)', () => {
  it('appears for a prepared Ritual spell, spends no slot, and is gone once the use is spent', () => {
    const RC = { featId: 'ritual-caster', level: 4, abilityIncreases: { wis: 1 } };
    const base = { ...cleric(), advancement: { feats: [RC] } } as unknown as Character;
    const start = applyFeatSpellPicks(base, RC, { cantrips: [], level1: ['alarm', 'detect-magic'] as never });
    const notify = vi.fn();
    function H() {
      const [c, setC] = useState<Character>(start);
      return <CastSpellControl character={c} spellId="detect-magic" onChange={(n) => { latest = n; setC(n); }} onNotify={notify} />;
    }
    render(<H />);
    fireEvent.click(screen.getByRole('button', { name: 'Cast Detect Magic with Quick Ritual' }));
    expect(latest.spellcasting?.slotsExpended).toBeUndefined();
    expect(notify.mock.calls[0]![0]).toContain('Quick Ritual');
    expect(screen.queryByRole('button', { name: /with Quick Ritual/ })).toBeNull();
  });
});