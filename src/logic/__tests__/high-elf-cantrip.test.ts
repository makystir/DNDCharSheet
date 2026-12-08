import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { characterCompleteness } from '../completeness';
import { grantedSpellSources, sanitizeSpeciesSpells } from '../granted-spells';
import {
  applyHighElfCantrip,
  highElfCantripCanChange,
  highElfCantripOptions,
  highElfCurrentCantrip,
} from '../high-elf-cantrip';

// PHB 2024 "Elf" > High Elf (Docs/PlayersHandbook.md, printed p.190): replace the cantrip after a Long Rest with a Wizard cantrip.
const highElf = (over: Partial<Character> = {}): Character => ({
  ...createCharacter('Lia'),
  level: 3,
  classes: [{ id: 'fighter', level: 3 }],
  species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' } as never,
  ...over,
});
const cantripsOf = (c: Character) => grantedSpellSources(c).find((s) => s.origin === 'species')?.cantrips ?? [];

describe('High Elf cantrip swap', () => {
  it('starts as Prestidigitation and cannot change before a Long Rest has finished', () => {
    const c = highElf();
    expect(highElfCurrentCantrip(c)).toBe('prestidigitation');
    expect(highElfCantripCanChange(c)).toBe(false);
    expect(applyHighElfCantrip(c, 'fire-bolt')).toBe(c);
  });

  it('swaps to a Wizard cantrip after a Long Rest and records the rest', () => {
    const next = applyHighElfCantrip(highElf({ lastLongRestAt: 10 }), 'fire-bolt');
    expect(next.species?.highElfCantrip).toBe('fire-bolt');
    expect(next.species?.highElfCantripRestAt).toBe(10);
    expect(cantripsOf(next)).toContain('fire-bolt');
    expect(cantripsOf(next)).not.toContain('prestidigitation');
    // The next change needs a later Long Rest.
    expect(applyHighElfCantrip(next, 'light')).toBe(next);
    const rested = applyHighElfCantrip({ ...next, lastLongRestAt: 20 }, 'prestidigitation');
    expect(rested.species?.highElfCantrip).toBeUndefined();
    expect(highElfCurrentCantrip(rested)).toBe('prestidigitation');
  });

  it('refuses a duplicate from another source, a non-Wizard or non-cantrip spell, and a non-High Elf', () => {
    const held = highElf({
      lastLongRestAt: 5,
      classes: [{ id: 'wizard', level: 3 }],
      spellcasting: { byClass: { wizard: { cantrips: ['fire-bolt'] } } } as never,
    });
    expect(highElfCantripOptions(held).find((o) => o.spellId === 'fire-bolt')?.blockedBy).toMatch(/Wizard/);
    expect(applyHighElfCantrip(held, 'fire-bolt')).toBe(held);
    const free = highElf({ lastLongRestAt: 5 });
    expect(applyHighElfCantrip(free, 'bless')).toBe(free);
    expect(applyHighElfCantrip(free, 'fireball')).toBe(free);
    expect(applyHighElfCantrip(free, 'nonsense')).toBe(free);
    const drow = highElf({ lastLongRestAt: 5, species: { id: 'elf', elvenLineage: 'drow' } as never });
    expect(applyHighElfCantrip(drow, 'fire-bolt')).toBe(drow);
  });

  it('is never an owed item (the swap is optional)', () => {
    const before = characterCompleteness(highElf()).map((i) => i.id);
    const after = characterCompleteness(applyHighElfCantrip(highElf({ lastLongRestAt: 1 }), 'fire-bolt')).map((i) => i.id);
    expect(before.filter((id) => /cantrip|high-elf/i.test(id))).toEqual([]);
    expect(after.filter((id) => /cantrip|high-elf/i.test(id))).toEqual([]);
  });

  it('old saves load unchanged and a bad rest value is dropped by the sanitizer', () => {
    const old = highElf();
    expect(importFromJSON(JSON.stringify(old)).character?.species).toEqual(old.species);
    const good = { id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'fire-bolt', highElfCantripRestAt: 4 };
    sanitizeSpeciesSpells(good);
    expect(good.highElfCantripRestAt).toBe(4);
    for (const bad of [
      { id: 'elf', elvenLineage: 'highElf', highElfCantripRestAt: -1 },
      { id: 'elf', elvenLineage: 'highElf', highElfCantripRestAt: 'x' },
      { id: 'elf', elvenLineage: 'drow', highElfCantripRestAt: 3 },
    ]) {
      sanitizeSpeciesSpells(bad);
      expect('highElfCantripRestAt' in bad).toBe(false);
    }
  });
});
