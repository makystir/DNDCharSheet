import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import { WIZARD_DRAFT_KEY } from '../../../logic/wizard-draft';
import { chooseSpecies, completeFeatures, pickClassSkills } from './wizard-test-helpers';

function next() {
  fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
  // The Class Features step (classes with level 1 feature picks): make its picks, then go on.
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    completeFeatures();
    fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
  }
}
const NAMES: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};
function goTo(heading: RegExp) {
  for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: heading }); i++) next();
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
}
/** Class, Background and Species done; lands on Skills. */
function throughSpecies(classId = 'fighter') {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tess' } });
  next();
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'acolyte' } });
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  next();
  chooseSpecies('dwarf');
  next();
}
function assignScores() {
  ABILITIES.forEach((a, i) => {
    fireEvent.change(screen.getByLabelText(`${NAMES[a]} score assignment`), { target: { value: String(i) } });
  });
}

beforeEach(() => localStorage.clear());

describe('Background and Species are separate steps', () => {
  it('shows Background and Species in the step bar and as their own steps', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).toMatch(/Class.*Background.*Species.*Skills/);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    next();
    expect(screen.getByRole('heading', { name: /Step 2: Background/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Species')).toBeNull();
  });
});

describe('Jumping between steps', () => {
  it('jumps back and forward to visited steps from the step bar', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies();
    next(); // Abilities
    const bar = within(screen.getByRole('group', { name: 'Step progress' }));
    // Not yet visited: Details is not a button.
    expect(bar.queryByRole('button', { name: /Go to Details/ })).toBeNull();
    fireEvent.click(bar.getByRole('button', { name: /Go to Background/ }));
    expect(screen.getByRole('heading', { name: /Step 2: Background/ })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Step progress' })).getByRole('button', { name: /Go to Ability Scores/ }));
    expect(screen.getByRole('heading', { name: /Ability Scores/ })).toBeInTheDocument();
  });

  it('does not jump past a step that is not finished', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies();
    // Back to Background and break it: later steps are no longer reachable.
    fireEvent.click(within(screen.getByRole('group', { name: 'Step progress' })).getByRole('button', { name: /Go to Background/ }));
    fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '0' } });
    expect(within(screen.getByRole('group', { name: 'Step progress' })).queryByRole('button', { name: /Go to Skills/ })).toBeNull();
  });
});

describe('Review', () => {
  it('shows the numbers used first in play, origin, equipment and details, with Edit links', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies();
    next(); // Abilities
    assignScores();
    goTo(/Alignment & Details/);
    fireEvent.change(screen.getByLabelText('Alignment'), { target: { value: 'Lawful Good' } });
    goTo(/Review/);
    const glance = within(screen.getByTestId('review-glance'));
    for (const label of [/^Hit Point Maximum/, /^Armor Class/, /^Speed/, /^Initiative/, /^Passive Perception/, /^Proficiency Bonus/]) {
      expect(glance.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'About Dwarven Toughness' })).toBeInTheDocument();
    expect(screen.getByTestId('review-languages')).toHaveTextContent('Common');
    expect(screen.getByTestId('review-gold')).toHaveTextContent(/GP/);
    // The purse is a calculated total: class gold + background gold - spent, in a tooltip.
    expect(within(screen.getByTestId('review-gold')).getByRole('button', { name: /^Coins: .*Class starting gold.*Background gold.*Spent on purchases/ })).toBeInTheDocument();
    expect(screen.getByTestId('review-details')).toHaveTextContent('Alignment: Lawful Good');
    fireEvent.click(screen.getByRole('button', { name: 'Edit origin' }));
    expect(screen.getByRole('heading', { name: /Step 2: Background/ })).toBeInTheDocument();
  });
});

describe('Draft save and resume', () => {
  it('cleans a stale draft on resume: bad classOption and a skill pick the background grants', () => {
    const first = render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies();
    const saved = JSON.parse(localStorage.getItem(WIZARD_DRAFT_KEY) as string);
    // Acolyte grants Insight, so that pick is a duplicate; Athletics is fine.
    localStorage.setItem(
      WIZARD_DRAFT_KEY,
      JSON.stringify({ ...saved, classOption: 'Z', skillChoices: ['insight', 'athletics'], arrayAssignment: { str: 99 } }),
    );
    first.unmount();
    cleanup();

    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(within(screen.getByRole('region', { name: 'Unfinished character' })).getByRole('button', { name: 'Resume' }));
    expect(screen.getByTestId('skills-counter')).toHaveTextContent('1 of 2 chosen');
    expect(screen.getByLabelText('Athletics')).toBeChecked();
    expect(screen.getByLabelText('Insight')).not.toBeChecked();
  });
  it('offers to resume an unfinished character and restores it', () => {
    const first = render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies('rogue');
    expect(localStorage.getItem(WIZARD_DRAFT_KEY)).not.toBeNull();
    first.unmount();
    cleanup();

    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    const offer = screen.getByRole('region', { name: 'Unfinished character' });
    expect(offer).toHaveTextContent('Tess (Rogue)');
    fireEvent.click(within(offer).getByRole('button', { name: 'Resume' }));
    expect(screen.getByRole('heading', { name: /Skills/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Unfinished character' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Species')).toHaveValue('dwarf');
  });

  it('Start over discards the draft', () => {
    const first = render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    throughSpecies();
    first.unmount();
    cleanup();
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    // Asks first: the draft survives until confirmed, and Keep draft leaves it alone.
    const confirm = screen.getByRole('dialog', { name: 'Start over' });
    expect(localStorage.getItem(WIZARD_DRAFT_KEY)).not.toBeNull();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep draft' }));
    expect(screen.queryByRole('dialog', { name: 'Start over' })).toBeNull();
    expect(localStorage.getItem(WIZARD_DRAFT_KEY)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Start over' })).getByRole('button', { name: 'Start over' }));
    expect(localStorage.getItem(WIZARD_DRAFT_KEY)).toBeNull();
    expect(screen.getByLabelText('Class')).toHaveValue('');
  });

  it('clears the draft when the character is finished', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    throughSpecies();
    pickClassSkills();
    next();
    assignScores();
    goTo(/Review/);
    next(); // Finish
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(WIZARD_DRAFT_KEY)).toBeNull();
  });
});
