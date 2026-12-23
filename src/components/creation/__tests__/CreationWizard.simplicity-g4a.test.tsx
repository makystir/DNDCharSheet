import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import { chooseSpecies, completeFeatures, pickClassSkills, chooseBackground } from './wizard-test-helpers';
import { goTo as driverGoTo } from '../../../test-utils/wizard-driver';
const NAMES: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
function next() {
  fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    completeFeatures();
    fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
  }
}
const nextBtn = () => screen.getByRole('button', { name: /^(Next|Finish)$/ });
const goTo = (heading: RegExp) => driverGoTo(heading, next);
function start() {
  render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
}
function toOrigin(classId = 'fighter') {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  next();
}
function toSpecies(classId = 'fighter') {
  toOrigin(classId);
  chooseBackground('acolyte');
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  next();
}
describe('Wizard footer: what is missing sits next to the button (item 9)', () => {
  it('puts the missing line and the Next button in the same footer, and describes the button by it', () => {
    start();
    const note = screen.getByTestId('wizard-missing');
    expect(note.parentElement?.contains(nextBtn())).toBe(true);
    expect(nextBtn()).toHaveAttribute('aria-describedby', note.id);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    expect(screen.queryByTestId('wizard-missing')).toBeNull();
    expect(nextBtn()).not.toHaveAttribute('aria-describedby');
  });
});
describe('Wizard step purpose lines (item 25)', () => {
  it('says what each step decides under its title', () => {
    start();
    expect(screen.getByText('Pick the class that shapes how you play.')).toBeInTheDocument();
    toOrigin();
    expect(screen.getByText(/Your background says where you came from/)).toBeInTheDocument();
    chooseBackground('acolyte');
    fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
    next();
    expect(screen.getByText('Choose your species and the languages you speak.')).toBeInTheDocument();
    chooseSpecies('human');
    next();
    expect(screen.getByText('Pick the skills your character is good at.')).toBeInTheDocument();
  });
});
describe('Use suggestions (item 24)', () => {
  it('Species: picks the languages spoken by the species folk and says so', () => {
    start();
    toSpecies();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'dwarf' } });
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Use suggestions' }));
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).toBeChecked();
    expect(screen.getByTestId('suggestions-applied')).toHaveTextContent('Suggestions applied. Change any of them.');
    // Still editable.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dwarvish' }));
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).not.toBeChecked();
  });
  it('Skills: picks the suggested skills, shows a status line, and stays editable', () => {
    start();
    toSpecies('rogue');
    chooseSpecies('human');
    next();
    expect(screen.getByTestId('skills-counter')).toHaveTextContent(/^Pick \d+ more: 0 of \d+ chosen\. You can finish this later\.$/);
    fireEvent.click(within(screen.getByTestId('skills-suggestion')).getByRole('button', { name: 'Use suggestions' }));
    const checked = screen.getAllByRole('checkbox').filter((b) => (b as HTMLInputElement).checked);
    expect(checked.length).toBeGreaterThan(0);
    for (const box of checked) {
      const cell = box.closest('label') as HTMLElement;
      expect(within(cell).getByText('Suggested')).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('skills-suggestion')).getByRole('status')).toHaveTextContent('Suggestions applied');
    fireEvent.click(checked[0]);
    expect(screen.getAllByRole('checkbox').filter((b) => (b as HTMLInputElement).checked)).toHaveLength(checked.length - 1);
  });
  it('Abilities: one button, and it places rolls instead when you have rolled', () => {
    start();
    toSpecies('wizard');
    chooseSpecies('human');
    goTo(/Ability Scores/);
    expect(screen.getAllByRole('button', { name: 'Use suggestions' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('tab', { name: 'Roll 4d6' }));
    fireEvent.click(screen.getByRole('button', { name: /Roll 4d6 \(drop lowest\)/ }));
    expect(screen.getAllByRole('button', { name: 'Use suggestions' })).toHaveLength(1);
  });
});
describe('Details step: name first, the rest optional (item 26)', () => {
  it('keeps the name outside the Optional details fold, which starts closed', () => {
    start();
    toSpecies();
    chooseSpecies('human');
    next();
    pickClassSkills();
    next();
    ABILITIES.forEach((a, i) => {
      fireEvent.change(screen.getByLabelText(`${NAMES[a]} score assignment`), { target: { value: String(i) } });
    });
    goTo(/Alignment & Details/);
    const fold = screen.getByText(/^Optional details/).closest('details') as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(fold.contains(screen.getByLabelText('Alignment'))).toBe(true);
    expect(fold.contains(screen.getByLabelText('Faith / Deity'))).toBe(true);
    expect(fold.contains(screen.getByLabelText('Name'))).toBe(false);
    expect(screen.getByText('Name your character. Everything else on this step is optional.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Generate name' }));
    goTo(/Review/);
    // Item 33: the summary comes first and the long list is folded.
    const full = screen.getByTestId('review-full-details') as HTMLDetailsElement;
    expect(full.open).toBe(false);
    expect(full.contains(screen.getByTestId('review-saves'))).toBe(true);
    expect(full.contains(screen.getByTestId('review-glance'))).toBe(false);
    expect(full.contains(screen.getByTestId('review-open'))).toBe(false);
  });
});
