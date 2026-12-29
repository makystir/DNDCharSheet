import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { OriginChoicesCard } from '../OriginChoicesCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { applyBackground } from '../../../../logic/backgrounds';
import { characterCompleteness } from '../../../../logic/completeness';
import { effectiveAbilityScores } from '../../../../logic/feats';
import { toolProficiencyList } from '../../../../logic/tool-proficiencies';
import { versatileSelection } from '../../../../logic/origin-feats';
import { openMoreChoices, openOriginBlock } from '../../../../test-utils/render-helpers';
import { spellsForClass } from '../../../../data/spells';

/** Holds the character in state so an edit reads back the way the sheet does. */
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <OriginChoicesCard character={character} onChange={update} />;
}

const openIds = (c: Character) => characterCompleteness(c).map((i) => i.id);

const withBackground = (id: string, base: Character = createCharacter('Tester')): Character =>
  applyBackground(base, id as never, { abilityAllocation: [], equipmentChoice: 'B' }, 0);

describe('OriginChoicesCard', () => {
  it('offers only the background chooser to a character with no species or background', () => {
    render(<Harness initial={createCharacter('Blank')} />);
    expect(document.getElementById('fix-foundation-background')).not.toBeNull();
    expect(document.getElementById('fix-languages')).toBeNull();
    expect(document.getElementById('fix-versatile')).toBeNull();
  });

  it('chooses a background on a blank sheet: skills, fixed tool and Origin feat, no equipment, and the foundation item clears (G-01)', () => {
    const blank = createCharacter('Blank');
    expect(openIds(blank)).toContain('foundation:background');
    render(<Harness initial={blank} />);
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'criminal' } });
    expect(latest.backgroundSelection).toMatchObject({ id: 'criminal', abilities: [], toolProficiency: "Thieves' Tools" });
    expect(latest.skills?.stealth?.proficient).toBe(true);
    expect(latest.skills?.sleightOfHand?.proficient).toBe(true);
    expect(latest.advancement?.feats).toEqual([expect.objectContaining({ featId: 'alert', level: 0, abilityIncreases: {} })]);
    expect(latest.inventory ?? []).toEqual([]);
    expect(latest.coins?.gp ?? 0).toBe(0);
    expect(openIds(latest)).not.toContain('foundation:background');
  });

  it('allocates the background ability increases on the sheet, scores follow and the item clears (G-03)', () => {
    const criminal = withBackground('criminal');
    expect(openIds(criminal)).toContain('background-abilities');
    render(<Harness initial={criminal} />);
    expect(document.getElementById('fix-background-abilities')).not.toBeNull();
    const save = screen.getByRole('button', { name: 'Save increases' });
    expect(save).toBeDisabled();
    const group = (name: string) => within(screen.getByRole('group', { name: `${name} increase` }));
    fireEvent.click(group('Dexterity').getByRole('button', { name: '+2' }));
    expect(save).toBeDisabled();
    fireEvent.click(group('Constitution').getByRole('button', { name: '+1' }));
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(latest.backgroundSelection?.abilities).toEqual([
      { ability: 'dex', amount: 2 },
      { ability: 'con', amount: 1 },
    ]);
    expect(effectiveAbilityScores(latest).dex).toBe(effectiveAbilityScores(criminal).dex + 2);
    expect(effectiveAbilityScores(latest).con).toBe(effectiveAbilityScores(criminal).con + 1);
    expect(openIds(latest)).not.toContain('background-abilities');
  });

  it('lets an older Human with no Versatile feat choose it and clears the item', () => {
    const human: Character = { ...createCharacter('Human'), species: { id: 'human' }, languages: { chosen: ['elvish', 'dwarvish'] } };
    expect(openIds(human)).toContain('species-versatile');
    render(<Harness initial={human} />);
    expect(document.getElementById('fix-versatile')).not.toBeNull();
    fireEvent.change(screen.getByLabelText('Versatile Origin feat'), { target: { value: 'alert' } });
    expect(latest.species?.versatileFeat).toBe('alert');
    expect(openIds(latest)).not.toContain('species-versatile');
    expect(versatileSelection(latest.species)?.featId).toBe('alert');
  });

  it('completes Skilled picks under Versatile on the sheet', () => {
    const human: Character = { ...createCharacter('Human'), species: { id: 'human' }, languages: { chosen: ['elvish', 'dwarvish'] } };
    render(<Harness initial={human} />);
    fireEvent.change(screen.getByLabelText('Versatile Origin feat'), { target: { value: 'skilled' } });
    expect(openIds(latest)).toContain('species-versatile-picks');
    fireEvent.change(screen.getByLabelText('Skilled pick 1 (Versatile)'), { target: { value: 'skill:athletics' } });
    fireEvent.change(screen.getByLabelText('Skilled pick 2 (Versatile)'), { target: { value: 'skill:arcana' } });
    fireEvent.change(screen.getByLabelText('Skilled pick 3 (Versatile)'), { target: { value: 'skill:history' } });
    expect(latest.species?.versatileFeatChoices?.skills).toEqual(['athletics', 'arcana', 'history']);
    expect(openIds(latest)).not.toContain('species-versatile-picks');
  });

  it('picks the creation languages, caps them at two and clears the item', () => {
    const elf: Character = { ...createCharacter('Elf'), species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' } };
    expect(openIds(elf)).toContain('creation-languages');
    render(<Harness initial={elf} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Dwarvish' }));
    expect(screen.getByRole('checkbox', { name: 'Giant' })).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Giant' }));
    expect(latest.languages?.chosen).toEqual(['dwarvish', 'giant']);
    // Both picks are made, so the fold closes; open it to see the rest are disabled at the cap.
    openMoreChoices(/languages/);
    expect(screen.getByRole('checkbox', { name: 'Goblin' })).toBeDisabled();
    expect(openIds(latest)).not.toContain('creation-languages');
  });

  it('shows only the chosen languages when both are picked, and opens the fold with a To do badge while one is owed', () => {
    const elf: Character = { ...createCharacter('Elf'), species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' } };
    const done = render(<Harness initial={{ ...elf, languages: { chosen: ['dwarvish', 'giant'] } }} />);
    // Nothing is owed, so the editor is folded behind its Edit control (origin-choices compact layout).
    expect(screen.queryByRole('button', { name: /^More languages/ })).toBeNull();
    openOriginBlock('Languages');
    const header = screen.getByRole('button', { name: /^More languages/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('checkbox', { name: /^(Dwarvish|Giant)$/ })).toHaveLength(2);
    expect(screen.queryByRole('checkbox', { name: 'Goblin' })).toBeNull();
    done.unmount();
    render(<Harness initial={{ ...elf, languages: { chosen: ['dwarvish'] } }} />);
    const owedHeader = screen.getByRole('button', { name: /^More languages/ });
    expect(owedHeader).toHaveAttribute('aria-expanded', 'true');
    expect(owedHeader).toHaveTextContent('To do');
    expect(screen.getByRole('checkbox', { name: 'Goblin' })).toBeEnabled();
  });
  it('chooses the background tool and keeps it in the level 0 feat selection', () => {
    const smith = withBackground('artisan');
    expect(openIds(smith)).toContain('background-tool');
    render(<Harness initial={smith} />);
    const select = screen.getByLabelText('Tool proficiency choice') as HTMLSelectElement;
    const tool = Array.from(select.options).find((o) => o.value !== '')!.value;
    fireEvent.change(select, { target: { value: tool } });
    expect(latest.backgroundSelection?.toolProficiency).toBe(tool);
    expect(openIds(latest)).not.toContain('background-tool');
    expect(toolProficiencyList(latest)).toContain(tool);
    const level0 = (latest.advancement?.feats ?? []).find((f) => f.level === 0 && f.featId === 'crafter');
    expect(level0?.choices?.tools).toContain(tool);
  });

  it('completes Crafter picks for an Artisan on the sheet', () => {
    render(<Harness initial={withBackground('artisan')} />);
    const picks = ["Carpenter's Tools", "Mason's Tools", "Smith's Tools"];
    picks.forEach((tool, i) => {
      fireEvent.change(screen.getByLabelText(`Crafter pick ${i + 1} (background)`), { target: { value: tool } });
    });
    expect(openIds(latest)).not.toContain('background-feat-picks');
    expect(toolProficiencyList(latest)).toEqual(expect.arrayContaining(picks));
    cleanup();
  });

  it('keeps the background tool when the feat picks change', () => {
    render(<Harness initial={withBackground('artisan')} />);
    const select = screen.getByLabelText('Tool proficiency choice') as HTMLSelectElement;
    const tool = Array.from(select.options).find((o) => o.value !== '')!.value;
    fireEvent.change(select, { target: { value: tool } });
    fireEvent.change(screen.getByLabelText('Crafter pick 1 (background)'), { target: { value: "Mason's Tools" } });
    expect(latest.backgroundSelection?.toolProficiency).toBe(tool);
    const level0 = (latest.advancement?.feats ?? []).find((f) => f.level === 0 && f.featId === 'crafter');
    expect(level0?.choices?.tools).toEqual([tool, "Mason's Tools"]);
  });


  it('completes Magic Initiate picks for an Acolyte on the sheet', () => {
    const acolyte = withBackground('acolyte');
    expect(openIds(acolyte)).toContain('background-feat-picks');
    render(<Harness initial={acolyte} />);
    const cantrips = spellsForClass('cleric').filter((s) => s.level === 0).slice(0, 2);
    const level1 = spellsForClass('cleric').filter((s) => s.level === 1)[0];
    fireEvent.change(screen.getByLabelText('Magic Initiate (Cleric) spellcasting ability (background)'), { target: { value: 'wis' } });
    for (const s of cantrips) fireEvent.click(screen.getByRole('checkbox', { name: s.name }));
    fireEvent.click(screen.getByRole('checkbox', { name: level1.name }));
    expect(latest.advancement?.feats?.find((f) => f.level === 0)?.choices?.spells?.ability).toBe('wis');
    expect(openIds(latest)).not.toContain('background-feat-picks');
  });
});
