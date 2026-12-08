import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ElementalAdeptCard } from '../ElementalAdeptCard';
import { FeatAllocationDialog } from '../../shared/FeatAllocationDialog';
import { createCharacter } from '../../../storage/character-store';
import type { Character, FeatSelection } from '../../../types/character';
import { getFeat } from '../../../data/feats';
import { applyFeat, effectiveAbilityScores, storedFeats } from '../../../logic/feats';
import { characterCompleteness } from '../../../logic/completeness';
// PHB 2024 "Elemental Adept" (L8678-8688): a different damage type for each copy.
afterEach(cleanup);
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <ElementalAdeptCard character={character} onChange={update} />;
}
const EA = (level: number, damageType?: string): FeatSelection => ({
  featId: 'elemental-adept',
  level,
  abilityIncreases: { int: 1 },
  ...(damageType ? { choices: { damageType } } : {}),
});
const wizard = (level: number): Character => ({
  ...createCharacter('Pip'),
  level,
  classes: [{ id: 'wizard', level }],
  species: { id: 'dwarf' } as never,
});
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('elemental-adept:'));
describe('ElementalAdeptCard', () => {
  it('renders nothing without the feat', () => {
    const { container } = render(<Harness initial={wizard(4)} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('chooses a type, disables the one another copy holds with its source, and clears the owed item', () => {
    const start = applyFeat(applyFeat(wizard(8), EA(4, 'fire'), 1), EA(8), 1);
    render(<Harness initial={start} />);
    expect(document.getElementById('fix-elemental-adept-type')).not.toBeNull();
    expect(owed(start)).toHaveLength(1);
    const select = screen.getByLabelText(/Damage type \(level 8\)/) as HTMLSelectElement;
    const fire = Array.from(select.options).find((o) => o.value === 'fire')!;
    expect(fire.disabled).toBe(true);
    expect(fire.textContent).toMatch(/Elemental Adept feat \(level 4\)/);
    fireEvent.change(select, { target: { value: 'cold' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(storedFeats(latest).find((f) => f.level === 8)?.choices?.damageType).toBe('cold');
    expect(owed(latest)).toHaveLength(0);
    expect(screen.getByTestId('elemental-adept-current-8').textContent).toMatch(/Cold/);
  });
});
describe('FeatAllocationDialog for Elemental Adept', () => {
  it('needs a damage type, disables a duplicate with its source, and confirms the pick', () => {
    const character = applyFeat(wizard(8), EA(4, 'fire'), 1);
    let confirmed: FeatSelection | undefined;
    render(
      <FeatAllocationDialog
        effectiveBefore={effectiveAbilityScores(character)}
        feat={getFeat('elemental-adept')!}
        slotLevel={8}
        character={character}
        onConfirm={(s) => {
          confirmed = s;
        }}
        onCancel={() => undefined}
      />,
    );
    const take = screen.getByRole('button', { name: /Take Elemental Adept/ }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Ability to increase'), { target: { value: 'int' } });
    expect(take.disabled).toBe(true);
    const type = screen.getByLabelText('Elemental Adept damage type') as HTMLSelectElement;
    const fire = Array.from(type.options).find((o) => o.value === 'fire')!;
    expect(fire.disabled).toBe(true);
    expect(fire.textContent).toMatch(/Elemental Adept feat \(level 4\)/);
    fireEvent.change(type, { target: { value: 'lightning' } });
    expect(take.disabled).toBe(false);
    fireEvent.click(take);
    expect(confirmed?.choices?.damageType).toBe('lightning');
    expect(storedFeats(applyFeat(character, confirmed!, 1)).find((f) => f.level === 8)?.choices?.damageType).toBe('lightning');
  });
});