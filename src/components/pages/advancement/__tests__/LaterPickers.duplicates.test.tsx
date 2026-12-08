import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import type { Character, FeatSelection } from '../../../../types/character';
import { createCharacter } from '../../../../storage/character-store';
import { getFeat } from '../../../../data/feats';
import { ARTISANS_TOOLS } from '../../../../data/class-options';
import { applyBackground } from '../../../../logic/backgrounds';
import { applyFeat, effectiveAbilityScores } from '../../../../logic/feats';
import { FeatAllocationDialog } from '../../../shared/FeatAllocationDialog';
import { FeatPicker } from '../../../shared/FeatPicker';
import { ExpertisePending } from '../ExpertisePending';
import { MulticlassPicksPending } from '../ClassChoicesPending';
import { RetrainingCard } from '../RetrainingCard';
import { DuplicateFlagsNote } from '../DuplicateFlagsNote';

// Every later picker shows what another source already grants, disabled, with the source in words.
afterEach(cleanup);

const noop = () => undefined;
const ts = 1;

function build(classId: string, backgroundId: string, over: Partial<Character> = {}): Character {
  const base: Character = { ...createCharacter('Pip'), level: 4, classes: [{ id: classId as never, level: 4 }], species: { id: 'dwarf' } as never, ...over };
  return applyBackground(base, backgroundId as never, { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'con', amount: 1 }], equipmentChoice: 'A' }, ts);
}

const dialog = (character: Character, featId: string) => (
  <FeatAllocationDialog
    effectiveBefore={effectiveAbilityScores(character)}
    feat={getFeat(featId)!}
    slotLevel={4}
    character={character}
    onConfirm={noop as (s: FeatSelection) => void}
    onCancel={noop}
  />
);

describe('feat allocation dialog', () => {
  it('disables a Skilled skill the background grants and a tool another feat grants, naming the source', () => {
    const c = applyFeat(build('fighter', 'soldier'), { featId: 'crafter', level: 4, choices: { tools: [ARTISANS_TOOLS[0].name, ARTISANS_TOOLS[1].name, ARTISANS_TOOLS[2].name] } }, ts);
    render(dialog({ ...c, level: 8 }, 'skilled'));
    const picker = screen.getByLabelText('Skill or tool 1') as HTMLSelectElement;
    const athletics = [...picker.options].find((o) => o.value === 'skill:athletics');
    expect(athletics?.disabled).toBe(true);
    expect(athletics?.textContent).toMatch(/already granted by your Soldier background/);
    const tool = [...picker.options].find((o) => o.value === `tool:${ARTISANS_TOOLS[0].name}`);
    expect(tool?.disabled).toBe(true);
    expect(tool?.textContent).toMatch(/already granted by your Crafter feat/);
    expect([...picker.options].find((o) => o.value === 'skill:arcana')?.disabled).toBe(false);
  });

  it('disables a Musician instrument that a Monk pick already grants', () => {
    const smith = ARTISANS_TOOLS.find((t) => t.name === "Smith's Tools")!;
    const c = build('monk', 'soldier', { classChoices: { 'monk.tool': [smith.id] } });
    render(dialog(c, 'crafter'));
    const option = [...(screen.getByLabelText('Tool 1') as HTMLSelectElement).options].find((o) => o.value === smith.name);
    expect(option?.disabled).toBe(true);
    expect(option?.textContent).toMatch(/already granted by your Monk tool pick/);
  });

  it('lists a skill that already has Expertise as disabled, with the feat that gave it', () => {
    const c = applyFeat(build('fighter', 'soldier'), { featId: 'skill-expert', level: 4, choices: { skills: ['arcana'], expertise: ['arcana'] } }, ts);
    render(dialog({ ...c, level: 8 }, 'boon-of-skill'));
    const option = [...(screen.getByLabelText('Expertise 1') as HTMLSelectElement).options].find((o) => o.value === 'arcana');
    expect(option?.disabled).toBe(true);
    expect(option?.textContent).toMatch(/already granted by your Skill Expert feat/);
  });
});

describe('feat picker', () => {
  it('shows a non-repeatable feat as taken, naming where it came from, and keeps Skilled available', () => {
    const c = applyFeat(build('fighter', 'soldier'), { featId: 'alert', level: 4 }, ts);
    render(<FeatPicker character={c} slotLevel={8} onSelect={noop} onClose={noop} />);
    const alert = screen.getByRole('button', { name: /^Alert/ });
    expect(alert.getAttribute('aria-disabled')).toBe('true');
    expect(within(alert).getByText(/Already taken \(not repeatable\): your level 4 feat/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Skilled/ }).getAttribute('aria-disabled')).toBeNull();
  });
});

describe('Expertise picker', () => {
  it('disables a skill whose Expertise a feat already grants, with the source', () => {
    const c = applyFeat(build('rogue', 'soldier'), { featId: 'skill-expert', level: 4, choices: { skills: ['arcana'], expertise: ['arcana'] } }, ts);
    render(<ExpertisePending character={c} onChange={noop} />);
    const box = screen.getByRole('checkbox', { name: /Arcana/ }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(screen.getByText(/already granted by your Skill Expert feat/)).toBeInTheDocument();
    expect((screen.getByRole('checkbox', { name: /^Athletics/ }) as HTMLInputElement).disabled).toBe(false);
  });
});

describe('multiclass proficiency picks', () => {
  it('disables a Rogue multiclass skill that the background grants, with the source', () => {
    const c = build('fighter', 'soldier', { classes: [{ id: 'fighter', level: 3 }, { id: 'rogue', level: 1 }] });
    render(<MulticlassPicksPending character={c} onChange={noop} />);
    const athletics = screen.getByRole('checkbox', { name: /Athletics/ }) as HTMLInputElement;
    expect(athletics.disabled).toBe(true);
    expect(athletics.closest('label')?.textContent).toMatch(/already granted by your Soldier background/);
    expect((screen.getByRole('checkbox', { name: /Stealth/ }) as HTMLInputElement).disabled).toBe(false);
  });
});

describe('retraining', () => {
  it('lists a skill another source grants as disabled, with the source', () => {
    const c = build('fighter', 'soldier', { houseRules: { retraining: true } as never, classes: [{ id: 'fighter', level: 4, skillChoices: ['acrobatics', 'history'] }] });
    render(<RetrainingCard character={c} onChange={noop} now={() => ts} />);
    const select = screen.getByLabelText('Replace Acrobatics with') as HTMLSelectElement;
    const athletics = [...select.options].find((o) => o.value === 'athletics');
    expect(athletics?.disabled).toBe(true);
    expect(athletics?.textContent).toMatch(/already granted by your Soldier background/);
  });
});

describe('duplicate flags', () => {
  it('shows a notice for an existing duplicate and nothing for a clean character', () => {
    const dup = build('fighter', 'soldier', { classes: [{ id: 'fighter', level: 4, skillChoices: ['athletics', 'history'] }] });
    const { unmount } = render(<DuplicateFlagsNote character={dup} />);
    expect(screen.getByTestId('duplicate-flag-skill').textContent).toMatch(/Athletics is picked in your Fighter skill picks/);
    unmount();
    render(<DuplicateFlagsNote character={build('fighter', 'soldier')} />);
    expect(screen.queryByTestId('duplicate-flag-skill')).toBeNull();
  });
});
