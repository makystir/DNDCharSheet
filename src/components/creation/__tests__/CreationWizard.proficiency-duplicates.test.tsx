import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import { INSTRUMENT_NAMES } from '../../../logic/origin-feats';
import { toolProficiencyList } from '../../../logic/tool-proficiencies';
import { knownLanguages } from '../../../logic/languages';
import { chooseSpecies, completeFeatures, completeOriginSpells, pickClassSkills } from './wizard-test-helpers';

// Duplicate proficiency picks are prevented for every kind of pick (wizard audit Q2): a tool, language
// or spell another source already grants is disabled in the later picker with the source named, and a
// pick that an earlier change makes a duplicate is removed with a notice.
const NAMES: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
const back = () => fireEvent.click(screen.getByRole('button', { name: 'Back' }));
const select = (label: string | RegExp) => screen.getByLabelText(label) as HTMLSelectElement;
const pick = (label: string | RegExp, value: string) => fireEvent.change(select(label), { target: { value } });
const option = (label: string | RegExp, value: string) => [...select(label).options].find((o) => o.value === value);
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const [LUTE, FLUTE] = INSTRUMENT_NAMES;

function toBackground(classId: string) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
  next();
}

/** Entertainer (Musician feat, a Musical Instrument as its tool). */
function chooseEntertainer() {
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'entertainer' } });
  pick('Strength background increase', '2');
  pick('Dexterity background increase', '1');
}

function assignAbilities() {
  ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
}

describe('tools', () => {
  it('disables the background tool in the Musician picks and names the background', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toBackground('fighter');
    chooseEntertainer();
    pick('Tool proficiency choice', LUTE);
    const o = option('Musician pick 1 (background)', LUTE);
    expect(o?.disabled).toBe(true);
    expect(o?.textContent).toMatch(/already granted by your Entertainer background/);
    expect(option('Musician pick 1 (background)', FLUTE)?.disabled).toBe(false);
  });

  it('prevents the reverse order: a Musician pick first, then the same instrument as the background tool', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toBackground('fighter');
    chooseEntertainer();
    pick('Musician pick 1 (background)', FLUTE);
    const o = option('Tool proficiency choice', FLUTE);
    expect(o?.disabled).toBe(true);
    expect(o?.textContent).toMatch(/already granted by your Musician feat picks \(background\)/);
  });

  it('disables a Bard instrument the background already grants and builds the tool once', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toBackground('bard');
    chooseEntertainer();
    pick('Tool proficiency choice', LUTE);
    [INSTRUMENT_NAMES[2], INSTRUMENT_NAMES[3], INSTRUMENT_NAMES[4]].forEach((tool, i) => pick(`Musician pick ${i + 1} (background)`, tool));
    next();
    chooseSpecies('dwarf');
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    assignAbilities();
    next(); // Class Features
    const section = within(screen.getByTestId('features-bard.instruments'));
    const lute = section.getByRole('checkbox', { name: LUTE }) as HTMLInputElement;
    expect(lute.disabled).toBe(true);
    expect(section.getByText(/already granted by your Entertainer background/, { exact: false })).toBeInTheDocument();
    // A pick the Musician feat holds is disabled too.
    expect((section.getByRole('checkbox', { name: INSTRUMENT_NAMES[2] }) as HTMLInputElement).disabled).toBe(true);
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    const tools = toolProficiencyList(built).map((t) => t.toLowerCase());
    expect(new Set(tools).size).toBe(tools.length);
    expect(tools).toContain(LUTE.toLowerCase());
    expect(tools.length).toBe(7); // the background tool, three Musician picks and three Bard picks
  });
});

describe('languages', () => {
  it('disables the creation languages for the Rogue feature language and the reverse', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toBackground('rogue');
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'guard' } });
    pick('Strength background increase', '2');
    pick('Intelligence background increase', '1');
    pick('Tool proficiency choice', 'Dice Set');
    next();
    chooseSpecies('dwarf', ['Elvish', 'Halfling']);
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    assignAbilities();
    next(); // Class Features
    const elvish = box('Elvish (feature)');
    expect(elvish.disabled).toBe(true);
    expect(screen.getAllByText(/already granted by your two chosen languages/).length).toBeGreaterThan(0);
    fireEvent.click(box('Goblin (feature)'));
    back(); // Ability Scores
    back(); // Skills
    back(); // Species
    const goblin = box('Goblin');
    expect(goblin.disabled).toBe(true);
    expect(screen.getByText(/already granted by your class feature language picks/)).toBeInTheDocument();
    // Common is never offered.
    expect(screen.queryByRole('checkbox', { name: 'Common' })).toBeNull();
    next();
    next();
    next();
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    const known = knownLanguages(built);
    expect(new Set(known).size).toBe(known.length);
    expect(known).toEqual(expect.arrayContaining(['common', 'elvish', 'halfling', 'goblin', 'thieves-cant']));
  });
});

describe('spells', () => {
  /** Wizard, Guard, Human with a Versatile Magic Initiate (Wizard) feat and its picks. */
  function toVersatileInitiate() {
    toBackground('wizard');
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'guard' } });
    pick('Strength background increase', '2');
    pick('Intelligence background increase', '1');
    pick('Tool proficiency choice', 'Dice Set');
    next();
    chooseSpecies('human');
    pick('Versatile Origin feat', 'magic-initiate-wizard');
    completeOriginSpells('Versatile');
  }
  /** The first spell list on the Spells step is the class cantrips. */
  const classCantrips = () => within(screen.getAllByRole('list', { name: 'Spell choices' })[0]);
  const toSpellsStep = () => {
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    assignAbilities();
    for (let i = 0; i < 6 && !screen.queryByTestId('spells-cantrips-counter'); i++) next();
  };
  /** The cantrip names ticked in the Versatile Magic Initiate list. */
  const initiateCantrips = () =>
    within(within(screen.getByTestId('origin-feat-Versatile')).getAllByRole('list', { name: 'Spell choices' })[0])
      .getAllByRole('checkbox')
      .filter((b) => (b as HTMLInputElement).checked)
      .map((b) => (b.getAttribute('aria-label') ?? '').replace(/ \(.*$/, ''));

  it('disables a Magic Initiate cantrip in the class cantrip list and names the source', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toVersatileInitiate();
    const [held] = initiateCantrips();
    expect(held).toBeTruthy();
    toSpellsStep();
    const row = classCantrips().getByRole('checkbox', { name: new RegExp(`^${held}`) }) as HTMLInputElement;
    expect(row.disabled).toBe(true);
    expect(row.getAttribute('aria-label')).toMatch(/already granted by your Magic Initiate \(Wizard\) feat picks \(Versatile\)/);
  });

  it('prevents the reverse order: a class cantrip first, then the same cantrip for Magic Initiate', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toVersatileInitiate();
    const held = initiateCantrips();
    toSpellsStep();
    const free = classCantrips()
      .getAllByRole('checkbox')
      .find((b) => !(b as HTMLInputElement).disabled && !(b as HTMLInputElement).checked) as HTMLInputElement;
    const name = (free.getAttribute('aria-label') ?? '').replace(/ \(.*$/, '');
    expect(held).not.toContain(name);
    fireEvent.click(free);
    for (let i = 0; i < 10 && !screen.queryByTestId('origin-feat-Versatile'); i++) back();
    const list = within(within(screen.getByTestId('origin-feat-Versatile')).getAllByRole('list', { name: 'Spell choices' })[0]);
    const row = list.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;
    expect(row.disabled).toBe(true);
    expect(row.getAttribute('aria-label')).toMatch(/already granted by your Wizard spells/);
  });
});
describe('a later change makes a pick a duplicate', () => {
  it('removes a Versatile Skilled skill the new background grants, naming the background', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toBackground('fighter');
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'guard' } });
    pick('Strength background increase', '2');
    pick('Intelligence background increase', '1');
    pick('Tool proficiency choice', 'Dice Set');
    next();
    chooseSpecies('human');
    pick('Versatile Origin feat', 'skilled');
    pick('Skilled pick 1 (Versatile)', 'skill:arcana');
    pick('Skilled pick 2 (Versatile)', 'skill:nature');
    pick('Skilled pick 3 (Versatile)', 'skill:religion');
    back(); // Background
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'sage' } });
    const change = screen.queryByRole('button', { name: 'Change' });
    if (change) fireEvent.click(change);
    const notice = screen.getByTestId('wizard-removed-picks');
    expect(notice).toHaveTextContent(/Arcana was removed from your Skilled feat picks \(Versatile\) because your Sage background already grants it/);
  });
});
