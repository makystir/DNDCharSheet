import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { OriginChoicesCard } from '../OriginChoicesCard';
import { createCharacter } from '../../../../storage/character-store';
import type { SpellId } from '../../../../data/spells';
import type { Character } from '../../../../types/character';
import { applyBackground } from '../../../../logic/backgrounds';
import { originSummary } from '../../../../logic/origin-summary';
import { openCollapsedSections } from '../../../../hooks/useScrollToAnchor';
import { openOriginBlock } from '../../../../test-utils/render-helpers';

function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  return <OriginChoicesCard character={character} onChange={setCharacter} />;
}

const picks = { spells: { cantrips: ['fire-bolt', 'light'] as SpellId[], level1: ['magic-missile'] as SpellId[], ability: 'int' as const } };

/** A finished High Elf Sage: ability split, languages and Magic Initiate picks all made, so nothing is owed. */
const finishedElf = (): Character => ({
  ...applyBackground(
    createCharacter('Elf'),
    'sage',
    { abilityAllocation: [{ ability: 'con', amount: 2 }, { ability: 'int', amount: 1 }], equipmentChoice: 'B', featChoices: picks },
    0,
  ),
  species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' },
  languages: { chosen: ['dwarvish', 'giant'] },
});

const owedElf = (): Character => ({ ...finishedElf(), languages: { chosen: ['dwarvish'] } });

const humanOwed = (): Character => ({
  ...applyBackground(createCharacter('Owed'), 'acolyte', { abilityAllocation: [], equipmentChoice: 'B' }, 0),
  species: { id: 'human' },
});

const fold = (anchor: string) => document.getElementById(`fix-${anchor}`) as HTMLElement;
const ANCHORS = ['languages', 'versatile', 'background-abilities', 'background-tool', 'background-feat'];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OriginChoicesCard compact layout', () => {
  it('folds every editor when nothing is owed, with no editor control reachable', () => {
    expect(originSummary(finishedElf()).owedCount).toBe(0);
    render(<Harness initial={finishedElf()} />);
    for (const label of ['Languages', 'Ability increases', 'Origin feat']) {
      const edit = screen.getByRole('button', { name: `Edit origin choices: ${label}` });
      expect(edit).toHaveAttribute('aria-expanded', 'false');
    }
    expect(fold('languages')).toHaveAttribute('hidden');
    expect(fold('background-abilities')).toHaveAttribute('hidden');
    expect(fold('background-feat')).toHaveAttribute('hidden');
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Update increases' })).toBeNull();
    expect(screen.queryByText(/Choices your species and background offer/)).toBeNull();
    expect(screen.queryByText('To do')).toBeNull();
  });

  it('opens the owed block with a To do badge and no Edit control, and leaves the others folded', () => {
    render(<Harness initial={owedElf()} />);
    expect(fold('languages')).not.toHaveAttribute('hidden');
    expect(fold('languages')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getAllByText('To do').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Edit origin choices: Languages' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done editing: Languages' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).toBeInTheDocument();
    expect(fold('background-abilities')).toHaveAttribute('hidden');
    expect(screen.getByRole('button', { name: 'Edit origin choices: Ability increases' })).toBeInTheDocument();
  });

  it('opens a folded block with Edit and closes it with Done, returning focus to Edit', () => {
    render(<Harness initial={finishedElf()} />);
    const edit = screen.getByRole('button', { name: 'Edit origin choices: Ability increases' });
    fireEvent.click(edit);
    expect(edit).toHaveAttribute('aria-expanded', 'true');
    expect(fold('background-abilities')).not.toHaveAttribute('hidden');
    expect(screen.getByRole('button', { name: 'Update increases' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done editing: Ability increases' }));
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    expect(fold('background-abilities')).toHaveAttribute('hidden');
    expect(document.activeElement).toBe(edit);
  });

  it('keeps the editor open with a Done button after the last owed pick is made', () => {
    render(<Harness initial={owedElf()} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Giant' }));
    expect(fold('languages')).not.toHaveAttribute('hidden');
    expect(screen.queryByText('To do')).toBeNull();
    const done = screen.getByRole('button', { name: 'Done editing: Languages' });
    fireEvent.click(done);
    expect(fold('languages')).toHaveAttribute('hidden');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit origin choices: Languages' }));
  });

  it('keeps every block reachable and lets a deep link open a folded one', () => {
    render(<Harness initial={{ ...finishedElf(), species: { id: 'human', versatileFeat: 'alert' }, languages: { chosen: ['dwarvish', 'giant'] } }} />);
    for (const anchor of ANCHORS.filter((a) => a !== 'background-tool')) expect(fold(anchor)).not.toBeNull();
    // Sage has a fixed tool, so there is no tool block; the Background row carries it as a chip.
    expect(fold('background-tool')).toBeNull();
    expect(fold('languages')).toHaveAttribute('hidden');
    let opened = false;
    act(() => {
      opened = openCollapsedSections(fold('languages'));
    });
    expect(opened).toBe(true);
    expect(fold('languages')).not.toHaveAttribute('hidden');
    expect(screen.getByRole('button', { name: 'Edit origin choices: Languages' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows a tool block for a category-tool background and a chooser for a blank sheet', () => {
    const guard = applyBackground(createCharacter('G'), 'guard', { abilityAllocation: [], equipmentChoice: 'B' }, 0);
    render(<Harness initial={guard} />);
    expect(fold('background-tool')).not.toBeNull();
    cleanup();
    render(<Harness initial={createCharacter('Blank')} />);
    expect(fold('foundation-background')).not.toHaveAttribute('hidden');
    expect(screen.getByLabelText('Background')).toBeInTheDocument();
  });

  it('puts the rules text in tooltips: feat, ability breakdown and language', () => {
    render(<Harness initial={finishedElf()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Magic Initiate/ }));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Magic Initiate/ }));
    fireEvent.click(screen.getByRole('button', { name: /Con \+2/ }));
    const tip = screen.getByRole('tooltip');
    expect(within(tip).getByText('Score without the background')).toBeInTheDocument();
    expect(within(tip).getByText('Sage increase')).toBeInTheDocument();
  });

  it('lists the known languages as chips', () => {
    render(<Harness initial={finishedElf()} />);
    const names = originSummary(finishedElf()).blocks.find((b) => b.id === 'languages')!.chips.map((c) => c.text);
    expect(names).toEqual(['Common', 'Dwarvish', 'Giant']);
    for (const name of names) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
  });

  it.each([
    ['finished elf', finishedElf],
    ['owed elf', owedElf],
    ['human with nothing chosen', humanOwed],
  ])('prints the summary line from the logic for the %s', (_name, make) => {
    render(<Harness initial={make()} />);
    expect(screen.getByTestId('origin-summary')).toHaveTextContent(originSummary(make()).headline);
  });

  it('still renders and toggles when sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    render(<Harness initial={finishedElf()} />);
    openOriginBlock('Languages');
    expect(fold('languages')).not.toHaveAttribute('hidden');
  });
});
