import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import { effectiveSkillTraining } from '../../../logic/skills';
import { chooseBackground, completeFeatures, pickClassSkills } from './wizard-test-helpers';

// Duplicate skill picks are prevented (wizard audit Q2): skills from an origin feat
// (Skilled from the background, or from Human Versatile) count as already granted.
const NAMES: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const nextBtn = () => screen.getByRole('button', { name: /^(Next|Finish)$/ });
const next = () => fireEvent.click(nextBtn());
const back = () => fireEvent.click(screen.getByRole('button', { name: 'Back' }));
const select = (label: string | RegExp) => screen.getByLabelText(label) as HTMLSelectElement;
const pick = (label: string | RegExp, value: string) => fireEvent.change(select(label), { target: { value } });
const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** Class + Background (Guard: Alert, Dice Set) then a Human with Skillful Stealth and a Versatile Skilled feat. */
function toHumanSkilled(classId: string, versatile: string[]) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
  next();
  chooseBackground('guard');
  fireEvent.change(screen.getByLabelText('Strength background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '1' } });
  pick('Tool proficiency choice', 'Dice Set');
  next();
  fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
  fireEvent.change(document.getElementById('wiz-species-size') as HTMLSelectElement, { target: { value: 'medium' } });
  pick('Skillful Skill', 'stealth');
  for (const language of ['Elvish', 'Dwarvish']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
  pick('Versatile Origin feat', 'skilled');
  versatile.forEach((skill, i) => pick(`Skilled pick ${i + 1} (Versatile)`, `skill:${skill}`));
}

describe('Skills step with origin feat skill picks', () => {
  it('marks the three Human Versatile Skilled skills as already granted and disabled', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toHumanSkilled('fighter', ['insight', 'survival', 'history']);
    next(); // Skills
    for (const name of ['Insight', 'Survival', 'History']) {
      expect(box(name).disabled, name).toBe(true);
      expect(box(name).checked, name).toBe(false);
    }
    expect(screen.getAllByText(/already granted by your Skilled feat picks/).length).toBe(3);
    expect(box('Persuasion').disabled).toBe(false);
  });

  it('prevents the reverse order: class skills picked first, then the same skills for Skilled', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toHumanSkilled('fighter', ['survival', 'history', 'insight']);
    next(); // Skills
    fireEvent.click(box('Acrobatics'));
    back();
    const second = select('Skilled pick 1 (Versatile)');
    const athletics = [...second.options].find((o) => o.value === 'skill:acrobatics');
    expect(athletics?.disabled).toBe(true);
    expect(athletics?.textContent).toMatch(/class skill picks/);
  });

  it('marks the background Skilled skills (Charlatan) as already granted', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    chooseBackground('charlatan');
    fireEvent.change(screen.getByLabelText('Dexterity background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Constitution background increase'), { target: { value: '1' } });
    pick('Skilled pick 1 (background)', 'skill:athletics');
    pick('Skilled pick 2 (background)', 'skill:history');
    pick('Skilled pick 3 (background)', "tool:Thieves' Tools");
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'dwarf' } });
    for (const language of ['Elvish', 'Halfling']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
    next(); // Skills
    expect(box('Athletics').disabled).toBe(true);
    expect(box('History').disabled).toBe(true);
    expect(box('Persuasion').disabled).toBe(false);
  });

  it('builds the character with the Skilled skills proficient, and Expertise offers them', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toHumanSkilled('rogue', ['arcana', 'nature', 'religion']);
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
    next(); // Class Features
    const expertise = within(screen.getByTestId('features-expertise'));
    for (const name of ['Arcana', 'Nature', 'Religion']) {
      expect((expertise.getByRole('checkbox', { name: new RegExp(name) }) as HTMLInputElement).disabled, name).toBe(false);
    }
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    for (const skill of ['arcana', 'nature', 'religion'] as const) {
      expect(effectiveSkillTraining(built, skill).proficient, skill).toBe(true);
    }
  });
});