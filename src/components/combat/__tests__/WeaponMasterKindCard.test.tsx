import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { WeaponMasterKindCard } from '../WeaponMasterKindCard';
import { FeatAllocationDialog } from '../../shared/FeatAllocationDialog';
import { createCharacter } from '../../../storage/character-store';
import type { Character, FeatSelection } from '../../../types/character';
import { getFeat } from '../../../data/feats';
import { applyFeat, effectiveAbilityScores, storedFeats } from '../../../logic/feats';
import { weaponMasterKind } from '../../../logic/weapon-master';

// PHB 2024 "Weapon Master" (L9056-9062): one Simple or Martial weapon kind with proficiency, changeable after a Long Rest.
afterEach(cleanup);

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <WeaponMasterKindCard character={character} onChange={update} />;
}
const WM: FeatSelection = { featId: 'weapon-master', level: 4, abilityIncreases: { str: 1 } };
const fighter = (over: Partial<Character> = {}): Character => ({
  ...createCharacter('Pip'),
  level: 4,
  classes: [{ id: 'fighter', level: 4 }],
  species: { id: 'dwarf' } as never,
  ...over,
});
const select = () => screen.getByLabelText(/Choose a weapon|Change weapon/) as HTMLSelectElement;

describe('WeaponMasterKindCard', () => {
  it('renders nothing without the feat', () => {
    const { container } = render(<Harness initial={fighter()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('chooses a weapon, disabling one the class list already unlocks with its source named', () => {
    render(<Harness initial={applyFeat(fighter({ weaponMasteries: ['longsword'] }), WM, 1)} />);
    expect(document.getElementById('fix-weapon-master-kind')).not.toBeNull();
    expect(screen.getByTestId('weapon-master-current').textContent).toMatch(/No weapon chosen yet/);
    const longsword = Array.from(select().options).find((o) => o.value === 'longsword')!;
    expect(longsword.disabled).toBe(true);
    expect(longsword.textContent).toMatch(/class Weapon Mastery list/);
    fireEvent.change(select(), { target: { value: 'greatsword' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(weaponMasterKind(latest)).toBe('greatsword');
    expect(screen.getByTestId('weapon-master-current').textContent).toMatch(/Greatsword/);
  });

  it('locks the change until a Long Rest has finished, then allows it', () => {
    const chosen = applyFeat(fighter({ lastLongRestAt: 10 }), { ...WM, choices: { weaponMastery: 'longsword' } }, 1);
    const view = render(<Harness initial={chosen} />);
    expect(select().disabled).toBe(true);
    expect(screen.getByTestId('weapon-master-locked')).toBeTruthy();
    view.unmount();
    render(<Harness initial={{ ...chosen, lastLongRestAt: 20 }} />);
    expect(select().disabled).toBe(false);
    fireEvent.change(select(), { target: { value: 'greatsword' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(weaponMasterKind(latest)).toBe('greatsword');
  });
});

describe('FeatAllocationDialog for Weapon Master', () => {
  it('needs a weapon, disables a duplicate with its source, and confirms the pick', () => {
    const character = fighter({ weaponMasteries: ['longsword'] });
    let confirmed: FeatSelection | undefined;
    render(
      <FeatAllocationDialog
        effectiveBefore={effectiveAbilityScores(character)}
        feat={getFeat('weapon-master')!}
        slotLevel={4}
        character={character}
        onConfirm={(s) => {
          confirmed = s;
        }}
        onCancel={() => undefined}
      />,
    );
    const take = screen.getByRole('button', { name: /Take Weapon Master/ }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Ability to increase'), { target: { value: 'str' } });
    expect(take.disabled).toBe(true);
    const weapon = screen.getByLabelText('Weapon Master weapon') as HTMLSelectElement;
    const longsword = Array.from(weapon.options).find((o) => o.value === 'longsword')!;
    expect(longsword.disabled).toBe(true);
    expect(longsword.textContent).toMatch(/class Weapon Mastery list/);
    fireEvent.change(weapon, { target: { value: 'greatsword' } });
    expect(take.disabled).toBe(false);
    fireEvent.click(take);
    expect(confirmed?.choices?.weaponMastery).toBe('greatsword');
    expect(storedFeats(applyFeat(character, confirmed!, 1))[0].choices?.weaponMastery).toBe('greatsword');
  });
});
