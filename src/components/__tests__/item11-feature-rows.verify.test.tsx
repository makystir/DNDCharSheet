import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { OverviewTraits } from '../pages/character/OverviewTraits';
import { TurnOptionsCard } from '../combat/TurnOptionsCard';
import { ResourcesCard } from '../combat/ResourcesCard';
import { FeatureActiveChips } from '../combat/FeatureActiveChips';
import { CreaturesTab } from '../companions/CreaturesTab';
import { characterResources } from '../../logic/resources';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { rangerCharacter, undoStub } from '../companions/__tests__/helpers';

// G7 item 11 (attack-entries audit, report section 5): the plain feature rows stay where they are.
// Each feature is checked for a character that has it, in the Resources card, the Traits card and the
// Turn list. A feature is "N/A" in a place the data deliberately leaves it out (see item11-verification.md).
afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('dnd-collapse-overview-traits', 'true');
});

const make = (level: number, classes: NonNullable<Character['classes']>, extra: Partial<Character> = {}): Character =>
  ({ ...createCharacter('Verify'), level, classes, ...extra }) as Character;
const withSpecies = (id: string) => make(5, [{ id: 'wizard', level: 5 }], { species: { id } } as Partial<Character>);

const text = (ui: React.ReactElement) => {
  const { container } = render(ui);
  const out = container.textContent ?? '';
  cleanup();
  return out;
};
const traits = (c: Character) => text(<OverviewTraits character={c} />);
const turn = (c: Character) => text(<TurnOptionsCard character={c} onChange={vi.fn()} />);
const resources = (c: Character) => text(<ResourcesCard character={c} onChange={vi.fn()} />);

describe('Item 11: species features show in Resources and Traits', () => {
  const rows: Array<[string, string]> = [
    ['aasimar', 'Healing Hands'],
    ['dragonborn', 'Draconic Flight'],
    ['goliath', 'Large Form'],
    ['orc', 'Adrenaline Rush'],
    ['orc', 'Relentless Endurance'],
  ];
  for (const [speciesId, feature] of rows) {
    it(`${feature} (${speciesId}): resource row and Traits text`, () => {
      const c = withSpecies(speciesId);
      expect(characterResources(c).map((r) => r.name)).toContain(feature);
      expect(resources(c)).toContain(feature);
      expect(traits(c)).toContain(feature);
    });
  }
});

describe('Item 11: class features show in Resources, Traits and the Turn list', () => {
  it('Rage: resource row, Traits, Turn list (Bonus Action); Reckless Attack: Traits only', () => {
    const c = make(5, [{ id: 'barbarian', level: 5 }]);
    expect(resources(c)).toContain('Rage');
    expect(traits(c)).toContain('Reckless Attack');
    expect(traits(c)).toContain('Rage');
    expect(turn(c)).toMatch(/Bonus ActionsRageBarbarian/);
  });
  it('Action Surge and Second Wind: resource rows and Traits; Second Wind in the Turn list', () => {
    const c = make(5, [{ id: 'fighter', level: 5 }]);
    const res = resources(c);
    expect(res).toContain('Action Surge');
    expect(res).toContain('Second Wind');
    expect(traits(c)).toContain('Action Surge');
    expect(traits(c)).toContain('Second Wind');
    expect(turn(c)).toMatch(/Bonus ActionsSecond WindFighter/);
  });
  it('Bardic Inspiration: the Resources row names it even after Font of Inspiration renames the pool', () => {
    const c = make(5, [{ id: 'bard', level: 5 }]);
    expect(resources(c)).toContain('Also the pool for: Bardic Inspiration');
    expect(traits(c)).toContain('Bardic Inspiration');
    expect(turn(c)).toMatch(/Bonus ActionsBardic InspirationBard/);
    // At level 1 the row carries the feature's own name and shows no extra note.
    expect(resources(make(1, [{ id: 'bard', level: 1 }]))).not.toContain('Also the pool for');
  });
  it('Metamagic: Traits and Font of Magic (Sorcery Points) in Resources and Turn list', () => {
    const c = make(5, [{ id: 'sorcerer', level: 5, subclassId: 'wildMagic' }]);
    expect(traits(c)).toContain('Metamagic');
    expect(resources(c)).toContain('Font of Magic');
    expect(turn(c)).toContain('Font of Magic');
  });
  it('Wild Magic Surge: Traits text for a Wild Magic Sorcerer, with its Tides of Chaos resource', () => {
    const c = make(5, [{ id: 'sorcerer', level: 5, subclassId: 'wildMagic' }]);
    expect(traits(c)).toContain('Wild Magic Surge');
    expect(resources(c)).toContain('Tides of Chaos');
  });
  it('Traits does not repeat a React key (resistances row)', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    traits(withSpecies('aasimar'));
    expect(err.mock.calls.filter((a) => String(a[0]).includes('same key'))).toHaveLength(0);
    err.mockRestore();
  });
});

describe('Item 11: Wild Shape row (Beast attacks are G8)', () => {
  it('Druid: Wild Shape in Resources, Traits and the Turn list, with a Start chip', () => {
    const c = make(5, [{ id: 'druid', level: 5 }]);
    expect(characterResources(c).map((r) => r.name)).toContain('Wild Shape');
    expect(resources(c)).toContain('Wild Shape');
    expect(traits(c)).toContain('Wild Shape');
    expect(turn(c)).toMatch(/Bonus ActionsWild Shape \(or leave the form\)Druid/);
    render(<FeatureActiveChips character={c} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Start Wild Shape' })).toBeInTheDocument();
  });
});
describe('Item 11: Beast Master companion attacks on the Companions page', () => {
  it('lists the Primal Companion Beast\u2019s Strike with attack bonus and damage', () => {
    const c = { ...rangerCharacter(5, 16), companions: [{ id: 'p1', creatureId: 'beast-of-the-land', origin: 'primal-companion' as const }] };
    render(<CreaturesTab character={c} onChange={vi.fn()} undo={undoStub()} />);
    fireEvent.click(screen.getByRole('button', { name: /Beast of the Land/ }));
    expect(document.body.textContent).toContain('Beast\u2019s Strike'.replace('\u2019', "'"));
    expect(document.body.textContent).toContain('Attack bonus: +6');
    expect(document.body.textContent).toContain('Damage: 1d8 + 5');
  });
});
