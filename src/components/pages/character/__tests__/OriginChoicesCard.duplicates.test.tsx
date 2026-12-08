import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { OriginChoicesCard } from '../OriginChoicesCard';
import { PactTomeCard } from '../../spells/PactTomeCard';
import { ChoiceGroupPicker } from '../../advancement/ClassChoicesPending';
import { FeatureLanguagePicker } from '../../advancement/LanguagePicksPending';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { applyBackground } from '../../../../logic/backgrounds';
import { choiceStatus } from '../../../../logic/class-choices';
import { INSTRUMENT_NAMES } from '../../../../logic/origin-feats';
import { MUSICAL_INSTRUMENTS } from '../../../../data/class-options';

// The sheet editors use the same "already granted" lists as the wizard (logic/proficiency-granted.ts).
afterEach(cleanup);

const noop = () => undefined;
const withBackground = (base: Character, id: string, tool?: string, featChoices?: Parameters<typeof applyBackground>[2]['featChoices']): Character =>
  applyBackground(base, id as never, { abilityAllocation: [], equipmentChoice: 'B', ...(tool ? { toolProficiency: tool } : {}), ...(featChoices ? { featChoices } : {}) }, 0);

describe('Origin choices card', () => {
  it('disables a creation language that a Rogue feature pick holds, and names it', () => {
    const c: Character = {
      ...createCharacter('Rogue'),
      level: 1,
      classes: [{ id: 'rogue', level: 1 }],
      species: { id: 'dwarf' } as never,
      languages: { chosen: ['elvish'], granted: ['goblin'] },
    };
    render(<OriginChoicesCard character={c} onChange={noop} />);
    const goblin = screen.getByRole('checkbox', { name: 'Goblin' }) as HTMLInputElement;
    expect(goblin.disabled).toBe(true);
    expect(screen.getByText(/already granted by your class feature language picks/)).toBeInTheDocument();
    expect((screen.getByRole('checkbox', { name: 'Elvish' }) as HTMLInputElement).disabled).toBe(false);
  });

  it('disables the background tool in the Musician picks and the Musician picks in the background tool', () => {
    const [lute, flute] = INSTRUMENT_NAMES;
    const base: Character = { ...createCharacter('Bard'), level: 1, classes: [{ id: 'fighter', level: 1 }], species: { id: 'dwarf' } as never };
    const c = withBackground(base, 'entertainer', lute, { tools: [flute, INSTRUMENT_NAMES[2], INSTRUMENT_NAMES[3]] });
    render(<OriginChoicesCard character={c} onChange={noop} />);
    const musician = screen.getByLabelText('Musician pick 1 (background)') as HTMLSelectElement;
    const luteOption = [...musician.options].find((o) => o.value === lute);
    expect(luteOption?.disabled).toBe(true);
    expect(luteOption?.textContent).toMatch(/already granted by your Entertainer background/);
    const tool = screen.getByLabelText('Tool proficiency choice') as HTMLSelectElement;
    const fluteOption = [...tool.options].find((o) => o.value === flute);
    expect(fluteOption?.disabled).toBe(true);
    expect(fluteOption?.textContent).toMatch(/already granted by your Musician feat picks \(background\)/);
  });
});

describe('Pact of the Tome card', () => {
  it('disables a spell the Warlock holds, and a Magic Initiate spell, with the reason', () => {
    const base: Character = {
      ...createCharacter('Lock'),
      level: 1,
      classes: [{ id: 'warlock', level: 1 }],
      species: { id: 'dwarf' } as never,
      classChoices: { 'warlock.invocations': ['pact-of-the-tome'] },
      spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast'], prepared: ['hex'] } } } as never,
    };
    const c = withBackground(base, 'acolyte', undefined, { spells: { cantrips: ['light', 'thaumaturgy'], level1: ['bless'], ability: 'wis' } });
    render(<PactTomeCard character={c} onChange={noop} />);
    const blast = screen.getByRole('checkbox', { name: /^Eldritch Blast/ }) as HTMLInputElement;
    expect(blast.disabled).toBe(true);
    expect(blast.getAttribute('aria-label')).toMatch(/already granted by your Warlock spells/);
    const light = screen.getByRole('checkbox', { name: /^Light/ }) as HTMLInputElement;
    expect(light.disabled).toBe(true);
    expect(light.getAttribute('aria-label')).toMatch(/Magic Initiate \(Cleric\) feat picks \(background\)/);
    expect((screen.getByRole('checkbox', { name: /^Fire Bolt/ }) as HTMLInputElement).disabled).toBe(false);
  });
});

describe('Level Up pickers', () => {
  it('disables a Bard instrument the Musician feat already grants', () => {
    const [, flute] = INSTRUMENT_NAMES;
    const base: Character = { ...createCharacter('Bard'), level: 1, classes: [{ id: 'bard', level: 1 }], species: { id: 'dwarf' } as never };
    const c = withBackground(base, 'entertainer', INSTRUMENT_NAMES[0], { tools: [flute, INSTRUMENT_NAMES[2], INSTRUMENT_NAMES[3]] });
    const status = choiceStatus(c).find((s) => s.key === 'bard.instruments');
    expect(status).toBeDefined();
    render(<ChoiceGroupPicker character={c} onChange={noop} status={status!} />);
    const option = MUSICAL_INSTRUMENTS.find((t) => t.name === flute);
    expect(option).toBeDefined();
    const box = screen.getByRole('checkbox', { name: flute }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(screen.getAllByText(/already granted by your Musician feat picks \(background\)/).length).toBeGreaterThan(0);
  });

  it('disables a feature language that a creation language already holds', () => {
    const c: Character = {
      ...createCharacter('Rogue'),
      level: 1,
      classes: [{ id: 'rogue', level: 1 }],
      languages: { chosen: ['elvish', 'dwarvish'] },
    };
    render(<FeatureLanguagePicker character={c} onChange={noop} />);
    const elvish = screen.getByRole('checkbox', { name: /Elvish/ }) as HTMLInputElement;
    expect(elvish.disabled).toBe(true);
    expect(screen.getAllByText(/already granted by your two chosen languages/).length).toBe(2);
    expect((screen.getByRole('checkbox', { name: /Goblin/ }) as HTMLInputElement).disabled).toBe(false);
  });
});
