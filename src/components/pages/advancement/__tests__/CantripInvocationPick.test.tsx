import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ClassChoicesSection } from '../ClassChoicesPending';
import { choiceStatus } from '../../../../logic/class-choices';
import { characterCompleteness } from '../../../../logic/completeness';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
afterEach(cleanup);
// PHB 2024 "Agonizing Blast" (L6908-6914): one known Warlock cantrip per copy, a different one each time.
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <ClassChoicesSection character={character} onChange={update} statuses={choiceStatus(character)} />;
}
const warlock = (entries: string[]): Character =>
  ({
    ...createCharacter('Pip'),
    level: 5,
    classes: [{ id: 'warlock', level: 5 }],
    classChoices: { 'warlock.invocations': entries },
    spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast', 'chill-touch'] } } },
  }) as Character;
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('invocation-cantrip:'));
describe('Cantrip invocation picker', () => {
  it('lists known Warlock cantrips, disables one another copy names with its source, and clears the owed item', () => {
    const start = warlock(['agonizing-blast#eldritch-blast', 'agonizing-blast']);
    render(<Harness initial={start} />);
    expect(owed(start)).toHaveLength(1);
    const select = screen.getByLabelText('Agonizing Blast: cantrip for this copy') as HTMLSelectElement;
    const blast = Array.from(select.options).find((o) => o.value === 'eldritch-blast')!;
    expect(blast.disabled).toBe(true);
    expect(blast.textContent).toMatch(/your other Agonizing Blast/);
    fireEvent.change(select, { target: { value: 'chill-touch' } });
    fireEvent.click(screen.getByRole('button', { name: /Set cantrip for/ }));
    expect(latest.classChoices?.['warlock.invocations']).toEqual(['agonizing-blast#eldritch-blast', 'agonizing-blast#chill-touch']);
    expect(owed(latest)).toHaveLength(0);
  });
});