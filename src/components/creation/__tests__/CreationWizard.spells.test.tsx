import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { CharacterPage } from '../../pages/CharacterPage';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { pendingSetupChoices } from '../../../logic/starting-choices';
import { knownSpellsByClass } from '../../../logic/known-spells';
import { STARTING_CHOICES } from '../../../logic/__tests__/starting-choices-golden';
import { chooseSpecies, completeFeatures, chooseBackground } from './wizard-test-helpers';

// Set by a test that finishes the wizard: next() then makes the Class Features picks
// (Finish is blocked until they are made) instead of stepping over the step.
let completeFeaturePicks = false;
afterEach(() => {
  cleanup();
  completeFeaturePicks = false;
});

const NAMES: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

function next() {
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  // The Class Features step never blocks Next: step over it (making its picks when the test finishes).
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    if (completeFeaturePicks) completeFeatures();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
}

/** Name + class, then Origin (acolyte + human), landing on the Skills step. */
function toSkills(classId: string) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tester' } });
  next();
  chooseBackground('acolyte');
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  next(); // Background -> Species
  chooseSpecies('human');
  next();
}

/** From Skills: pick `skills` class skills (0 = none), then assign the standard array. */
function toAfterAbilities(skills: number) {
  if (skills > 0) pickAll(screen.getByRole('group', { name: /Choose \d+ class skill/ }), skills);
  next();
  ABILITIES.forEach((ability, i) => {
    fireEvent.change(screen.getByLabelText(`${NAMES[ability]} score assignment`), {
      target: { value: String(i) },
    });
  });
  next(); // Ability Scores -> Equipment (the default package is enough)
  // The Acolyte background's Holy Symbol is a package pick (FEAT-006); take the first one.
  for (const holySymbol of screen.queryAllByLabelText('Choose Holy Symbol')) {
    fireEvent.change(holySymbol, { target: { value: 'Holy Symbol (Amulet)' } });
  }
  next(); // Equipment -> (Class Features, stepped over) -> Spells or Details
}

/** Clicks up to limit enabled, unchecked checkboxes in the group (the cap stops it sooner). */
function pickAll(group: HTMLElement, limit = Infinity) {
  let clicked = 0;
  for (const box of within(group).getAllByRole('checkbox') as HTMLInputElement[]) {
    if (clicked < limit && !box.disabled && !box.checked) {
      fireEvent.click(box);
      clicked++;
    }
  }
  expect(clicked).toBeGreaterThan(0);
}

const group = (name: RegExp) => screen.getByRole('group', { name });
const checkedCount = (g: HTMLElement) =>
  (within(g).getAllByRole('checkbox') as HTMLInputElement[]).filter((b) => b.checked && !b.disabled).length;

const CASTERS = STARTING_CHOICES.filter((r) => r.spells !== null);
const NON_CASTERS = STARTING_CHOICES.filter((r) => r.spells === null);

describe('CreationWizard Spells step', () => {
  it.each(NON_CASTERS.map((r) => [r.classId] as const))('%s never sees a Spells step', (classId) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).not.toMatch(/Spells/);
    toSkills(classId);
    toAfterAbilities(0);
    expect(screen.getByRole('heading', { name: /Alignment & Details/ })).toBeInTheDocument();
  });

  it.each(CASTERS.map((r) => [r.classId, r] as const))('%s: step appears, caps hold, picks land in byClass', (classId, row) => {
    const onComplete = vi.fn();
    completeFeaturePicks = true;
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).toMatch(
      /Ability Scores.*Spells.*Details/,
    );
    toSkills(classId);
    toAfterAbilities(9); // every class skill the class allows (the cap stops it)
    // Step 7, or 8 when the class has a Class Features step before it.
    expect(screen.getByRole('heading', { name: /Step [78]: Spells/ })).toBeInTheDocument();
    expect(screen.getByText(/Casters prepare a list of spells\./)).toBeInTheDocument();
    expect(screen.getByText(/You can change your prepared spells after a Long Rest/)).toBeInTheDocument();
    expect(screen.queryByText(/memoriz/i)).toBeNull();
    const spells = row.spells!;

    if (spells.cantrips > 0) {
      expect(screen.getByTestId('spells-cantrips-counter')).toHaveTextContent(`0 of ${spells.cantrips} chosen`);
      const g = group(/cantrips: choose/);
      pickAll(g);
      expect(checkedCount(g)).toBe(spells.cantrips);
      expect(screen.getByTestId('spells-cantrips-counter')).toHaveTextContent(
        `${spells.cantrips} of ${spells.cantrips} chosen`,
      );
      // At the cap every unchecked pick is disabled.
      const unchecked = (within(g).getAllByRole('checkbox') as HTMLInputElement[]).filter((b) => !b.checked);
      expect(unchecked.length).toBeGreaterThan(0);
      expect(unchecked.every((b) => b.disabled)).toBe(true);
    } else {
      expect(screen.queryByRole('group', { name: /cantrips: choose/ })).toBeNull();
    }

    if (spells.spellbook !== null) {
      expect(screen.getByTestId('spells-spellbook-counter')).toHaveTextContent(`0 of ${spells.spellbook} chosen`);
      pickAll(group(/Spellbook: choose/));
      expect(screen.getByTestId('spells-spellbook-counter')).toHaveTextContent(
        `${spells.spellbook} of ${spells.spellbook} chosen`,
      );
    }
    pickAll(group(/Prepared spells: choose/));
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent(
      `${spells.prepared} of ${spells.prepared} chosen`,
    );

    next(); // Details
    next(); // Review
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const stored = (onComplete.mock.calls[0][0] as Character).spellcasting?.byClass?.[classId as ClassId];
    expect(stored?.cantrips?.length ?? 0).toBe(spells.cantrips);
    expect(stored?.prepared).toHaveLength(spells.prepared);
    if (spells.spellbook !== null) {
      expect(stored?.spellbook).toHaveLength(spells.spellbook);
      expect(stored?.prepared?.every((id) => stored.spellbook?.includes(id))).toBe(true);
    }
    expect(Object.keys((onComplete.mock.calls[0][0] as Character).spellcasting ?? {})).toEqual(['byClass']);
  });

  it('a Wizard prepares only from the spellbook', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    expect(screen.getByText(/Choose your spellbook spells first/)).toBeInTheDocument();
    const book = group(/Spellbook: choose/);
    const first = within(book).getAllByRole('checkbox')[0] as HTMLInputElement;
    fireEvent.click(first);
    const prepared = group(/Prepared spells: choose/);
    expect(within(prepared).getAllByRole('checkbox')).toHaveLength(1);
    // Removing it from the book also unprepares it.
    fireEvent.click(within(prepared).getAllByRole('checkbox')[0]);
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent('1 of 4');
    fireEvent.click(first);
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent('0 of 4');
  });

  it('shows school, casting time and tags per row and never blocks Next', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('cleric');
    toAfterAbilities(0);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.getAllByText(/You can finish this later: the Overview will remind you/).length).toBeGreaterThan(0);
    const g = group(/cantrips: choose/);
    expect(within(g).getAllByText(/Action|Bonus Action|Reaction/).length).toBeGreaterThan(0);
    expect(within(g).getAllByRole('button', { name: /Details for/ }).length).toBeGreaterThan(0);
  });

  it('a Pact of the Tome Warlock must pick 3 cantrips and 2 rituals, stored as pactTome (PHB 2024 p.156)', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    // Class Features step is stepped over by next(); go back to choose the pact there.
    fireEvent.click(screen.getByRole('button', { name: 'Back' })); // Equipment
    fireEvent.click(screen.getByRole('button', { name: 'Back' })); // Class Features
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    const invocations = screen.getByTestId('features-warlock.invocations');
    fireEvent.click(within(invocations).getByRole('checkbox', { name: 'Pact of the Tome' }));
    expect(screen.getByText(/choose your three Book of Shadows cantrips/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Equipment
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Spells
    expect(screen.getByRole('heading', { name: /Step \d: Spells/ })).toBeInTheDocument();
    expect(screen.getByTestId('spells-tome-cantrips-counter')).toHaveTextContent('0 of 3 chosen');
    expect(screen.getByTestId('spells-tome-rituals-counter')).toHaveTextContent('0 of 2 chosen');
    expect(screen.getAllByText(/Required: you cannot finish until you choose these/).length).toBe(2);
    // Only Ritual-tagged level 1 spells are offered for the book's rituals.
    for (const box of within(group(/Book of Shadows rituals/)).getAllByRole('checkbox')) {
      expect(within(box.closest('li')!).getByText('Ritual')).toBeInTheDocument();
    }
    pickAll(group(/Warlock cantrips: choose/));
    pickAll(group(/Prepared spells: choose/));
    pickAll(within(group(/Book of Shadows cantrips/)).getByRole('list', { name: 'Spell choices' }), 3);
    pickAll(group(/Book of Shadows rituals/), 2);
    expect(screen.getByTestId('spells-tome-cantrips-counter')).toHaveTextContent('3 of 3 chosen');
    expect(screen.getByTestId('spells-tome-rituals-counter')).toHaveTextContent('2 of 2 chosen');
    next(); // Details
    next(); // Review
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const done = onComplete.mock.calls[0][0] as Character;
    expect(done.spellcasting?.pactTome?.cantrips).toHaveLength(3);
    expect(done.spellcasting?.pactTome?.rituals).toHaveLength(2);
    // Warlock spells include the book's, and the Warlock's own picks never count them.
    const warlock = knownSpellsByClass(done)[0];
    for (const id of done.spellcasting!.pactTome!.cantrips) expect(warlock.cantrips).toContain(id);
    for (const id of done.spellcasting!.pactTome!.rituals) expect(warlock.prepared).toContain(id);
    expect(done.spellcasting?.byClass?.warlock?.prepared).toHaveLength(2);
  });

  it('blocks Finish for a Pact of the Tome Warlock until the book is filled', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(screen.getByTestId('features-warlock.invocations')).getByRole('checkbox', { name: 'Pact of the Tome' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    next(); // Details
    next(); // Review
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    expect(screen.getAllByText(/Book of Shadows/).length).toBeGreaterThan(0);
  });

  it('a Pact of the Chain Warlock has Find Familiar always prepared', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(screen.getByTestId('features-warlock.invocations')).getByRole('checkbox', { name: 'Pact of the Chain' }));
    expect(screen.getByText(/Manage your familiar on the Companions page/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Always prepared \(from class features, not counted\)/)).toHaveTextContent(/Find Familiar/);
  });
  it.each([
    ['bard', 'Dancing Lights', 'Charm Person'],
    ['cleric', 'Guidance', 'Bless'],
    ['druid', 'Druidcraft', 'Animal Friendship'],
    ['sorcerer', 'Light', 'Burning Hands'],
    ['warlock', 'Eldritch Blast', 'Hex'],
  ])('%s: Recommended tags mark the PHB suggestions in the cantrip and prepared pickers', (classId, cantrip, spell) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills(classId);
    toAfterAbilities(0);
    expect(screen.getByText(/The Player's Handbook recommends some spells for a new/)).toBeInTheDocument();
    const rowOf = (g: HTMLElement, name: string) => within(g).getByRole('checkbox', { name: new RegExp(`^${name}`) }).closest('li')!;
    expect(within(rowOf(group(/cantrips: choose/), cantrip)).getByText('Recommended')).toBeInTheDocument();
    expect(within(rowOf(group(/Prepared spells: choose/), spell)).getByText('Recommended')).toBeInTheDocument();
    // Only the book's picks are tagged: a few, not the whole list.
    const tagged = within(group(/Prepared spells: choose/)).getAllByText('Recommended');
    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.length).toBeLessThanOrEqual(4);
  });

  it.each([
    ['paladin', 'Heroism'],
    ['ranger', 'Ensnaring Strike'],
  ])('%s: Recommended tags mark the PHB suggestions in the prepared picker', (classId, spell) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills(classId);
    toAfterAbilities(0);
    const row = within(group(/Prepared spells: choose/)).getByRole('checkbox', { name: new RegExp(`^${spell}`) }).closest('li')!;
    expect(within(row).getByText('Recommended')).toBeInTheDocument();
    expect(within(group(/Prepared spells: choose/)).getAllByText('Recommended')).toHaveLength(2);
  });

  it('a Wizard sees the recommended cantrips and spellbook spells tagged', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    expect(within(group(/cantrips: choose/)).getAllByText('Recommended')).toHaveLength(3);
    expect(within(group(/Spellbook: choose/)).getAllByText('Recommended')).toHaveLength(6);
  });

  it('goes Back from Spells to Equipment', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: /Equipment/ })).toBeInTheDocument();
  });
});

describe('CreationWizard Review step', () => {
  function toReview(classId: string, skills: number, pickSpells: boolean, finishable = false) {
    const onComplete = vi.fn();
    completeFeaturePicks = finishable;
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
    expect(open).toHaveTextContent(/cantrips: 0 of 3/);
    expect(open).toHaveTextContent(/spellbook spells: 0 of 6/);
    expect(open).toHaveTextContent(/prepared spells: 0 of 4/);
    expect(open).toHaveTextContent(/Class skills: pick 1 more class skill/);
    // A missing class skill blocks Finish; the spell gaps are warnings only.
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    expect(screen.getByTestId('wizard-missing')).toHaveTextContent('pick 1 more class skill');
    expect(within(screen.getByTestId('review-warnings')).getByText(/cantrips: 0 of 3/)).toBeInTheDocument();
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
    fireEvent.click(within(screen.getByTestId('review-open')).getByRole('button', { name: 'Edit cantrips' }));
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
