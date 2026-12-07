import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { validateSharedPayload } from '../share-validate';
import {
  grantedAttackBreakdown,
  grantedSaveDcBreakdown,
  grantedSpellSources,
  sanitizeSpeciesSpells,
} from '../granted-spells';

function withSpecies(species: Record<string, unknown>, level = 1): Character {
  return {
    ...createCharacter('Sp'),
    level,
    abilities: { str: 10, dex: 10, con: 10, int: 14, wis: 12, cha: 16 },
    species: species as unknown as Character['species'],
  } as Character;
}

describe('species spell sources (PHB 2024 pp.186-197)', () => {
  it('Aasimar knows Light with Charisma (p.186), no ability choice needed', () => {
    const [src] = grantedSpellSources(withSpecies({ id: 'aasimar', size: 'medium' }));
    expect(src.cantrips).toEqual(['light']);
    expect(src.ability).toBe('cha');
    expect(grantedSaveDcBreakdown(withSpecies({ id: 'aasimar' }), src)?.total).toBe(8 + 2 + 3);
  });

  it.each([
    ['drow', ['dancing-lights'], 'faerie-fire', 'darkness'],
    ['highElf', ['prestidigitation'], 'detect-magic', 'misty-step'],
    ['woodElf', ['druidcraft'], 'longstrider', 'pass-without-trace'],
  ])('Elf %s: cantrip at 1, spells at 3 and 5 (p.190)', (lineage, cantrips, l3, l5) => {
    const base = { id: 'elf', elvenLineage: lineage, spellcastingAbility: 'wis' };
    const at1 = grantedSpellSources(withSpecies(base, 1))[0];
    expect(at1.cantrips).toEqual(cantrips);
    expect(at1.spells).toEqual([]);
    expect(at1.upcoming.map((u) => [u.spellId, u.minLevel])).toEqual([[l3, 3], [l5, 5]]);
    expect(at1.ability).toBe('wis');
    expect(grantedSpellSources(withSpecies(base, 3))[0].spells).toEqual([l3]);
    const at5 = grantedSpellSources(withSpecies(base, 5))[0];
    expect(at5.spells).toEqual([l3, l5]);
    expect(at5.upcoming).toEqual([]);
    expect(at5.freeCasts.map((f) => f.spellId)).toEqual([l3, l5]);
  });

  it('High Elf can swap Prestidigitation for a Wizard cantrip (p.190)', () => {
    const c = withSpecies({ id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', highElfCantrip: 'fire-bolt' });
    expect(grantedSpellSources(c)[0].cantrips).toEqual(['fire-bolt']);
  });

  it.each([
    ['forest', ['minor-illusion'], ['speak-with-animals']],
    ['rock', ['mending', 'prestidigitation'], []],
  ])('Gnome %s (p.191)', (lineage, cantrips, spells) => {
    const src = grantedSpellSources(withSpecies({ id: 'gnome', gnomishLineage: lineage, spellcastingAbility: 'int' }))[0];
    expect(src.cantrips).toEqual(cantrips);
    expect(src.spells).toEqual(spells);
    if (lineage === 'forest') expect(src.freeCasts).toEqual([{ spellId: 'speak-with-animals', per: 'proficiency-bonus', resource: 'species.speak-with-animals' }]);
  });

  it.each([
    ['abyssal', 'poison-spray', 'ray-of-sickness', 'hold-person'],
    ['chthonic', 'chill-touch', 'false-life', 'ray-of-enfeeblement'],
    ['infernal', 'fire-bolt', 'hellish-rebuke', 'darkness'],
  ])('Tiefling %s: Thaumaturgy, cantrip, level 3 and 5 spells (p.197)', (legacy, cantrip, l3, l5) => {
    const base = { id: 'tiefling', fiendishLegacy: legacy, spellcastingAbility: 'cha' };
    const at1 = grantedSpellSources(withSpecies(base, 1))[0];
    expect([...at1.cantrips].sort()).toEqual(['thaumaturgy', cantrip].sort());
    expect(grantedSpellSources(withSpecies(base, 5))[0].spells).toEqual([l3, l5]);
  });

  it('has no source for species without spells, and no ability until chosen', () => {
    expect(grantedSpellSources(withSpecies({ id: 'dwarf' }))).toEqual([]);
    const src = grantedSpellSources(withSpecies({ id: 'elf', elvenLineage: 'drow' }))[0];
    expect(src.ability).toBeUndefined();
    expect(grantedSaveDcBreakdown(withSpecies({ id: 'elf' }), src)).toBeUndefined();
  });

  it('DC and attack carry a breakdown that sums to the total', () => {
    const c = withSpecies({ id: 'elf', elvenLineage: 'drow', spellcastingAbility: 'cha' });
    const src = grantedSpellSources(c)[0];
    const dc = grantedSaveDcBreakdown(c, src)!;
    expect(dc.total).toBe(13);
    expect(dc.components.reduce((n, x) => n + x.value, 0)).toBe(dc.total);
    const atk = grantedAttackBreakdown(c, src)!;
    expect(atk.total).toBe(5);
    expect(atk.components.map((x) => x.label)).toEqual(['Proficiency', 'Charisma mod', 'Exhaustion (none)']);
  });
});

describe('Magic Initiate sources (PHB 2024 p.201)', () => {
  const mi = (spells: NonNullable<FeatSelection['choices']>['spells']): Character => {
    const c = withSpecies({ id: 'dwarf' });
    return {
      ...c,
      advancement: { feats: [{ featId: 'magic-initiate-cleric', level: 0, choices: { spells } }] },
    } as Character;
  };

  it('exposes two cantrips, a level 1 spell, the ability and a free cast on the feat pool', () => {
    const src = grantedSpellSources(mi({ cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' }))[0];
    expect(src.origin).toBe('feat');
    expect(src.cantrips).toEqual(['guidance', 'sacred-flame']);
    expect(src.spells).toEqual(['bless']);
    expect(src.ability).toBe('wis');
    expect(src.freeCasts).toEqual([{ spellId: 'bless', per: 'long-rest', resource: 'feat:magic-initiate-cleric.free-cast' }]);
  });

  it('keeps the source with no ability when the player has not chosen one', () => {
    const src = grantedSpellSources(mi({ cantrips: ['guidance'], level1: [] }))[0];
    expect(src.ability).toBeUndefined();
  });
});

describe('saved data stays compatible', () => {
  it('an old save with no spell fields has no sources and loads unchanged', () => {
    const old = { ...createCharacter('Old'), species: { id: 'elf', elvenLineage: 'drow', spellcastingAbility: 'int' } };
    expect(grantedSpellSources(old as Character)[0].cantrips).toEqual(['dancing-lights']);
    expect(grantedSpellSources(createCharacter('None'))).toEqual([]);
    const json = JSON.stringify(old);
    const imported = importFromJSON(json);
    expect(imported.success).toBe(true);
    expect(imported.character?.species).toEqual(old.species);
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.species).toEqual(old.species);
  });

  it('sanitizeSpeciesSpells keeps a Wizard cantrip on a High Elf and drops anything else', () => {
    const ok = { id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'fire-bolt' };
    sanitizeSpeciesSpells(ok);
    expect(ok.highElfCantrip).toBe('fire-bolt');
    for (const bad of [
      { id: 'elf', elvenLineage: 'drow', highElfCantrip: 'fire-bolt' },
      { id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'bless' },
      { id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'nonsense' },
      { id: 'elf', elvenLineage: 'highElf', highElfCantrip: 7 },
    ]) {
      sanitizeSpeciesSpells(bad);
      expect('highElfCantrip' in bad).toBe(false);
    }
    const legacy = { id: 'elf', elvenLineage: 'drow' };
    sanitizeSpeciesSpells(legacy);
    expect(legacy).toEqual({ id: 'elf', elvenLineage: 'drow' });
  });

  it('imports and share codes drop a bad High Elf cantrip', () => {
    const json = JSON.stringify(withSpecies({ id: 'elf', elvenLineage: 'highElf', highElfCantrip: 'bless' }));
    expect(importFromJSON(json).character?.species).not.toHaveProperty('highElfCantrip');
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.species).not.toHaveProperty('highElfCantrip');
  });
});
