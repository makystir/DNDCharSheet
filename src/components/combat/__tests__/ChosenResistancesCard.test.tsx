import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ChosenResistancesCard } from '../ChosenResistancesCard';
import { FeatAllocationDialog } from '../../shared/FeatAllocationDialog';
import { createCharacter } from '../../../storage/character-store';
import type { Character, FeatSelection } from '../../../types/character';
import { getFeat } from '../../../data/feats';
import { applyFeat, effectiveAbilityScores } from '../../../logic/feats';
import { characterCompleteness } from '../../../logic/completeness';
import { boonTypesOf, boonSelection, fiendishResilienceType } from '../../../logic/resistance-picks';
// PHB 2024 "Boon of Energy Resistance" (L9156-9158) and "Fiendish Resilience" (L7299-7301).
afterEach(cleanup);
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <ChosenResistancesCard character={character} onChange={update} />;
}
const BOON: FeatSelection = { featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } };
const base = (): Character => ({
  ...createCharacter('Pip'),
  level: 19,
  classes: [{ id: 'warlock', level: 19, subclassId: 'fiend' }],
  species: { id: 'dwarf' } as never,
});
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('boon-resistance:') || i.id === 'fiendish-resilience');
const option = (select: HTMLSelectElement, value: string) => Array.from(select.options).find((o) => o.value === value)!;
describe('ChosenResistancesCard', () => {
  it('renders nothing without the Boon or the feature', () => {
    const { container } = render(<Harness initial={{ ...base(), classes: [{ id: 'wizard', level: 19 }] }} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('chooses Boon types and a Fiendish type, disabling duplicates with their source, and clears the owed items', () => {
    render(<Harness initial={applyFeat(base(), BOON, 1)} />);
    expect(document.getElementById('fix-chosen-resistances')).not.toBeNull();
    expect(owed(applyFeat(base(), BOON, 1))).toHaveLength(2);
    const first = screen.getByLabelText('Boon resistance 1') as HTMLSelectElement;
    expect(option(first, 'Poison').disabled).toBe(true);
    expect(option(first, 'Poison').textContent).toMatch(/Dwarf/);
    fireEvent.change(first, { target: { value: 'Fire' } });
    const second = screen.getByLabelText('Boon resistance 2') as HTMLSelectElement;
    expect(option(second, 'Fire').disabled).toBe(true);
    fireEvent.change(second, { target: { value: 'Cold' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Choose' })[0]);
    expect(boonTypesOf(boonSelection(latest))).toEqual(['Fire', 'Cold']);
    const fiend = screen.getByLabelText('Choose a damage type') as HTMLSelectElement;
    expect(option(fiend, 'Force')).toBeUndefined();
    expect(option(fiend, 'Fire').disabled).toBe(true);
    expect(option(fiend, 'Fire').textContent).toMatch(/Boon of Energy Resistance/);
    fireEvent.change(fiend, { target: { value: 'Acid' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Choose' })[0]);
    expect(fiendishResilienceType(latest)).toBe('Acid');
    expect(owed(latest)).toHaveLength(0);
  });
  it('locks the Boon change until a Long Rest has finished', () => {
    const chosen: Character = { ...applyFeat({ ...base(), lastLongRestAt: 3 }, { ...BOON, choices: { resistanceTypes: ['Fire', 'Cold'] } }, 1) };
    const view = render(<Harness initial={chosen} />);
    expect((screen.getByLabelText('Boon resistance 1') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByTestId('boon-resistance-locked')).toBeTruthy();
    view.unmount();
    render(<Harness initial={{ ...chosen, lastLongRestAt: 8 }} />);
    expect((screen.getByLabelText('Boon resistance 1') as HTMLSelectElement).disabled).toBe(false);
  });
});
describe('FeatAllocationDialog for Boon of Energy Resistance', () => {
  it('needs two different types, disables a held type with its source, and confirms', () => {
    const character = { ...base(), classes: [{ id: 'wizard', level: 19 }] } as Character;
    let confirmed: FeatSelection | undefined;
    render(
      <FeatAllocationDialog
        effectiveBefore={effectiveAbilityScores(character)}
        feat={getFeat('boon-of-energy-resistance')!}
        slotLevel={19}
        character={character}
        onConfirm={(s) => {
          confirmed = s;
        }}
        onCancel={() => undefined}
      />,
    );
    const take = screen.getByRole('button', { name: /Take Boon of Energy Resistance/ }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Ability to increase'), { target: { value: 'int' } });
    expect(take.disabled).toBe(true);
    const a = screen.getByLabelText('Resistance 1') as HTMLSelectElement;
    const b = screen.getByLabelText('Resistance 2') as HTMLSelectElement;
    expect(option(a, 'Poison').disabled).toBe(true);
    expect(option(a, 'Poison').textContent).toMatch(/Dwarf/);
    fireEvent.change(a, { target: { value: 'Fire' } });
    expect(option(b, 'Fire').disabled).toBe(true);
    fireEvent.change(b, { target: { value: 'Radiant' } });
    expect(take.disabled).toBe(false);
    fireEvent.click(take);
    expect(confirmed?.choices?.resistanceTypes).toEqual(['Fire', 'Radiant']);
    expect(boonTypesOf(boonSelection(applyFeat(character, confirmed!, 1)))).toEqual(['Fire', 'Radiant']);
  });
});