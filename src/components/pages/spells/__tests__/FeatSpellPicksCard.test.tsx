import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { FeatSpellPicksCard } from '../FeatSpellPicksCard';
import { FeatAllocationDialog } from '../../../shared/FeatAllocationDialog';
import { createCharacter } from '../../../../storage/character-store';
import type { Character, FeatSelection } from '../../../../types/character';
import { getSpell } from '../../../../data/spells';
import { getFeat } from '../../../../data/feats';
import { applyFeat, effectiveAbilityScores } from '../../../../logic/feats';
import { characterCompleteness } from '../../../../logic/completeness';
import { featSpellOptions, featSpellRule, readFeatSpellPicks } from '../../../../logic/feat-spell-rules';

// PHB 2024 chapter 5 "Feat List": Fey-Touched (L8690) and Magic Initiate (L8506) in a later feat slot.
afterEach(cleanup);

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <FeatSpellPicksCard character={character} onChange={update} />;
}

const FEY: FeatSelection = { featId: 'fey-touched', level: 4, abilityIncreases: { cha: 1 } };
const highElfWithFey = (): Character =>
  applyFeat(
    {
      ...createCharacter('Pip'),
      level: 5,
      classes: [{ id: 'fighter', level: 5 }],
      species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' } as never,
    },
    FEY,
    1,
  );
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('feat-spells:'));
const level1 = () => featSpellOptions(featSpellRule('fey-touched')!, 'level1');

describe('FeatSpellPicksCard', () => {
  it('opens the fold with a To do badge while the level 1 pick is owed', () => {
    render(<Harness initial={highElfWithFey()} />);
    const header = screen.getByRole('button', { name: /^More level 1 spells you can learn/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(header).toHaveTextContent('To do');
    const pick = level1().find((s) => s.id !== 'detect-magic')!;
    fireEvent.click(screen.getByRole('checkbox', { name: pick.name }));
    // Picked: the fold closes and only the chosen spell stays in the list.
    expect(screen.getByRole('button', { name: /^More level 1 spells you can learn/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('checkbox', { name: new RegExp(`^${pick.name}`) })).toHaveLength(1);
  });
  it('renders nothing without a slot feat that takes spells and carries the fix anchor otherwise', () => {
    const none = render(<Harness initial={{ ...createCharacter('Bare'), level: 4 }} />);
    expect(none.container).toBeEmptyDOMElement();
    none.unmount();
    render(<Harness initial={highElfWithFey()} />);
    expect(document.getElementById('fix-feat-spell-picks')).not.toBeNull();
  });

  it('shows the options, disables a spell another source grants with that source, and saving clears the owed item', () => {
    const start = highElfWithFey();
    expect(owed(start)).toHaveLength(1);
    render(<Harness initial={start} />);
    // The High Elf's Detect Magic (Divination, level 1; PHB 2024 p.190) is disabled and names the Elf.
    const held = screen.getByRole('checkbox', { name: /Detect Magic.*already granted by .*Elf/ });
    expect(held).toBeDisabled();
    const pick = level1().find((s) => s.id !== 'detect-magic')!;
    fireEvent.click(screen.getByRole('checkbox', { name: pick.name }));
    expect(readFeatSpellPicks(latest.advancement!.feats![0]).level1).toEqual([pick.id]);
    expect(owed(latest)).toHaveLength(0);
    // A complete set is locked without the retraining house rule: the saved pick stays ticked and cannot be unticked.
    expect(screen.getByRole('checkbox', { name: new RegExp(`^${pick.name}`) })).toBeDisabled();
    expect(screen.getByRole('note').textContent).toMatch(/Retraining house rule/);
  });
});

describe('FeatAllocationDialog spell picks', () => {
  it('keeps the feat button disabled until the ability and the spell are chosen, then confirms them', () => {
    const base = highElfWithFey();
    const bare: Character = { ...base, advancement: undefined, species: { id: 'dwarf' } as never, level: 8 };
    const onConfirm = vi.fn();
    render(
      <FeatAllocationDialog
        effectiveBefore={effectiveAbilityScores(bare)}
        feat={getFeat('fey-touched')!}
        slotLevel={4}
        character={bare}
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />,
    );
    const take = screen.getByRole('button', { name: /^Take Fey-Touched/ });
    expect(take).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Ability to increase'), { target: { value: 'wis' } });
    expect(take).toBeDisabled();
    const pick = level1()[0];
    fireEvent.click(within(screen.getByTestId('feat-spell-fields-fey-touched')).getByRole('checkbox', { name: pick.name }));
    expect(take).toBeEnabled();
    fireEvent.click(take);
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ featId: 'fey-touched', level: 4, abilityIncreases: { wis: 1 }, choices: { spells: { cantrips: [], level1: [pick.id] } } }),
    );
  });

  it('asks for two cantrips, a level 1 spell and the ability for Magic Initiate', () => {
    const c: Character = { ...createCharacter('Pip'), level: 4, classes: [{ id: 'fighter', level: 4 }] };
    const onConfirm = vi.fn();
    render(
      <FeatAllocationDialog
        effectiveBefore={effectiveAbilityScores(c)}
        feat={getFeat('magic-initiate-cleric')!}
        slotLevel={4}
        character={c}
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />,
    );
    const take = screen.getByRole('button', { name: /^Take Magic Initiate/ });
    fireEvent.change(screen.getByLabelText('Magic Initiate (Cleric) spellcasting ability'), { target: { value: 'wis' } });
    for (const name of ['Guidance', 'Sacred Flame', 'Bless']) fireEvent.click(screen.getByRole('checkbox', { name }));
    expect(getSpell('bless')?.level).toBe(1);
    expect(take).toBeEnabled();
    fireEvent.click(take);
    expect(onConfirm.mock.calls[0][0].choices.spells).toEqual({ cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' });
  });
});
