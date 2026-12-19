import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import type { Character } from '../../../types/character';
import { CharacterPage } from '../../pages/CharacterPage';
import { pendingSetupChoices } from '../../../logic/starting-choices';
import { next, toSkills, toAfterAbilities, pickAll, setCompleteFeaturePicks } from '../../../test-utils/wizard-driver';
afterEach(() => {
  cleanup();
  setCompleteFeaturePicks(false);
});
describe('CreationWizard Review step', () => {
  function toReview(classId: string, skills: number, pickSpells: boolean, finishable = false) {
    const onComplete = vi.fn();
    setCompleteFeaturePicks(finishable);
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toSkills(classId);
    toAfterAbilities(skills);
    if (pickSpells) {
      for (const name of [/cantrips: choose/, /Spellbook: choose/, /Prepared spells: choose/]) {
        const g = screen.queryByRole('group', { name });
        if (g) pickAll(g);
      }
    }
    // Spells (if any) -> Details -> Review.
    const total = pickSpells || classId === 'wizard' ? 2 : 1;
    for (let i = 0; i < total; i++) next();
    return onComplete;
  }

  it('summarises saves, skills and spells, and lists what is still open', () => {
    toReview('wizard', 1, false);
    expect(screen.getByRole('heading', { name: /Review/ })).toBeInTheDocument();
    expect(screen.getByTestId('review-saves')).toHaveTextContent('Intelligence & Wisdom');
    const skills = screen.getByRole('list', { name: 'Skill proficiencies' });
    expect(within(skills).getByText(/Insight/)).toBeInTheDocument(); // acolyte background
    expect(within(skills).getByText(/Religion/)).toBeInTheDocument();
    const open = screen.getByTestId('review-open');
    expect(open).toHaveTextContent(/cantrips: pick 3 more \w+ cantrips/);
    expect(open).toHaveTextContent(/spellbook spells: pick 6 more \w+ spellbook spells/);
    expect(open).toHaveTextContent(/prepared spells: pick 4 more \w+ prepared spells/);
    expect(open).toHaveTextContent(/Class skills: pick 1 more class skill/);
    // A missing class skill blocks Finish; the spell gaps are warnings only.
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    expect(screen.getByTestId('wizard-missing')).toHaveTextContent('pick 1 more class skill');
    expect(within(screen.getByTestId('review-warnings')).getByText(/cantrips: pick 3 more \w+ cantrips/)).toBeInTheDocument();
    // Q4 of the nudge audit: the Review says the warnings are reminders.
    expect(open).toHaveTextContent(/These are reminders\. They do not block finishing/);
  });

  it('gives each "Still open" row an Edit button that returns to the step owning it (editStep)', () => {
    toReview('wizard', 1, false);
    const open = screen.getByTestId('review-open');
    // class-skills -> Skills step
    fireEvent.click(within(open).getByRole('button', { name: 'Edit Class skills' }));
    expect(screen.getByRole('group', { name: /Choose \d+ class skill/ })).toBeInTheDocument();
    // Back to Review, then cantrips / spellbook / prepared -> Spells step
    for (let i = 0; i < 5; i++) {
      if (screen.queryByRole('heading', { name: /Review/ })) break;
      next();
    }
    fireEvent.click(within(screen.getByTestId('review-open')).getByRole('button', { name: /^Edit \w+ cantrips$/ }));
    expect(screen.getByRole('group', { name: /cantrips: choose/ })).toBeInTheDocument();
  });

  it('maps the Expertise Edit button to Class Features and the languages Edit button to Class Features', () => {
    toReview('rogue', 0, false);
    const backToReview = () => {
      for (let i = 0; i < 8; i++) {
        if (screen.queryByRole('heading', { name: /Review/ })) break;
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      }
      expect(screen.getByRole('heading', { name: /Review/ })).toBeInTheDocument();
    };
    fireEvent.click(within(screen.getByTestId('review-open')).getByRole('button', { name: 'Edit Expertise' }));
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    backToReview();
    fireEvent.click(within(screen.getByTestId('review-open')).getByRole('button', { name: 'Edit Feature languages' }));
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    expect(screen.getByTestId('features-languages')).toBeInTheDocument();
  });

  it('shows the chosen spells and "Everything is set." when nothing is open, and Finish works', () => {
    const onComplete = toReview('wizard', 2, true, true);
    expect(screen.getByRole('list', { name: 'Spells chosen' })).toBeInTheDocument();
    expect(screen.getByTestId('review-open')).toHaveTextContent('Everything is set.');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('shows ability modifiers from effective scores including background increases', () => {
    toReview('fighter', 0, false);
    const list = screen.getByRole('list', { name: 'Ability scores' });
    // Array 15 for Str; Int is the 4th value (12) +2 from the background = 14.
    expect(within(list).getByText(/Intelligence/).closest('li')).toHaveTextContent('14');
  });

  it('end to end: completing every pick leaves nothing pending and no Finish setting up card', () => {
    const onComplete = toReview('wizard', 2, true, true);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const finished = onComplete.mock.calls[0][0] as Character;
    expect(pendingSetupChoices(finished)).toEqual([]);
    cleanup();
    render(<CharacterPage character={finished} onChange={vi.fn()} subTab="identity" />);
    expect(screen.queryByText('Finish setting up')).toBeNull();
  });
});
