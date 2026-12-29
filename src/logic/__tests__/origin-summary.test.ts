import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { applyBackground } from '../backgrounds';
import { characterCompleteness } from '../completeness';
import { knownLanguages } from '../languages';
import { toolChoicesFor } from '../creation-guidance';
import { originSummary } from '../origin-summary';

const gamingSet = toolChoicesFor('gaming-set')[0].name;

const dwarfFighter = (): Character => ({
  ...applyBackground(
    createCharacter('Dwarf'),
    'soldier',
    {
      abilityAllocation: [
        { ability: 'str', amount: 2 },
        { ability: 'con', amount: 1 },
      ],
      equipmentChoice: 'B',
      toolProficiency: gamingSet,
    },
    0,
  ),
  species: { id: 'dwarf' },
  languages: { chosen: ['dwarvish', 'elvish'] },
});

const humanMagicInitiate = (): Character => {
  const base = applyBackground(
    createCharacter('Human'),
    'guard',
    { abilityAllocation: [{ ability: 'str', amount: 2 }, { ability: 'wis', amount: 1 }], equipmentChoice: 'B', toolProficiency: gamingSet },
    0,
  );
  return {
    ...base,
    species: {
      id: 'human',
      versatileFeat: 'magic-initiate-wizard',
      versatileFeatChoices: { spells: { cantrips: ['fire-bolt', 'light'], level1: ['magic-missile'], ability: 'int' } },
    },
    languages: { chosen: ['elvish', 'dwarvish'] },
  };
};

const humanOwed = (): Character => ({
  ...applyBackground(createCharacter('Owed'), 'acolyte', { abilityAllocation: [], equipmentChoice: 'B' }, 0),
  species: { id: 'human' },
});

const identityAnchors = (c: Character): string[] =>
  characterCompleteness(c)
    .filter((i) => i.fix.page === 'character' && i.fix.subTab === 'identity' && i.fix.anchor !== undefined)
    .map((i) => i.fix.anchor as string);

describe('originSummary', () => {
  it('summarises a finished Dwarf Soldier on one line with nothing owed', () => {
    const s = originSummary(dwarfFighter());
    expect(s.headline).toBe('Soldier \u00B7 Savage Attacker \u00B7 Common, Dwarvish, Elvish \u00B7 +2 Str, +1 Con');
    expect(s.owedCount).toBe(0);
    expect(s.blocks.map((b) => b.id)).toEqual(['background', 'abilities', 'tool', 'originFeat', 'languages']);
    expect(s.blocks.every((b) => !b.owed)).toBe(true);
    // The ability chip carries the breakdown the editor shows.
    const chip = s.blocks.find((b) => b.id === 'abilities')!.chips[0];
    expect(chip.text).toBe('Str +2');
    expect(chip.tip).toMatchObject({ kind: 'ability', breakdown: { components: [{ value: expect.any(Number) }, { value: 2 }] } });
  });

  it('lists a Human Versatile Magic Initiate with each pick as a chip', () => {
    const s = originSummary(humanMagicInitiate());
    expect(s.headline).toContain('Versatile: Magic Initiate');
    expect(s.headline).toContain('Guard \u00B7 Alert');
    const versatile = s.blocks.find((b) => b.id === 'versatile')!;
    const texts = versatile.chips.map((c) => c.text);
    expect(texts[0]).toMatch(/^Magic Initiate/);
    expect(texts).toEqual(expect.arrayContaining(['Int casting']));
    expect(texts.length).toBe(5);
    expect(s.owedCount).toBe(0);
  });

  it('shows the languages as chips, the same as knownLanguages, and counts them past three', () => {
    const c = { ...dwarfFighter(), languages: { chosen: ['dwarvish', 'elvish', 'giant'] } };
    const s = originSummary(c);
    expect(s.blocks.find((b) => b.id === 'languages')!.chips).toHaveLength(knownLanguages(c).length);
    expect(s.headline).toContain('4 languages');
  });

  it('marks every applicable block owed for a Human with nothing chosen, matching completeness', () => {
    const c = humanOwed();
    const s = originSummary(c);
    const owed = s.blocks.filter((b) => b.owed).map((b) => b.anchor).sort();
    expect(owed).toEqual([...new Set(identityAnchors(c))].filter((a) => s.blocks.some((b) => b.anchor === a)).sort());
    expect(s.owedCount).toBe(owed.length);
    expect(s.owedCount).toBeGreaterThan(0);
    expect(s.headline).toMatch(new RegExp(`${s.owedCount} To do$`));
  });

  it('reads "No background yet" with the chooser owed when there is no background', () => {
    const s = originSummary({ ...createCharacter('Blank'), species: { id: 'human' } });
    expect(s.headline.startsWith('No background yet')).toBe(true);
    expect(s.blocks.find((b) => b.id === 'background')).toMatchObject({ owed: true, hasEditor: true });
  });

  it('falls back to the raw id for an unknown feat without throwing', () => {
    const c = { ...humanMagicInitiate(), species: { id: 'human', versatileFeat: 'no-such-feat' } } as Character;
    const s = originSummary(c);
    expect(s.blocks.find((b) => b.id === 'versatile')!.chips[0].text).toBe('no-such-feat');
    expect(s.headline).toContain('Versatile: no-such-feat');
  });
});
