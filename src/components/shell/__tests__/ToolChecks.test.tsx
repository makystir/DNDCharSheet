import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CheckRollList } from '../CheckRollList';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { TOOL_CHECKS, toolCheckFor, toolCheckRows } from '../../../logic/tool-checks';

/** PHB 2024 "Tools" and "Tool Proficiency": ability modifier + Proficiency Bonus, with the ability each tool entry prints. */
function rogue(level = 5): Character {
  return {
    ...createCharacter('Rogue'),
    level,
    classes: [{ id: 'rogue', level }],
    abilities: { str: 8, dex: 16, con: 12, int: 10, wis: 10, cha: 10 },
  } as unknown as Character;
}
afterEach(() => vi.restoreAllMocks());

describe('tool checks (A6)', () => {
  it('the table covers every tool entry once with a DC on each Utilize action', () => {
    expect(TOOL_CHECKS).toHaveLength(25);
    expect(new Set(TOOL_CHECKS.map((t) => t.name)).size).toBe(25);
    for (const t of TOOL_CHECKS) {
      expect(t.utilize.length).toBeGreaterThan(0);
      for (const x of t.utilize) expect([10, 15, 20]).toContain(x.dc);
    }
  });
  it.each([
    ["Thieves' Tools", 'dex'],
    ["Smith's Tools", 'str'],
    ['Herbalism Kit', 'int'],
    ["Navigator's Tools", 'wis'],
    ['Disguise Kit', 'cha'],
    ['Gaming Set (Dice)', 'wis'],
    ['Musical Instrument (Lute)', 'cha'],
    ['Lute', 'cha'],
  ])('%s uses %s', (name, ability) => {
    expect(toolCheckFor(name)?.ability).toBe(ability);
  });
  it('a pick still to make is not a tool', () => {
    expect(toolCheckFor('Three Musical Instruments of your choice')).toBeUndefined();
    expect(toolCheckFor("One type of Artisan's Tools or Musical Instrument")).toBeUndefined();
    expect(toolCheckFor("Artisan's Tools (your choice)")).toBeUndefined();
  });
  it('a level 5 Rogue with Dex 16 rolls Thieves\' Tools at Dexterity mod +3 plus Proficiency +3', () => {
    const row = toolCheckRows(rogue()).find((r) => r.name === "Thieves' Tools");
    expect(row?.shown.total).toBe(6);
    expect(row?.modifiers).toEqual([
      { label: 'Dexterity mod', value: 3 },
      { label: 'Proficiency', value: 3 },
    ]);
    expect(row?.utilizeText).toBe('Pick a lock (DC 15); Disarm a trap (DC 15)');
  });
  it('a character with no tool proficiency has no tool rows', () => {
    expect(toolCheckRows(createCharacter('None'))).toEqual([]);
  });
  it('Roll a check lists the Tools group and rolls the tool with its bonus', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    render(<CheckRollList character={rogue()} />);
    expect(screen.getByRole('region', { name: 'Tools' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: "Roll Thieves' Tools check" }));
    expect(screen.getByRole('button', { name: 'Normal' })).toBeInTheDocument();
  });
});