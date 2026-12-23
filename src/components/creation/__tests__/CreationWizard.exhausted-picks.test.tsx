import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { SkillsStep } from '../SkillsStep';
import { ABILITIES } from '../../../types/character';
import type { Character, FeatSelection, SkillId } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { applyBackground } from '../../../logic/backgrounds';
import { getClass } from '../../../data/classes';
import { MUSICAL_INSTRUMENTS } from '../../../data/class-options';
import { INSTRUMENT_NAMES } from '../../../logic/origin-feats';
import { effectiveSkillTraining } from '../../../logic/skills';
import { toolProficiencyList } from '../../../logic/tool-proficiencies';
import { pickOptions } from '../../../logic/proficiency-granted';
import { ChoiceGroupPicker } from '../../pages/advancement/ClassChoicesPending';
import { ExpertisePending } from '../../pages/advancement/ExpertisePending';
import { FeatureLanguagesSection } from '../../pages/advancement/LanguagePicksPending';
import { choiceStatus } from '../../../logic/class-choices';
import { LANGUAGES } from '../../../logic/languages';
import { chooseSpecies, completeFeatures, pickClassSkills } from './wizard-test-helpers';

// Exhausted pick lists (house rule "Replacement proficiency when a list is exhausted", on by default; the PHB 2024
// is silent, the 2014 PHB had the rule). The user's report: a Ranger whose background, Skillful and Versatile Skilled
// picks held 6 of the 8 Ranger skills could pick only 2 of 3 class skills, and Finish stayed blocked.

const NAMES: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const nextBtn = () => screen.getByRole('button', { name: /^(Next|Finish)$/ });
const next = () => fireEvent.click(nextBtn());
const pick = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label) as HTMLSelectElement, { target: { value } });
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** Ranger, Farmer (Animal Handling, Nature), Human Skillful Stealth, Versatile Skilled Athletics, Insight, Investigation. */
function toRangerSkills() {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'ranger' } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
  next();
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'farmer' } });
  pick('Strength background increase', '2');
  pick('Wisdom background increase', '1');
  next();
  fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
  fireEvent.change(document.getElementById('wiz-species-size') as HTMLSelectElement, { target: { value: 'medium' } });
  pick('Skillful Skill', 'stealth');
  for (const language of ['Elvish', 'Dwarvish']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
  pick('Versatile Origin feat', 'skilled');
  ['athletics', 'insight', 'investigation'].forEach((skill, i) => pick(`Skilled pick ${i + 1} (Versatile)`, `skill:${skill}`));
  next(); // Skills
}

describe('Ranger whose class skill list is used up (the reported case)', () => {
  it('shows 2 class options plus replacements; one replacement makes 3 of 3 and Finish works', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toRangerSkills();
    expect(screen.getByTestId('skills-counter')).toHaveTextContent('0 of 3 chosen');
    expect(screen.getByTestId('skills-pool-note')).toHaveTextContent(/can be any skill/);
    for (const name of ['Animal Handling', 'Athletics', 'Insight', 'Investigation', 'Nature', 'Stealth']) expect(box(name).disabled, name).toBe(true);
    expect(box('Perception').disabled).toBe(false);
    expect(box('Survival').disabled).toBe(false);
    // A replacement opens only once both free Ranger skills are picked.
    expect(box('Any skill instead: Arcana').disabled).toBe(true);
    expect(screen.getByTestId('skill-replacement-arcana')).toHaveTextContent('Any skill instead: Arcana');
    expect(screen.getByTestId('skill-replacement-arcana')).toHaveAttribute('title', 'Your Ranger list has no unused skill left.');
    expect(screen.queryByRole('checkbox', { name: 'Any skill instead: Stealth' })).toBeNull(); // held: never offered
    fireEvent.click(box('Perception'));
    fireEvent.click(box('Survival'));
    expect(box('Any skill instead: Arcana').disabled).toBe(false);
    fireEvent.click(box('Any skill instead: Arcana'));
    expect(screen.getByTestId('skills-counter')).toHaveTextContent('3 of 3 chosen');
    expect(box('Any skill instead: History').disabled).toBe(true); // only one replacement is owed
    next(); // Ability Scores
    ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) {
      completeFeatures();
      next();
    }
    expect(screen.getByRole('heading', { name: /Review/ })).toBeInTheDocument();
    expect(nextBtn()).toBeEnabled();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    expect(new Set(built.classes?.[0]?.skillChoices)).toEqual(new Set(['perception', 'survival', 'arcana']));
    for (const skill of ['perception', 'survival', 'arcana'] as SkillId[]) expect(effectiveSkillTraining(built, skill).proficient, skill).toBe(true);
  });
});

describe('SkillsStep with the house rule off', () => {
  it('lowers the requirement to what can be picked, with a note, and offers no replacement', () => {
    const base: Character = { ...createCharacter('Pip'), level: 1, classes: [{ id: 'ranger', level: 1 }] } as Character;
    const c = applyBackground(
      {
        ...base,
        species: { id: 'human', skillfulSkill: 'stealth', versatileFeat: 'skilled', versatileFeatChoices: { skills: ['athletics', 'insight', 'investigation'], tools: [] } } as never,
        houseRules: { replacementProficiency: false },
      },
      'farmer',
      { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'wis', amount: 1 }], equipmentChoice: 'A' },
      1,
    );
    const pool = pickOptions(c, 'skill', getClass('ranger')!.skillChoices.from as string[], 3, ['class-skills:ranger']);
    const onChange = vi.fn();
    render(
      <SkillsStep
        classId="ranger"
        backgroundId="farmer"
        speciesId="human"
        speciesChoices={{ skillfulSkill: 'stealth' }}
        originSkills={['athletics', 'insight', 'investigation']}
        chosen={['perception', 'survival']}
        onChange={onChange}
        pool={pool}
      />,
    );
    expect(screen.getByTestId('skills-counter')).toHaveTextContent('2 of 2 chosen');
    expect(screen.getByTestId('skills-pool-note')).toHaveTextContent(/lowered/);
    expect(screen.queryByRole('checkbox', { name: /^Any (skill|tool|language) instead:/ })).toBeNull();
  });
});

describe('tools', () => {
  it('Entertainer Bard with Musician and Versatile Skilled instruments: the 3 free instruments complete the Bard picks', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'bard' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'entertainer' } });
    pick('Strength background increase', '2');
    pick('Dexterity background increase', '1');
    pick('Tool proficiency choice', INSTRUMENT_NAMES[0]);
    [1, 2, 3].forEach((n, i) => pick(`Musician pick ${i + 1} (background)`, INSTRUMENT_NAMES[n]));
    next();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'human' } });
    fireEvent.change(document.getElementById('wiz-species-size') as HTMLSelectElement, { target: { value: 'medium' } });
    pick('Skillful Skill', 'stealth');
    for (const language of ['Elvish', 'Dwarvish']) fireEvent.click(screen.getByRole('checkbox', { name: language }));
    pick('Versatile Origin feat', 'skilled');
    [4, 5, 6].forEach((n, i) => pick(`Skilled pick ${i + 1} (Versatile)`, `tool:${INSTRUMENT_NAMES[n]}`));
    next(); // Skills
    pickClassSkills();
    next(); // Ability Scores
    ABILITIES.forEach((a, i) => pick(`${NAMES[a]} score assignment`, String(i)));
    next(); // Class Features
    const section = within(screen.getByTestId('features-bard.instruments'));
    const free = section.getAllByRole('checkbox').filter((b) => !(b as HTMLInputElement).disabled);
    expect(free).toHaveLength(3); // exactly the 3 instruments nobody holds
    expect(section.queryAllByRole('checkbox', { name: /^Any (skill|tool|language) instead:/ })).toHaveLength(0);
    completeFeatures();
    expect(section.getByText('3 of 3 chosen')).toBeInTheDocument();
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: /Review/ }); i++) next();
    next(); // Finish
    const built = onComplete.mock.calls[0][0] as Character;
    const tools = toolProficiencyList(built).map((t) => t.toLowerCase());
    expect(new Set(tools).size).toBe(tools.length);
    expect(tools.filter((t) => INSTRUMENT_NAMES.map((n) => n.toLowerCase()).includes(t))).toHaveLength(10);
  });

  it('a Bard whose instruments are all held picks Artisan\'s Tools as labelled replacements', () => {
    const every = MUSICAL_INSTRUMENTS.map((t) => t.name);
    const feat = (level: number, tools: string[]): FeatSelection => ({ featId: 'skilled', level, choices: { skills: [], tools } }) as FeatSelection;
    let c: Character = {
      ...createCharacter('Pip'),
      level: 8,
      classes: [{ id: 'bard', level: 8 }],
      advancement: { feats: [feat(4, every.slice(0, 5)), feat(8, every.slice(5))] } as never,
    } as Character;
    const onChange = vi.fn((next: Character) => {
      c = next;
    });
    const status = () => choiceStatus(c).find((s) => s.key === 'bard.instruments')!;
    const { rerender } = render(<ChoiceGroupPicker character={c} onChange={onChange} status={status()} />);
    expect(screen.getByRole('note')).toHaveTextContent(/can be any tool/);
    expect(box('Lute').disabled).toBe(true);
    for (const name of ["Smith's Tools", "Mason's Tools", "Potter's Tools"]) {
      fireEvent.click(box(`Any tool instead: ${name}`));
      rerender(<ChoiceGroupPicker character={c} onChange={onChange} status={status()} />);
    }
    expect(status()).toMatchObject({ owed: 3, chosen: 3, remaining: 0 });
    expect(screen.getByText("Any tool instead: Smith's Tools")).toBeInTheDocument();
    expect(toolProficiencyList(c)).toContain("Smith's Tools");
  });
});

describe('languages and Expertise', () => {
  it('a feature language with no standard language left is not owed, and the note says why', () => {
    const c: Character = { ...createCharacter('Pip'), level: 1, classes: [{ id: 'rogue', level: 1 }], languages: { chosen: [...LANGUAGES], granted: [] } } as Character;
    render(<FeatureLanguagesSection character={c} onChange={vi.fn()} />);
    expect(screen.getByTestId('class-choice-languages')).toHaveTextContent('0 of 0 chosen');
    expect(screen.getByTestId('language-picks-note')).toHaveTextContent(/lowered/);
  });

  it('Expertise with too few proficient skills lowers the requirement with a note', () => {
    // Fighter 1 (two skills) then Rogue 6 (one multiclass skill): three proficient skills, all with Expertise, but the
    // Rogue grants four Expertise picks. The fourth cannot be made.
    const c: Character = {
      ...createCharacter('Pip'),
      level: 7,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }, { id: 'rogue', level: 6, skillChoices: ['stealth'] }],
      skills: { athletics: { proficient: false, expertise: true }, perception: { proficient: false, expertise: true }, stealth: { proficient: false, expertise: true } },
    } as unknown as Character;
    render(<ExpertisePending character={c} onChange={vi.fn()} />);
    expect(screen.queryByTestId('pending-expertise')).toBeNull();
    expect(screen.getByTestId('pending-expertise-note')).toHaveTextContent(/Expertise needs proficiency/);
  });
});

describe('backward compatibility', () => {
  it('a Fighter with free class skills sees no replacements or note (unchanged behaviour)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Pip' } });
    next();
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'farmer' } });
    pick('Strength background increase', '2');
    pick('Wisdom background increase', '1');
    next();
    chooseSpecies('dwarf');
    next();
    expect(screen.getByTestId('skills-counter')).toHaveTextContent('0 of 2 chosen');
    expect(screen.queryByTestId('skills-pool-note')).toBeNull();
    expect(screen.queryAllByRole('checkbox', { name: /^Any (skill|tool|language) instead:/ })).toHaveLength(0);
  });
});
