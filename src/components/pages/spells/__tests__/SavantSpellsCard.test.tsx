import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { SavantSpellsCard } from '../SavantSpellsCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { SPELL_CATALOG } from '../../../../data/spells';
import { characterCompleteness } from '../../../../logic/completeness';

// PHB 2024 Evocation Savant: two Evocation Wizard spells (level 2 or lower) added to the spellbook for free.
afterEach(cleanup);
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <SavantSpellsCard character={character} onChange={update} />;
}
const evo = SPELL_CATALOG.filter((s) => s.school === 'evocation' && s.level === 1 && (s.classes as readonly string[]).includes('wizard'));
const evoker = (over: Partial<Character> = {}): Character => ({
  ...createCharacter('Mira'),
  level: 3,
  classes: [{ id: 'wizard', level: 3, subclassId: 'evoker' } as never],
  ...over,
});
const pick = (i: number) => document.getElementById(`savant-pick-${i}`) as HTMLSelectElement;

describe('SavantSpellsCard', () => {
  it('renders nothing without a Savant subclass', () => {
    const { container } = render(<Harness initial={evoker({ classes: [{ id: 'wizard', level: 3 }] as never })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the picks, disables a duplicate with its source, and saving clears the owed item', () => {
    const start = evoker({ spellcasting: { byClass: { wizard: { spellbook: [evo[0].id] } } } as never });
    expect(characterCompleteness(start).some((i) => i.id === 'savant-spells')).toBe(true);
    render(<Harness initial={start} />);
    expect(document.getElementById('fix-savant-spells')).not.toBeNull();
    const dup = Array.from(pick(0).options).find((o) => o.value === evo[0].id)!;
    expect(dup.disabled).toBe(true);
    expect(dup.textContent).toMatch(/already granted by your Wizard spells/);
    expect(pick(1)).toBeDisabled();
    fireEvent.change(pick(0), { target: { value: evo[1].id } });
    expect(latest.spellcasting?.savantSpells).toEqual([evo[1].id]);
    fireEvent.change(pick(1), { target: { value: evo[2].id } });
    expect(latest.spellcasting?.savantSpells).toEqual([evo[1].id, evo[2].id]);
    expect(characterCompleteness(latest).some((i) => i.id === 'savant-spells')).toBe(false);
    expect(pick(0)).toBeDisabled();
  });
});