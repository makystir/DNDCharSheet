import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import { chooseSpecies, completeFeatures, pickClassSkills, chooseBackground } from './wizard-test-helpers';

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
const select = (label: string | RegExp) => screen.getByLabelText(label) as HTMLSelectElement;
const pick = (label: string | RegExp, value: string) => fireEvent.change(select(label), { target: { value } });

/** Class and Background step, ability increases set for the background's three abilities (+2, +1). */
function toBackground(classId: string, backgroundId: string, abilities: [string, string]) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
  next();
  chooseBackground(backgroundId);
  fireEvent.change(screen.getByLabelText(`${NAMES[abilities[0]]} background increase`), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText(`${NAMES[abilities[1]]} background increase`), { target: { value: '1' } });
}

/** Species step with a species that needs nothing beyond its languages (a Dwarf). */
function toSpecies(classId: string, backgroundId: string, abilities: [string, string], toolChoice?: string) {
  toBackground(classId, backgroundId, abilities);
  if (toolChoice) pick('Tool proficiency choice', toolChoice);
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Background feat picks (FEAT-02, FEAT-06, FEAT-08)', () => {
  it('blocks Next until an Artisan has picked three Fast Crafting tools for Crafter', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies('fighter', 'artisan', ['dex', 'int'], "Smith's Tools");
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/pick 3 more Artisan's Tools for Crafter/);
    // The background's own tool cannot be picked again.
    const first = select('Crafter pick 1 (background)');
    expect([...first.options].find((o) => o.value === "Smith's Tools")?.disabled).toBe(true);
    pick('Crafter pick 1 (background)', "Mason's Tools");
    pick('Crafter pick 2 (background)', "Potter's Tools");
    expect(missing()).toHaveTextContent(/pick 1 more Artisan's Tools/);
    // A pick already made cannot be taken in another slot.
    expect([...select('Crafter pick 3 (background)').options].find((o) => o.value === "Mason's Tools")?.disabled).toBe(true);
    pick('Crafter pick 3 (background)', "Tinker's Tools");
    expect(nextBtn()).toBeEnabled();
  });

  it('asks an Entertainer for three Musical Instruments for Musician', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies('fighter', 'entertainer', ['dex', 'cha'], 'Lute');
    expect(missing()).toHaveTextContent(/pick 3 more Musical Instruments for Musician/);
    // The Lute from the background is not offered again.
    expect([...select('Musician pick 1 (background)').options].find((o) => o.value === 'Lute')?.disabled).toBe(true);
    pick('Musician pick 1 (background)', 'Drum');
    pick('Musician pick 2 (background)', 'Flute');
    pick('Musician pick 3 (background)', 'Horn');
    expect(nextBtn()).toBeEnabled();
  });

  it('asks a Scribe for three skills or tools for Skilled and never offers a skill already granted', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies('fighter', 'scribe', ['dex', 'int']);
    expect(missing()).toHaveTextContent(/pick 3 more skills or tools for Skilled/);
    const first = select('Skilled pick 1 (background)');
    const skill = (value: string) => [...first.options].find((o) => o.value === `skill:${value}`);
    // Scribe already has Investigation and Perception.
    expect(skill('investigation')?.disabled).toBe(true);
    expect(skill('perception')?.disabled).toBe(true);
    expect(skill('stealth')?.disabled).toBe(false);
    pick('Skilled pick 1 (background)', 'skill:stealth');
    pick('Skilled pick 2 (background)', 'skill:arcana');
    pick('Skilled pick 3 (background)', "tool:Thieves' Tools");
    expect(nextBtn()).toBeEnabled();
  });

  it('forgets the picks when the background changes', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSpecies('fighter', 'scribe', ['dex', 'int']);
    pick('Skilled pick 1 (background)', 'skill:stealth');
    // Switching background asks first, because the picks belong to the old feat.
    chooseBackground('acolyte');
    expect(screen.getByText(/This clears.*your background feat picks/)).toBeInTheDocument();
  });

  it('blocks Next until Magic Initiate has two cantrips, a level 1 spell and an ability (FEAT-05)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'acolyte' } });
    fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/pick 2 cleric cantrips, 1 level 1 cleric spell, the spellcasting ability for Magic Initiate \(Cleric\)/);
    pick('Magic Initiate (Cleric) spellcasting ability (background)', 'wis');
    const box = screen.getByTestId('origin-feat-background');
    const [cantrips, level1] = within(box).getAllByRole('list', { name: 'Spell choices' });
    fireEvent.click(within(cantrips).getAllByRole('checkbox')[0]);
    expect(nextBtn()).toBeDisabled();
    fireEvent.click(within(cantrips).getAllByRole('checkbox')[1]);
    // A third cantrip cannot be ticked once two are chosen.
    expect(within(cantrips).getAllByRole('checkbox')[2]).toBeDisabled();
    expect(missing()).toHaveTextContent(/pick 1 level 1 cleric spell/);
    fireEvent.click(within(level1).getAllByRole('checkbox')[0]);
    expect(nextBtn()).toBeEnabled();
  });
});
describe('Human Versatile (SPEC-02, FEAT-12)', () => {
  const toHuman = (backgroundId = 'acolyte', abilities: [string, string] = ['int', 'wis'], tool?: string) => {
    toBackground('fighter', backgroundId, abilities);
    if (tool) pick('Tool proficiency choice', tool);
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
    fireEvent.change(document.getElementById('wiz-species-size') as HTMLSelectElement, { target: { value: 'medium' } });
    pick('Skillful Skill', 'stealth');
    for (const language of ['Elvish', 'Dwarvish']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
  };

  it('blocks Next until a Versatile Origin feat is chosen', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toHuman();
    expect(nextBtn()).toBeDisabled();
    expect(missing()).toHaveTextContent(/choose your Versatile Origin feat/);
    pick('Versatile Origin feat', 'alert');
    expect(nextBtn()).toBeEnabled();
    // The feat's full text is shown.
    expect(screen.getByTestId('versatile-feat-effect')).toHaveTextContent(/swap results with one willing ally/);
  });

  it("cannot repeat the background's feat unless it is Repeatable (PHB 2024 L8364)", () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    // Guard gives Alert; Alert is not Repeatable.
    toHuman('guard', ['str', 'int'], 'Dice Set');
    const feats = select('Versatile Origin feat');
    expect([...feats.options].find((o) => o.value === 'alert')?.disabled).toBe(true);
    expect([...feats.options].find((o) => o.value === 'skilled')?.disabled).toBe(false);
  });

  it('allows Skilled twice (it is Repeatable) and asks for its picks, without repeating the background picks', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    chooseBackground('scribe');
    fireEvent.change(screen.getByLabelText('Dexterity background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '1' } });
    pick('Skilled pick 1 (background)', 'skill:stealth');
    pick('Skilled pick 2 (background)', 'skill:arcana');
    pick('Skilled pick 3 (background)', 'skill:history');
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
    fireEvent.change(document.getElementById('wiz-species-size') as HTMLSelectElement, { target: { value: 'medium' } });
    pick('Skillful Skill', 'religion');
    for (const language of ['Elvish', 'Dwarvish']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
    pick('Versatile Origin feat', 'skilled');
    expect(missing()).toHaveTextContent(/pick 3 more skills or tools for Skilled/);
    // Skills the background feat picked are taken, and so are the background's and the Skillful skill.
    const first = select('Skilled pick 1 (Versatile)');
    for (const taken of ['stealth', 'arcana', 'history', 'investigation', 'perception', 'religion']) {
      expect([...first.options].find((o) => o.value === `skill:${taken}`)?.disabled, taken).toBe(true);
    }
    pick('Skilled pick 1 (Versatile)', 'skill:nature');
    pick('Skilled pick 2 (Versatile)', 'skill:survival');
    pick('Skilled pick 3 (Versatile)', "tool:Thieves' Tools");
    expect(nextBtn()).toBeEnabled();
  });
});

describe('Human Versatile and background picks end to end', () => {
  it('writes the picks to the character: Skilled choices, Versatile feat, Tools row', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    chooseBackground('charlatan');
    fireEvent.change(screen.getByLabelText('Dexterity background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Constitution background increase'), { target: { value: '1' } });
    pick('Skilled pick 1 (background)', 'skill:stealth');
    pick('Skilled pick 2 (background)', "tool:Thieves' Tools");
    pick('Skilled pick 3 (background)', "tool:Smith's Tools");
    next();
    chooseSpecies('human');
    pick('Versatile Origin feat', 'musician');
    pick('Musician pick 1 (Versatile)', 'Lute');
    pick('Musician pick 2 (Versatile)', 'Drum');
    pick('Musician pick 3 (Versatile)', 'Flute');
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
    next(); // Class Features
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    const tools = within(screen.getByTestId('review-tools'));
    expect(tools.getByText(/Forgery Kit/)).toBeInTheDocument();
    expect(screen.getByTestId('review-tools')).toHaveTextContent(/Thieves' Tools.*Smith's Tools|Smith's Tools.*Thieves' Tools/);
    expect(screen.getByTestId('review-tools')).toHaveTextContent(/Lute, Drum, Flute/);
    expect(nextBtn()).toBeEnabled();
    next();
    const c = onComplete.mock.calls[0][0] as Character;
    const level0 = c.advancement?.feats?.find((f) => f.level === 0 && f.featId === 'skilled');
    expect(level0?.choices?.skills).toEqual(['deception', 'sleightOfHand', 'stealth']);
    expect(level0?.choices?.tools).toEqual(['Forgery Kit', "Thieves' Tools", "Smith's Tools"]);
    expect(c.species).toMatchObject({ id: 'human', versatileFeat: 'musician', versatileFeatChoices: { tools: ['Lute', 'Drum', 'Flute'] } });
    expect(c.backgroundSelection?.toolProficiency).toBe('Forgery Kit');
  });
});

describe('Magic Initiate and species spells end to end (FEAT-007)', () => {
  it('stores the Acolyte Magic Initiate picks and the High Elf cantrip swap on the character', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'acolyte' } });
    fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
    pick('Magic Initiate (Cleric) spellcasting ability (background)', 'wis');
    const box = screen.getByTestId('origin-feat-background');
    const [cantrips, level1] = within(box).getAllByRole('list', { name: 'Spell choices' });
    fireEvent.click(within(cantrips).getByRole('checkbox', { name: 'Guidance' }));
    fireEvent.click(within(cantrips).getByRole('checkbox', { name: 'Sacred Flame' }));
    fireEvent.click(within(level1).getByRole('checkbox', { name: 'Bless' }));
    next();
    chooseSpecies('elf');
    pick('Elven Lineage', 'highElf');
    pick('High Elf cantrip', 'fire-bolt');
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
    next(); // Class Features
    completeFeatures();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    expect(built.species).toMatchObject({ id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'fire-bolt' });
    const feat = built.advancement?.feats?.find((f) => f.featId === 'magic-initiate-cleric');
    expect(feat?.choices?.spells).toEqual({ cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' });
  });
});