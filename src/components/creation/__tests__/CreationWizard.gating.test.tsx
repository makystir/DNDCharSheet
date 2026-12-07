import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import { chooseSpecies, completeFeatures, pickClassSkills } from './wizard-test-helpers';

const NAMES: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};
const nextBtn = () => screen.getByRole('button', { name: /^(Next|Finish)$/ });
const next = () => fireEvent.click(nextBtn());
const missing = () => screen.getByTestId('wizard-missing');

function toSpecies(classId = 'wizard', background = 'acolyte') {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tess' } });
  next();
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: background } });
}
function allocateAcolyte() {
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
}
function toAbilities(classId = 'wizard') {
  toSpecies(classId);
  allocateAcolyte();
  next();
  chooseSpecies('human');
  next();
  pickClassSkills();
  next();
  ABILITIES.forEach((a, i) => {
    fireEvent.change(screen.getByLabelText(`${NAMES[a]} score assignment`), { target: { value: String(i) } });
  });
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Species step gating (SPEC-01, FLOW-03, FLOW-04)', () => {
  it('blocks Next until every sub-choice is made and exactly two languages are picked', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies();
    allocateAcolyte();
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'elf' } });
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/choose your elven lineage/i);
    expect(missing()).toHaveTextContent(/spellcasting ability/i);
    expect(missing()).toHaveTextContent(/choose 2 more languages/i);

    fireEvent.change(screen.getByLabelText('Elven Lineage'), { target: { value: 'highElf' } });
    fireEvent.change(screen.getByLabelText(/spellcasting ability/i), { target: { value: 'int' } });
    const skill = screen.getByLabelText(/keen senses skill/i) as HTMLSelectElement;
    fireEvent.change(skill, { target: { value: [...skill.options].find((o) => o.value)!.value } });
    // Sub-choices done, languages still open.
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/choose 2 more languages/i);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Elvish' }));
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/choose 1 more language\b/i);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dwarvish' }));
    expect(nextBtn()).toBeEnabled();
    expect(screen.queryByTestId('wizard-missing')).toBeNull();
  });

  it('asks a Human for a size and a skill, and a species without choices only for languages', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies();
    allocateAcolyte();
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
    expect(missing()).toHaveTextContent(/choose your size/i);
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'dwarf' } });
    expect(missing().textContent).not.toMatch(/size|lineage/i);
    expect(missing()).toHaveTextContent(/choose 2 more languages/i);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Elvish' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dwarvish' }));
    expect(nextBtn()).toBeEnabled();
  });

  it('keeps the step bar from jumping past an unfinished Species step', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toAbilities();
    // Break the languages and later steps are unreachable.
    fireEvent.click(within(screen.getByRole('group', { name: 'Step progress' })).getByRole('button', { name: /Go to Species/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Elvish' }));
    expect(
      within(screen.getByRole('group', { name: 'Step progress' })).queryByRole('button', { name: /Go to Ability Scores/ }),
    ).toBeNull();
  });
});

describe('Background step gating (BG-07)', () => {
  it('blocks Next until the tool kind is chosen for a background that lets you choose', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies('fighter', 'soldier');
    fireEvent.change(screen.getByLabelText('Strength background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Constitution background increase'), { target: { value: '1' } });
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/choose your tool proficiency/i);
    const tool = screen.getByLabelText('Tool proficiency choice') as HTMLSelectElement;
    fireEvent.change(tool, { target: { value: [...tool.options].find((o) => o.value)!.value } });
    expect(nextBtn()).toBeEnabled();
  });
});

describe('Review: Finish needs the required picks, warnings do not block', () => {
  it('disables Finish with each open required item and an Edit button that returns to its step', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toAbilities('fighter');
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    expect(screen.getByRole('heading', { name: /Review/ })).toBeInTheDocument();
    expect(nextBtn()).toBeDisabled();
    // Skills were picked; the Fighting Style and the three masteries are still open.
    expect(missing()).toHaveTextContent(/choose a Fighter Fighting Style/);
    expect(missing()).toHaveTextContent(/pick 3 more Weapon Mastery weapons/);
    expect(missing().textContent).not.toMatch(/class skill/);
    const open = within(screen.getByTestId('review-open'));
    fireEvent.click(open.getByRole('button', { name: 'Edit Fighting Style' }));
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    // The step shows the same items inline, and Next is still enabled.
    const notice = within(screen.getByTestId('step-open-items'));
    expect(notice.getByText(/choose a Fighter Fighting Style/)).toBeInTheDocument();
    expect(notice.getAllByText(/needed to finish/).length).toBe(2);
    expect(nextBtn()).toBeEnabled();
  });

  it('lists unpicked equipment choices and spell gaps as warnings that never block Finish', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toAbilities('bard');
    next(); // Ability Scores -> Class Features (a Bard picks 3 instruments here)
    completeFeatures();
    next(); // -> Equipment
    expect(screen.getByRole('heading', { name: /Equipment/ })).toBeInTheDocument();
    const notice = within(screen.getByTestId('step-open-items'));
    expect(notice.getAllByText(/Musical Instrument/).length).toBeGreaterThan(0);
    expect(notice.queryByText(/needed to finish/)).toBeNull();
    next(); // Spells
    expect(screen.getByRole('heading', { name: /Spells/ })).toBeInTheDocument();
    expect(within(screen.getByTestId('step-open-items')).getAllByText(/cantrips/).length).toBeGreaterThan(0);
    next(); // Details
    next(); // Review
    const warnings = within(screen.getByTestId('review-warnings'));
    expect(warnings.getAllByText(/Musical Instrument/).length).toBeGreaterThan(0);
    expect(warnings.getAllByText(/cantrips/).length).toBeGreaterThan(0);
    expect(screen.getByTestId('review-open')).not.toHaveTextContent(/Class skills/);
    expect(nextBtn()).toBeEnabled();
    next();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('lists the Tools proficiency on Review (FLOW-22)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toAbilities('rogue');
    next();
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    expect(screen.getByTestId('review-tools')).toHaveTextContent(/Thieves.? Tools/);
  });
});
describe('Bard instruments and Monk tool (BARD-05, MONK-06)', () => {
  const toReviewFrom = () => {
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
  };

  it('blocks Finish until a Bard has picked 3 instruments, then lists them in Tools', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toAbilities('bard');
    next(); // Class Features
    expect(screen.getByTestId('features-bard.instruments')).toHaveTextContent('0 of 3 chosen');
    toReviewFrom();
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/pick 3 more Musical Instruments/);
    fireEvent.click(within(screen.getByTestId('review-open')).getByRole('button', { name: 'Edit Musical Instruments' }));
    completeFeatures();
    expect(screen.getByTestId('features-bard.instruments')).toHaveTextContent('3 of 3 chosen');
    toReviewFrom();
    expect(nextBtn()).toBeEnabled();
    expect(screen.getByTestId('review-tools')).toHaveTextContent(/Bagpipes, Drum, Dulcimer/);
    expect(screen.getByTestId('review-tools')).not.toHaveTextContent(/of your choice/);
  });

  it('blocks Finish until a Monk picks a tool and carries it into the starting equipment', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toAbilities('monk');
    next(); // Class Features
    expect(screen.getByTestId('features-monk.tool')).toHaveTextContent('0 of 1 chosen');
    fireEvent.click(within(screen.getByTestId('features-monk.tool')).getByRole('radio', { name: 'Lute' }));
    next(); // Equipment: option A's tool is the one picked above
    expect((screen.getByLabelText("Choose Artisan's Tools or Musical Instrument") as HTMLSelectElement).value).toBe('Lute');
    toReviewFrom();
    expect(screen.getByTestId('review-tools')).toHaveTextContent(/Lute/);
    expect(nextBtn()).toBeEnabled();
    next();
    const character = onComplete.mock.calls[0][0];
    expect(character.classChoices['monk.tool']).toEqual(['lute']);
    expect(character.inventory.some((i: { catalogId?: string }) => i.catalogId === 'instrument-lute')).toBe(true);
  });

  it('keeps a Monk from finishing with no tool picked', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toAbilities('monk');
    next();
    toReviewFrom();
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/pick 1 more Tool proficiency/);
  });
});
