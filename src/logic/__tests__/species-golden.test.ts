import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { grantedAttackBreakdown, grantedSaveDcBreakdown, grantedSpellSources } from '../granted-spells';
import { characterResources } from '../resources';
import { SPECIES_SPELL_ROWS, type SpeciesSpellRow } from './species-golden';

function build(row: SpeciesSpellRow, level: number): Character {
  return {
    ...createCharacter(row.name),
    level,
    classes: [{ id: 'fighter', level }],
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, [row.ability]: 16 },
    species: row.species as unknown as Character['species'],
  };
}

describe('species spells golden rows (PHB 2024 pp.186-197)', () => {
  for (const row of SPECIES_SPELL_ROWS) {
    it(row.name, () => {
      const at5 = build(row, 5);
      const src = grantedSpellSources(at5).find((s) => s.origin === 'species')!;
      expect([...src.cantrips].sort()).toEqual([...row.cantrips].sort());
      expect(src.spells).toEqual(row.spells);
      expect(src.ability).toBe(row.ability);
      expect(grantedSaveDcBreakdown(at5, src)?.total).toBe(row.dc);
      expect(grantedAttackBreakdown(at5, src)?.total).toBe(row.attack);
      const free = Object.fromEntries(
        characterResources(at5)
          .filter((r) => r.sourceKind === 'species')
          .map((r) => [r.id.slice('species.'.length), r.max]),
      );
      expect(free).toEqual(row.freeCasts);
      expect(grantedSpellSources(build(row, 1))[0].spells).toEqual(row.spellsAtLevel1);
    });
  }
});
