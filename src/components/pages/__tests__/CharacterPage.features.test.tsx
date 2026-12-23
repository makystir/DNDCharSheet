import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { CharacterPage } from '../CharacterPage';
import { OverviewTraits } from '../character/OverviewTraits';
import { createCharacter } from '../../../storage/character-store';
import { classFeaturesByLevelTagged } from '../../../logic/classes';
import type { Character } from '../../../types/character';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** A Fighter/Wizard multiclass whose Fighter level is `fighterLevel` (the Wizard stays level 1). */
function multiclass(fighterLevel: number): Character {
  return {
    ...createCharacter('Tester'),
    level: fighterLevel + 1,
    classes: [
      { id: 'fighter', level: fighterLevel },
      { id: 'wizard', level: 1 },
    ],
  };
}

const sectionFeatureNames = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByText((_, el) => el?.className?.toString().includes('featureName') === true)
    .map((el) => (el.textContent ?? '').replace(/ — take ASI or feat$/, '').trim());

describe('Class & Features lists the same reached features as the Overview (D11)', () => {
  it.each([1, 5, 11])('multiclass Fighter at level %i', (fighterLevel) => {
    const character = multiclass(fighterLevel);
    const expected = (classId: string) =>
      [...classFeaturesByLevelTagged(character).values()]
        .flat()
        .filter((t) => t.classId === classId)
        .map((t) => t.feature.name);

    render(<CharacterPage character={character} onChange={vi.fn()} subTab="build" />);
    // Every reached Fighter feature is listed, in level order, and nothing above the class level is.
    const fighter = sectionFeatureNames('Fighter Features');
    expect(fighter).toEqual(expected('fighter'));
    expect(sectionFeatureNames('Wizard Features')).toEqual(expected('wizard'));
    cleanup();

    // The Overview Traits card lists the same names (ASI placeholders are hidden there).
    // The Traits and feats card is folded by default.
    localStorage.setItem('dnd-collapse-overview-traits', 'true');
    render(<OverviewTraits character={character} />);
    const overview = within(screen.getByLabelText('Class features'))
      .getAllByRole('listitem')
      .map((li) => li.querySelector('span')?.textContent ?? '');
    const all = [...expected('fighter'), ...expected('wizard')];
    const asiFree = (names: string[], classId: string) =>
      [...classFeaturesByLevelTagged(character).values()]
        .flat()
        .filter((t) => t.classId === classId && t.feature.kind !== 'asi-marker')
        .map((t) => t.feature.name)
        .filter((n) => names.includes(n));
    expect([...overview].sort()).toEqual([...asiFree(all, 'fighter'), ...asiFree(all, 'wizard')].sort());
  });
});