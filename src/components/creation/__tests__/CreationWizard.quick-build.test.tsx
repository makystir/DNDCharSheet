import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import type { Ability, Character, SpellcastingState } from '../../../types/character';
import { ABILITIES, SKILLS } from '../../../types/character';
import { chooseBackground, chooseSpecies, pickClassSkills } from './wizard-test-helpers';
import { hitPointMaxOf } from '../../../logic/hit-points-state';
import { characterArmorClassBreakdown } from '../../../logic/armor-class';
import { equippedWeapons } from '../../../logic/attacks';
import { savingThrowProficiency } from '../../../logic/saving-throws';
import { effectiveSkillTraining } from '../../../logic/skills';
import { effectiveAbilityScores } from '../../../logic/feats';
import { creationOpenItems } from '../../../logic/creation-open-items';
import { loadWizardDraft } from '../../../logic/wizard-draft';

/**
 * Quick build (simplicity pass 2, item 31). The player picks a class, a background and a species (and a name);
 * the wizard then fills in the suggested choices and lands on Review.
 *
 * Golden values per class: a Halfling (no HP, AC or skill effects) with a simple background. The expected scores
 * are the PHB 2024 "Standard Array by Class" row (p.38) plus the background's +2/+1 on the two of its three
 * abilities the class ranks highest; HP is the hit die maximum plus the Con modifier and AC follows the formulas of
 * the wizard audit's golden table (.agents/tasks/wizard-audit/report.md): unarmored 10 + Dex (+ Con for a
 * Barbarian, + Wis for a Monk), Leather 11 + Dex, Studded 12 + Dex, Chain Shirt 13 + Dex (max 2), Chain Mail 16
 * (+1 Defense), Shield +2.
 */
interface GoldenCase {
  classId: string;
  background: string;
  scores: [number, number, number, number, number, number];
  hp: number;
  ac: number;
  saves: Ability[];
  /** Skill proficiencies in total: the class count plus the background's two. */
  skills: number;
  /** Cantrips, spellbook, prepared. Undefined for a class without level 1 spells. */
  spells?: [number, number, number];
  /** True when the Quick build can be finished on arrival (nothing required is left to the player). */
  immediate: boolean;
}
const CASES: GoldenCase[] = [
  { classId: 'barbarian', background: 'sailor', scores: [17, 14, 14, 10, 12, 8], hp: 14, ac: 14, saves: ['str', 'con'], skills: 4, immediate: false },
  { classId: 'bard', background: 'wayfarer', scores: [8, 15, 12, 13, 10, 17], hp: 9, ac: 13, saves: ['dex', 'cha'], skills: 5, spells: [2, 0, 4], immediate: false },
  { classId: 'cleric', background: 'sailor', scores: [15, 8, 13, 10, 17, 12], hp: 9, ac: 14, saves: ['wis', 'cha'], skills: 4, spells: [3, 0, 4], immediate: false },
  { classId: 'druid', background: 'hermit', scores: [8, 12, 15, 13, 17, 10], hp: 10, ac: 14, saves: ['int', 'wis'], skills: 4, spells: [2, 0, 4], immediate: false },
  { classId: 'fighter', background: 'criminal', scores: [15, 16, 14, 8, 10, 12], hp: 12, ac: 17, saves: ['str', 'con'], skills: 4, immediate: true },
  { classId: 'monk', background: 'sailor', scores: [12, 17, 13, 10, 15, 8], hp: 9, ac: 15, saves: ['str', 'dex'], skills: 4, immediate: false },
  { classId: 'paladin', background: 'sailor', scores: [17, 10, 13, 8, 13, 14], hp: 11, ac: 18, saves: ['wis', 'cha'], skills: 4, spells: [0, 0, 2], immediate: true },
  { classId: 'ranger', background: 'wayfarer', scores: [12, 17, 13, 8, 15, 10], hp: 11, ac: 15, saves: ['str', 'dex'], skills: 5, spells: [0, 0, 2], immediate: true },
  { classId: 'rogue', background: 'merchant', scores: [12, 15, 14, 16, 10, 8], hp: 10, ac: 13, saves: ['dex', 'int'], skills: 6, immediate: false },
  { classId: 'sorcerer', background: 'wayfarer', scores: [10, 14, 14, 8, 12, 17], hp: 8, ac: 12, saves: ['con', 'cha'], skills: 4, spells: [4, 0, 2], immediate: true },
  { classId: 'warlock', background: 'wayfarer', scores: [8, 15, 13, 12, 10, 17], hp: 9, ac: 13, saves: ['wis', 'cha'], skills: 4, spells: [2, 0, 2], immediate: false },
  { classId: 'wizard', background: 'merchant', scores: [8, 12, 14, 17, 14, 10], hp: 8, ac: 11, saves: ['int', 'wis'], skills: 4, spells: [3, 6, 0], immediate: true },
];

function startQuick(onComplete: (c: Character) => void = vi.fn()) {
  render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} initialMode="quick" />);
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const finishButton = () => screen.getByRole('button', { name: 'Finish' }) as HTMLButtonElement;
const pressNext = () => press('Next');

/** Class, Background and Species (with the name), then "Apply suggestions and review". */
function reachReview(classId: string, background: string, species = 'halfling', languages = ['Halfling', 'Elvish'], name = 'Pip') {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  pressNext();
  chooseBackground(background);
  pressNext();
  chooseSpecies(species, languages);
  fireEvent.change(screen.getByLabelText('Character name'), { target: { value: name } });
  press('Apply suggestions and review');
}

/** Click unchecked options in every Class Features section until its "n of m chosen" is met (Protector and Warden preferred). */
function fillFeatures() {
  for (const section of screen.queryAllByTestId(/^features-(?!fighting-style|weapon-mastery)/)) {
    for (let guard = 0; guard < 12; guard++) {
      const m = /(\d+) of (\d+) chosen/.exec(section.textContent ?? '');
      if (!m || Number(m[1]) >= Number(m[2])) break;
      const open = [...section.querySelectorAll<HTMLInputElement>('input:not(:checked):not(:disabled)')];
      const pick = open.find((i) => /Protector|Warden/.test(i.getAttribute('aria-label') ?? '')) ?? open[0];
      if (!pick) break;
      fireEvent.click(pick);
    }
  }
}

/** Do what the To do list asks of the player: the class skill that could not be suggested, the class choices. */
function fillRequired() {
  const todo = screen.queryByTestId('review-open')?.textContent ?? '';
  if (/class skill/i.test(todo)) {
    press('Change skills');
    pickClassSkills();
    press('Back to Review');
  }
  if (finishButton().disabled && screen.queryByRole('button', { name: 'Change class choices' })) {
    press('Change class choices');
    fillFeatures();
    press('Back to Review');
  }
}

describe('Quick build: choosing the mode on the first step', () => {
  it('offers Quick build (recommended for new players) and Step by step, Quick selected when started from Quick', () => {
    startQuick();
    const group = screen.getByRole('group', { name: 'How do you want to build?' });
    expect(within(group).getByRole('radio', { name: 'Quick build (recommended for new players)' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'Step by step' })).not.toBeChecked();
  });
  it('defaults to Step by step otherwise, and the player can switch until a class is chosen', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    const quick = screen.getByRole('radio', { name: 'Quick build (recommended for new players)' });
    expect(quick).not.toBeChecked();
    fireEvent.click(quick);
    expect(quick).toBeChecked();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    // Once a class is chosen the mode stays for this build.
    expect(screen.queryByRole('radio', { name: 'Step by step' })).toBeNull();
  });
  it('a Quick build lists Class, Background, Species and Review only until the suggestions are applied', () => {
    startQuick();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    const bar = screen.getByRole('group', { name: 'Step progress' });
    for (const label of ['Class', 'Background', 'Species', 'Review']) expect(within(bar).getByText(new RegExp(`^${label}`))).toBeInTheDocument();
    expect(within(bar).queryByText(/^Skills/)).toBeNull();
    expect(within(bar).queryByText(/^Ability Scores/)).toBeNull();
  });
});

describe('Quick build: the three choices that cannot be defaulted', () => {
  it('pre-fills the background +2/+1 and the species folk language, both still editable', () => {
    startQuick();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'wizard' } });
    pressNext();
    chooseBackground('merchant');
    // Wizard ranks Int 15, Con 13, Cha 10: +2 Int, +1 Con (PHB 2024 Standard Array by Class order).
    expect(screen.getByLabelText('Intelligence background increase')).toHaveValue('2');
    expect(screen.getByLabelText('Constitution background increase')).toHaveValue('1');
    expect(screen.getByLabelText('Charisma background increase')).toHaveValue('0');
    fireEvent.change(screen.getByLabelText('Constitution background increase'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Charisma background increase'), { target: { value: '1' } });
    expect(screen.getByLabelText('Charisma background increase')).toHaveValue('1');
    pressNext();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'dwarf' } });
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dwarvish' }));
    expect(screen.getByRole('checkbox', { name: 'Dwarvish' })).not.toBeChecked();
  });
  it('suggests the species spell ability from the class', () => {
    startQuick();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'cleric' } });
    pressNext();
    chooseBackground('sailor');
    pressNext();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'elf' } });
    const selects = [...document.querySelectorAll<HTMLSelectElement>('select[id^="wiz-species-"]')];
    expect(selects.some((s) => s.value === 'wis')).toBe(true);
  });
  it('asks for a name before it applies the suggestions', () => {
    startQuick();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    pressNext();
    chooseBackground('criminal');
    pressNext();
    chooseSpecies('halfling', ['Halfling', 'Elvish']);
    const apply = screen.getByRole('button', { name: 'Apply suggestions and review' }) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    expect(screen.getByTestId('wizard-missing')).toHaveTextContent(/give your character a name/);
    fireEvent.change(screen.getByLabelText('Character name'), { target: { value: 'Pip' } });
    expect(apply.disabled).toBe(false);
  });
  it('also asks for the two languages and the species sub-choices, as the step-by-step build does', () => {
    startQuick();
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    pressNext();
    chooseBackground('criminal');
    pressNext();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'halfling' } });
    fireEvent.change(screen.getByLabelText('Character name'), { target: { value: 'Pip' } });
    // Only the folk language is suggested; the second language is the player's pick.
    expect((screen.getByRole('button', { name: 'Apply suggestions and review' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('wizard-missing')).toHaveTextContent(/language/i);
  });
});

describe('Quick build: pre-selection per class (golden level 1 expectations)', () => {
  describe.each(CASES)('$classId', (c) => {
    it('lands on Review with the suggested choices, and Finish matches the golden values', () => {
      const onComplete = vi.fn();
      startQuick(onComplete);
      reachReview(c.classId, c.background);
      expect(screen.getByRole('heading', { name: /Review/ })).toBeInTheDocument();
      expect(screen.getByTestId('quick-summary')).toBeInTheDocument();

      if (c.immediate) {
        // Finish is never blocked when the player owes nothing: the To do list has no required item.
        expect(finishButton().disabled).toBe(false);
        expect(screen.queryByRole('list', { name: 'To do' })).toBeNull();
      } else {
        // Something the rulebook gives no default for (an Order, an invocation, tools, a skill) is listed, with a way to do it.
        expect(finishButton().disabled).toBe(true);
        const todo = within(screen.getByRole('list', { name: 'To do' }));
        expect(todo.getAllByRole('button').length).toBeGreaterThan(0);
        fillRequired();
        expect(finishButton().disabled).toBe(false);
      }

      press('Finish');
      expect(onComplete).toHaveBeenCalledTimes(1);
      const character = onComplete.mock.calls[0][0] as Character;

      expect(ABILITIES.map((a) => effectiveAbilityScores(character)[a])).toEqual(c.scores);
      expect(hitPointMaxOf(character)).toBe(c.hp);
      expect(characterArmorClassBreakdown(character).total).toBe(c.ac);
      // Starting weapons arrive equipped (shown under Attacks), as on the step-by-step path.
      const weaponIds = (character.inventory ?? []).filter((i) => i.kind === 'weapon').map((i) => i.id);
      if (weaponIds.length > 0) {
        expect(equippedWeapons(character).length).toBeGreaterThan(0);
        expect((character.equipped?.weaponItemIds ?? []).every((id) => weaponIds.includes(id))).toBe(true);
      }
      expect(ABILITIES.filter((a) => savingThrowProficiency(character, a).proficient)).toEqual(c.saves);
      expect(SKILLS.filter((s) => effectiveSkillTraining(character, s.id).proficient)).toHaveLength(c.skills);
      // Class skills are never a skill the background already grants.
      const picks = character.classes?.[0]?.skillChoices ?? [];
      expect(new Set(picks).size).toBe(picks.length);

      const spells = character.spellcasting?.byClass?.[c.classId as keyof NonNullable<SpellcastingState['byClass']>];
      if (c.spells) {
        expect([(spells?.cantrips ?? []).length, (spells?.spellbook ?? []).length, (spells?.prepared ?? []).length]).toEqual(c.spells);
      } else {
        expect(spells).toBeUndefined();
      }

      // Completeness: nothing required is still owed (the Wizard's four prepared spells are a reminder only).
      expect(creationOpenItems(character).filter((i) => i.kind === 'required')).toEqual([]);
      if (c.classId === 'wizard') {
        expect(creationOpenItems(character).some((i) => i.kind === 'warning' && /prepare/i.test(i.reason))).toBe(true);
      }
    });
  });
});

describe('Quick build: the Review summary and the Change links', () => {
  it('shows six plain lines, each with a Change button that opens the step that owns it', () => {
    startQuick();
    reachReview('wizard', 'merchant');
    const summary = within(screen.getByTestId('quick-summary'));
    expect(summary.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByTestId('quick-line-who')).toHaveTextContent(/Halfling Wizard, Merchant background/);
    expect(screen.getByTestId('quick-line-abilities')).toHaveTextContent('INT 17');
    expect(screen.getByTestId('quick-line-spells')).toHaveTextContent('3 cantrips, 6 in your spellbook, 0 of 4 prepared');
    const targets: [string, RegExp][] = [
      ['Change who you are', /Step 1: Class/],
      ['Change ability scores', /Step \d+: Ability Scores/],
      ['Change skills', /Step \d+: Skills/],
      ['Change gear', /Step \d+: Equipment/],
      ['Change spells', /Step \d+: Spells/],
    ];
    for (const [button, heading] of targets) {
      press(button);
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
      press('Back to Review');
      expect(screen.getByTestId('quick-summary')).toBeInTheDocument();
    }
  });
  it('a class without level 1 class choices or spells has no Change button on those lines', () => {
    startQuick();
    reachReview('sorcerer', 'wayfarer');
    expect(screen.getByTestId('quick-line-features')).toHaveTextContent('Nothing to pick at level 1.');
    expect(within(screen.getByTestId('quick-line-features')).queryByRole('button')).toBeNull();
  });
  it('keeps the player\'s edits when the class, background and species did not change', () => {
    startQuick();
    reachReview('wizard', 'merchant');
    expect(screen.getByTestId('quick-line-skills')).toHaveTextContent('Arcana');
    press('Change skills');
    const arcana = screen.getByRole('checkbox', { name: /Arcana/ });
    expect(arcana).toBeChecked();
    fireEvent.click(arcana);
    press('Back to Review');
    // Not re-applied: Arcana stays unpicked, so a class skill is owed again.
    expect(screen.getByTestId('quick-line-skills')).toHaveTextContent('1 of 2 class skills chosen');
    expect(finishButton().disabled).toBe(true);
  });
});

describe('Quick build: changing class, background or species re-applies the suggestions', () => {
  it('a new class replaces the suggestions after the usual confirmation, and Cancel keeps everything', () => {
    startQuick();
    reachReview('fighter', 'criminal');
    expect(screen.getByTestId('quick-line-abilities')).toHaveTextContent('STR 15');
    press(/^Go to Class \(/);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'wizard' } });
    // The Fighter's skill, feature and gear picks would be cleared: the confirmation says so.
    expect(screen.getByText(/Change class to Wizard\?/)).toBeInTheDocument();
    press('Keep');
    expect(screen.getByLabelText('Class')).toHaveValue('fighter');
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'wizard' } });
    press('Change');
    press('Back to Review');
    expect(screen.getByTestId('quick-line-who')).toHaveTextContent(/Wizard/);
    expect(screen.getByTestId('quick-line-abilities')).toHaveTextContent('INT 17');
    expect(screen.getByTestId('quick-line-spells')).toHaveTextContent('3 cantrips');
  });
  it('a new background never leaves a class skill that it grants', () => {
    startQuick();
    reachReview('fighter', 'merchant');
    expect(screen.getByTestId('quick-line-skills')).toHaveTextContent('Acrobatics');
    press(/^Go to Background/);
    chooseBackground('sailor');
    press('Back to Review');
    // Sailor grants Acrobatics and Perception, so Acrobatics is not also a class pick: one class skill is left to the player.
    expect(screen.getByTestId('quick-line-skills')).toHaveTextContent('1 of 2 class skills chosen');
    expect(finishButton().disabled).toBe(true);
    expect(screen.getByRole('list', { name: 'To do' })).toHaveTextContent(/class skill/i);
  });
});

describe('Quick build: saved drafts', () => {
  it('resumes in Quick mode, on Review, with the full step list', () => {
    startQuick();
    reachReview('wizard', 'merchant');
    const draft = loadWizardDraft();
    expect(draft?.quick).toBe(true);
    expect(draft?.quickAppliedFor).toEqual({ classId: 'wizard', backgroundId: 'merchant', speciesId: 'halfling' });
    cleanup();
    startQuick();
    press('Resume');
    expect(screen.getByTestId('quick-summary')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Step progress' })).getByText(/^Skills/)).toBeInTheDocument();
    expect(finishButton().disabled).toBe(false);
  });
  it('a draft written before Quick build existed resumes step by step', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    expect(loadWizardDraft()?.quick).toBeUndefined();
    cleanup();
    startQuick();
    press('Resume');
    // The saved draft decides the mode, not the button that opened the wizard.
    expect(screen.queryByTestId('quick-summary')).toBeNull();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });
});
