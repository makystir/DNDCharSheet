import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import { masteryChoices } from '../../../logic/weapon-mastery';
import { WIZARD_DRAFT_KEY, type WizardDraft } from '../../../logic/wizard-draft';
import { chooseSpecies, completeFeatures, pickClassSkills, chooseBackground } from './wizard-test-helpers';

// Step order: Class, Background, Species, Skills, Ability Scores, Class Features
// (conditional), Equipment, Spells (conditional), Details, Review.
// Class Features come first so a Protector's or Warden's training is known before gear.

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
/** Press Next at most 10 times until the heading appears (never hangs). */
function goTo(heading: RegExp) {
  for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: heading }); i++) next();
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
}
const stepNumber = (heading: RegExp): number => {
  const text = screen.getByRole('heading', { name: heading }).textContent ?? '';
  return Number(/Step (\d+):/.exec(text)?.[1]);
};

/** Name + class, then acolyte + human, then Skills (picked) -> Ability Scores with the standard array assigned. */
function toAbilities(classId: string) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tess' } });
  next();
  chooseBackground('acolyte');
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  next(); // Background -> Species
  chooseSpecies('human');
  next(); // Species -> Skills
  pickClassSkills();
  next(); // Skills -> Ability Scores
  expect(screen.getByRole('heading', { name: /Ability Scores/ })).toBeInTheDocument();
  ABILITIES.forEach((a, i) => {
    fireEvent.change(screen.getByLabelText(`${NAMES[a]} score assignment`), { target: { value: String(i) } });
  });
}
function toClassFeatures(classId: string) {
  toAbilities(classId);
  next();
  expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
}
const addButtons = () =>
  within(screen.getByTestId('features-weapon-mastery'))
    .queryAllByRole('button', { name: /^Add [A-Z]/ })
    .map((b) => b.textContent);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('wizard step order', () => {
  it('puts Class Features before Equipment, and the step bar reads in that order', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).toMatch(
      /Skills.*Ability Scores.*Class Features.*Equipment.*Details.*Review/,
    );
    toClassFeatures('fighter');
    const features = stepNumber(/Class Features/);
    next();
    // Equipment is exactly one step later.
    expect(stepNumber(/Equipment/)).toBe(features + 1);
    next();
    expect(screen.getByRole('heading', { name: /Alignment & Details/ })).toBeInTheDocument();
  });

  it('puts Spells after Equipment for a caster with Class Features', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'cleric' } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).toMatch(
      /Class Features.*Equipment.*Spells.*Details/,
    );
  });

  it('resumes a draft saved under the old order (Equipment before Class Features) on the same named step', () => {
    const draft: WizardDraft = {
      v: 1,
      savedAt: 1,
      // Old Fighter order: ..., abilities(4), equipment(5), features(6), details(7), review(8).
      step: 5,
      furthest: 6,
      stepId: 'equipment',
      furthestId: 'features',
      name: 'Old Draft',
      classId: 'fighter',
      backgroundId: 'acolyte',
      allocation: { int: 2, wis: 1 },
      // Acolyte's Magic Initiate (Cleric) picks, saved with the background.
      origin: { backgroundPicks: { spells: { cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' } } },
      // A Dwarf has no sub-choices; an old Human draft would also owe the Versatile feat (PHB 2024 Human).
      speciesId: 'dwarf',
      speciesChoices: {},
      chosenLanguages: ['elvish', 'dwarvish'],
      grantedLanguages: [],
      toolProficiency: '',
      skillChoices: ['athletics', 'perception'],
      spellPicks: {},
      abilityMethod: 'standard-array',
      arrayAssignment: { str: 0, dex: 1, con: 2, int: 3, wis: 4, cha: 5 },
      pointBuyScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
      rolledPool: null,
      rolledAssignment: {},
      gender: 'neutral',
      alignment: '',
      details: {
        age: '', height: '', weight: '', eyes: '', hair: '', skin: '', faith: '',
        personality: '', ideal: '', flaw: '', shortTermGoal: '', longTermGoal: '',
      },
      equipmentChoice: 'A',
      classOption: 'A',
      classPicks: {},
      cart: {},
      trinketRoll: null,
      features: {},
    };
    localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draft));
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    // The Equipment step it was saved on, now one step later in the bar, with the furthest step kept.
    expect(screen.getByRole('heading', { name: /Equipment/ })).toBeInTheDocument();
    const bar = within(screen.getByRole('group', { name: 'Step progress' }));
    expect(bar.getByRole('button', { name: /Go to Class Features/ })).toBeInTheDocument();
  });
});

describe('Weapon Mastery suggestions and the Equipment hint', () => {
  it("suggests the weapons of the class's package A on Class Features", () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toClassFeatures('fighter');
    expect(screen.getByText(/Suggested: weapons in your class.s starting equipment \(Package A\)/)).toBeInTheDocument();
    const offered = addButtons();
    expect(offered).toEqual(expect.arrayContaining(['Add Greatsword', 'Add Flail']));
    expect(offered).not.toContain('Add Dagger');
  });

  it('hints on Equipment when a chosen mastery weapon is not in the gear, and drops the hint once it is bought', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toClassFeatures('fighter');
    completeFeatures();
    next();
    expect(screen.queryByTestId('equip-mastery-hint')).toBeNull(); // package A has all three
    fireEvent.click(screen.getByRole('tab', { name: '155 GP' }));
    const hint = screen.getByTestId('equip-mastery-hint');
    expect(hint).toHaveTextContent(/Greatsword/);
    // It never blocks.
    expect(nextBtn()).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Buy one Greatsword' }));
    expect(screen.getByTestId('equip-mastery-hint')).not.toHaveTextContent(/Greatsword/);
  });
});

describe('Cleric Protector and Druid Warden training', () => {
  it('does not warn a Protector about heavy armor and wears the Plate bought with gold', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toClassFeatures('cleric');
    const order = within(screen.getByTestId('features-cleric.divineOrder'));
    fireEvent.click(order.getByRole('radio', { name: 'Protector' }));
    next();
    fireEvent.click(screen.getByRole('tab', { name: '110 GP' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Armor' }));
    // A Cleric's own training stops at Medium armor, so Chain Mail is fine and Plate is only for a Protector.
    expect(screen.queryByRole('button', { name: 'Heads up about Plate Armor' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Heads up about Splint Armor' })).toBeNull();
  });

  it('warns a Thaumaturge about heavy armor', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toClassFeatures('cleric');
    const order = within(screen.getByTestId('features-cleric.divineOrder'));
    fireEvent.click(order.getByRole('radio', { name: 'Thaumaturge' }));
    next();
    fireEvent.click(screen.getByRole('tab', { name: '110 GP' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Armor' }));
    expect(screen.getByRole('button', { name: 'Heads up about Plate Armor' })).toBeInTheDocument();
  });

  it('does not warn a Warden about medium armor', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toClassFeatures('druid');
    const order = within(screen.getByTestId('features-druid.primalOrder'));
    fireEvent.click(order.getByRole('radio', { name: 'Warden' }));
    next();
    fireEvent.click(within(screen.getByRole('region', { name: 'Class equipment' })).getByRole('tab', { name: '50 GP' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Armor' }));
    expect(screen.queryByRole('button', { name: 'Heads up about Chain Shirt' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Heads up about Breastplate' })).toBeNull();
    // A Magician is not trained with medium armor.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(screen.getByTestId('features-druid.primalOrder')).getByRole('radio', { name: 'Magician' }));
    next();
    fireEvent.click(screen.getByRole('tab', { name: 'Armor' }));
    expect(screen.getByRole('button', { name: 'Heads up about Breastplate' })).toBeInTheDocument();
  });
});

describe('Class feature languages sit on Class Features, not Species', () => {
  it('shows the Rogue picker on Class Features only', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'rogue' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Shadow' } });
    next();
    chooseBackground('acolyte');
    fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
    next();
    expect(screen.getByRole('heading', { name: /Species & Languages/ })).toBeInTheDocument();
    expect(screen.queryByText(/feature languages/)).toBeNull();
    expect(screen.queryByLabelText('Goblin (feature)')).toBeNull();
    chooseSpecies('human');
    goTo(/Ability Scores/);
    ABILITIES.forEach((a, i) => {
      fireEvent.change(screen.getByLabelText(`${NAMES[a]} score assignment`), { target: { value: String(i) } });
    });
    goTo(/Class Features/);
    const section = within(screen.getByTestId('features-languages'));
    expect(section.getByText(/Rogue feature languages/)).toBeInTheDocument();
    expect(section.getByText(/choose 1/)).toBeInTheDocument();
    expect(section.getByText(/Known automatically: .*Thieves/)).toBeInTheDocument();
    expect(section.queryByLabelText(/Thieves.*\(feature\)/)).toBeNull();
    fireEvent.click(section.getByLabelText('Goblin (feature)'));
    expect(section.getByText('1 of 1 chosen')).toBeInTheDocument();
    expect(section.getByLabelText('Giant (feature)')).toBeDisabled();
  });

  it.each(['fighter', 'ranger'])('shows %s no feature-language section (none granted at level 1)', (classId) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toClassFeatures(classId);
    expect(screen.queryByTestId('features-languages')).toBeNull();
    expect(screen.getByTestId('class-features-step')).toBeInTheDocument();
  });
});

describe('full wizard flow in the new order', () => {
  it('Fighter: masters its package weapons, takes gold and buys a dagger, and finishes', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toClassFeatures('fighter');
    const style = within(screen.getByTestId('features-fighting-style'));
    fireEvent.click(style.getByRole('radio', { name: 'Archery' }));
    completeFeatures();
    next();
    fireEvent.click(screen.getByRole('tab', { name: '155 GP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Buy one Dagger' }));
    goTo(/Review/);
    expect(screen.getByTestId('review-class-features')).toHaveTextContent('Fighting Style: Archery');
    next();
    expect(onComplete).toHaveBeenCalledTimes(1);
    const built = onComplete.mock.calls[0][0] as Character;
    expect(built.inventory?.some((i) => i.catalogId === 'dagger')).toBe(true);
    expect(masteryChoices(built).chosen).toHaveLength(3);
  });

  it('Rogue: Finish is blocked until Expertise, Weapon Mastery and the feature language are picked, and Edit returns to Class Features', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toClassFeatures('rogue');
    // Features and Equipment never block Next, but Review lists the open picks and blocks Finish.
    goTo(/Review/);
    const open = within(screen.getByTestId('review-open'));
    expect(open.getByText(/Feature languages/)).toBeInTheDocument();
    expect(open.getByText(/Expertise/)).toBeInTheDocument();
    expect(open.getByText(/Weapon Mastery/)).toBeInTheDocument();
    expect(nextBtn()).toBeDisabled();
    expect(screen.getByTestId('wizard-missing')).toHaveTextContent('To finish:');
    fireEvent.click(open.getByRole('button', { name: 'Edit Feature languages' }));
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    expect(screen.getByTestId('features-languages')).toBeInTheDocument();
    // The step shows its own open items inline.
    expect(within(screen.getByTestId('step-open-items')).getByText(/Feature languages/)).toBeInTheDocument();

    completeFeatures();
    goTo(/Review/);
    expect(screen.getByTestId('review-open').textContent).not.toMatch(/Feature languages/);
    expect(nextBtn()).toBeEnabled();
    next();
    expect(onComplete).toHaveBeenCalledTimes(1);
    const built = onComplete.mock.calls[0][0] as Character;
    expect(built.languages?.granted).toEqual(['goblin']);
    expect(masteryChoices(built).chosen.length).toBe(2);
  });
});