import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ClassChoicesSection } from '../ClassChoicesPending';
import { choiceStatus } from '../../../../logic/class-choices';
import { characterCompleteness } from '../../../../logic/completeness';
import { characterFeats } from '../../../../logic/feats';
import { createCharacter } from '../../../../storage/character-store';
import type { Character, FeatSelection } from '../../../../types/character';
afterEach(cleanup);
// PHB 2024 "Lessons of the First Ones" (L6998-7002): an Origin feat per copy, a different one each time.
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <ClassChoicesSection character={character} onChange={update} statuses={choiceStatus(character)} />;
}
const warlock = (entries: string[], feats: FeatSelection[] = []): Character =>
  ({
    ...createCharacter('Pip'),
    level: 5,
    classes: [{ id: 'warlock', level: 5 }],
    classChoices: { 'warlock.invocations': entries },
    advancement: { feats },
    species: { id: 'dwarf' },
  }) as Character;
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('lessons-feat:'));
describe('Lessons of the First Ones picker', () => {
  it('lists Origin feats, disables one already held with its source, and clears the owed item', () => {
    const start = warlock(['lessons-of-the-first-ones'], [{ featId: 'alert', level: 0, abilityIncreases: {} }]);
    render(<Harness initial={start} />);
    expect(owed(start)).toHaveLength(1);
    const select = screen.getByLabelText('Lessons of the First Ones: Origin feat for this copy') as HTMLSelectElement;
    const alert = Array.from(select.options).find((o) => o.value === 'alert')!;
    expect(alert.disabled).toBe(true);
    expect(alert.textContent).toMatch(/your Alert feat/);
    fireEvent.change(select, { target: { value: 'tough' } });
    fireEvent.click(screen.getByRole('button', { name: /Set Origin feat for/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Take / }));
    expect(latest.classChoices?.['warlock.invocations']).toEqual(['lessons-of-the-first-ones#tough']);
    expect(owed(latest)).toHaveLength(0);
    expect(characterFeats(latest).map((f) => f.featId)).toContain('tough');
  });
});