import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { applyLevelUp, nextLevelPreview } from '../advancement';
import { grantedSpellSources } from '../granted-spells';
import { characterResources } from '../resources';

/** A Wood Elf Fighter at `level`, milestone leveling (Level Up allowed). */
function woodElf(level: number): Character {
  return {
    ...createCharacter('Lia'),
    level,
    classes: [{ id: 'fighter', level }],
    species: { id: 'elf', elvenLineage: 'woodElf', spellcastingAbility: 'wis', keenSensesSkill: 'perception' },
  };
}

describe('Level Up grants the level 3 and 5 species spells (SPEC-08, PHB 2024 p.190)', () => {
  it('previews and grants Longstrider at level 3 and Pass without Trace at level 5', () => {
    const at2 = woodElf(2);
    expect(nextLevelPreview(at2)?.speciesSpells).toEqual(['longstrider']);
    const at3 = applyLevelUp(at2, { mode: 'fixed' }, 1)!;
    expect(at3.level).toBe(3);
    const src3 = grantedSpellSources(at3)[0];
    expect(src3.spells).toEqual(['longstrider']);
    expect(characterResources(at3).find((r) => r.id === 'species.longstrider')?.max).toBe(1);
    expect(nextLevelPreview(at3)?.speciesSpells).toEqual([]);

    const at4 = applyLevelUp(at3, { mode: 'fixed' }, 2)!;
    expect(nextLevelPreview(at4)?.speciesSpells).toEqual(['pass-without-trace']);
    const at5 = applyLevelUp(at4, { mode: 'fixed' }, 3)!;
    expect(grantedSpellSources(at5)[0].spells).toEqual(['longstrider', 'pass-without-trace']);
    expect(characterResources(at5).some((r) => r.id === 'species.pass-without-trace')).toBe(true);
  });

  it('a Tiefling Infernal gains Hellish Rebuke at 3 and Darkness at 5 (p.197)', () => {
    let c: Character = {
      ...createCharacter('Ash'),
      level: 2,
      classes: [{ id: 'rogue', level: 2 }],
      species: { id: 'tiefling', fiendishLegacy: 'infernal', spellcastingAbility: 'cha', size: 'medium' },
    };
    c = applyLevelUp(c, { mode: 'fixed' }, 1)!;
    expect(grantedSpellSources(c)[0].spells).toEqual(['hellish-rebuke']);
    c = applyLevelUp(applyLevelUp(c, { mode: 'fixed' }, 2)!, { mode: 'fixed' }, 3)!;
    expect(grantedSpellSources(c)[0].spells).toEqual(['hellish-rebuke', 'darkness']);
  });

  it('a species without later spells previews none', () => {
    const c: Character = { ...createCharacter('Bo'), level: 2, classes: [{ id: 'fighter', level: 2 }], species: { id: 'aasimar' } };
    expect(nextLevelPreview(c)?.speciesSpells).toEqual([]);
  });
});
