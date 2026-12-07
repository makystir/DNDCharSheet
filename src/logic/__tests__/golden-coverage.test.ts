import { describe, expect, it } from 'vitest';
import { BACKGROUND_LIST } from '../../data/backgrounds';
import { CLASS_LIST } from '../../data/classes';
import { SPECIES_LIST } from '../../data/species';
import { BACKGROUNDS_GOLDEN } from './backgrounds-golden';
import { OWED_GOLDEN } from './class-choice-counts-golden';
import { SPECIES_SPELL_ROWS, SPECIES_TRAIT_ROWS } from './species-golden';
import { STARTING_CHOICES } from './starting-choices-golden';

/**
 * FEAT-010 (wizard audit): every class, species (with its lineages) and background in the
 * catalog must have a golden row, so a new entry cannot ship without an independently
 * transcribed PHB 2024 oracle. Counts: 12 classes (PHB ch.3), 10 species (ch.4), 16
 * backgrounds (ch.4 "Background Descriptions").
 */
describe('golden coverage of the character creation data', () => {
  it('has the PHB 2024 counts in the catalogs', () => {
    expect(CLASS_LIST).toHaveLength(12);
    expect(SPECIES_LIST).toHaveLength(10);
    expect(BACKGROUND_LIST).toHaveLength(16);
  });

  it('has a starting-choices golden row for every class', () => {
    const rows = new Set(STARTING_CHOICES.map((r) => r.classId));
    const missing = CLASS_LIST.map((c) => c.id).filter((id) => !rows.has(id));
    expect(missing).toEqual([]);
    expect(rows.size).toBe(CLASS_LIST.length);
  });

  it('has a class-choice golden row for every class that owes a level 1 choice', () => {
    // Classes with a Core Trait or level 1 pick (Bard instruments, Monk tool, Cleric and Druid
    // order, Fighter style, Warlock invocation): each must appear in the owed table.
    const owed = new Set(OWED_GOLDEN.map((r) => r.classId));
    for (const id of ['bard', 'cleric', 'druid', 'fighter', 'monk', 'warlock']) {
      expect(owed.has(id), `owed row for ${id}`).toBe(true);
    }
  });

  it('has a species trait golden row for every species', () => {
    const rows = new Set(SPECIES_TRAIT_ROWS.map((r) => r.species.id));
    const missing = SPECIES_LIST.map((s) => s.id).filter((id) => !rows.has(id));
    expect(missing).toEqual([]);
  });

  it('has a spell golden row for every elven lineage, gnomish lineage and fiendish legacy', () => {
    const fields = ['elvenLineage', 'gnomishLineage', 'fiendishLegacy'] as const;
    const missing: string[] = [];
    for (const species of SPECIES_LIST) {
      for (const choice of species.choices ?? []) {
        if (!(fields as readonly string[]).includes(choice.field)) continue;
        for (const option of choice.options) {
          const found = SPECIES_SPELL_ROWS.some(
            (r) => r.species.id === species.id && r.species[choice.field] === option.id,
          );
          if (!found) missing.push(`${species.id}.${choice.field}.${option.id}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('has a spell golden row for every species that grants a spell outright', () => {
    const rows = new Set(SPECIES_SPELL_ROWS.map((r) => r.species.id));
    for (const id of ['aasimar', 'elf', 'gnome', 'tiefling']) {
      expect(rows.has(id), `spell row for ${id}`).toBe(true);
    }
  });

  it('has a backgrounds golden row for every background', () => {
    const rows = new Set(BACKGROUNDS_GOLDEN.map((r) => r.id));
    const missing = BACKGROUND_LIST.map((b) => b.id).filter((id) => !rows.has(id));
    expect(missing).toEqual([]);
    expect(rows.size).toBe(BACKGROUND_LIST.length);
  });
});
