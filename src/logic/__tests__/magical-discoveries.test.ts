import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { SPELL_CATALOG } from '../../data/spells';
import { characterCompleteness } from '../completeness';
import { knownSpellsByClass } from '../known-spells';
import { classAlwaysPreparedSpells } from '../spellcasting';
import { characterDuplicateFlags } from '../proficiency-granted';
import { discoveriesSpellIds } from '../lore-core';
import { applyDiscoveriesSpell, discoveriesCanReplace, discoveriesOptions, sanitizeMagicalDiscoveries } from '../magical-discoveries';

// PHB 2024 College of Lore, Magical Discoveries (L3065-3067, printed pp.66-67): two spells from the Cleric, Druid or
// Wizard lists (a cantrip or a level with slots), always prepared, replace one on gaining a Bard level.
const inLists = (s: (typeof SPELL_CATALOG)[number]) => (s.classes as readonly string[]).some((c) => ['cleric', 'druid', 'wizard'].includes(c));
const pool = (level: number) => SPELL_CATALOG.filter((s) => s.level === level && inLists(s)).map((s) => s.id);
const wizardOnly = SPELL_CATALOG.filter((s) => s.level === 1 && (s.classes as readonly string[]).includes('wizard'))[0].id;
const bardOnly = SPELL_CATALOG.find((s) => !inLists(s) && s.level === 1)!.id;

function bard(level: number, over: Partial<Character> = {}, subclassId: string | null = 'lore'): Character {
  return {
    ...createCharacter('Lyra'),
    level,
    classes: [{ id: 'bard', level, ...(subclassId && level >= 3 ? { subclassId } : {}) } as never],
    ...over,
  };
}
const owed = (c: Character) => characterCompleteness(c).find((i) => i.id === 'magical-discoveries');

describe('College of Lore Magical Discoveries', () => {
  it('is owed only to a College of Lore Bard of level 6+, and clears once two spells are chosen', () => {
    expect(owed(bard(5))).toBeUndefined();
    expect(owed(bard(6, {}, 'valor'))).toBeUndefined();
    expect(owed(bard(6))).toMatchObject({ have: 0, need: 2, severity: 'required', fix: { page: 'spells', anchor: 'magical-discoveries' } });
    const [a, b] = pool(1);
    const done = applyDiscoveriesSpell(applyDiscoveriesSpell(bard(6), 0, a), 1, b);
    expect(owed(done)).toBeUndefined();
  });

  it('accepts a cantrip or a level with slots from the three lists; refuses others', () => {
    const c = bard(6);
    const cantrip = pool(0)[0];
    expect(discoveriesSpellIds(applyDiscoveriesSpell(c, 0, cantrip))).toEqual([cantrip]);
    expect(applyDiscoveriesSpell(c, 0, pool(4)[0])).toBe(c);
    expect(applyDiscoveriesSpell(c, 0, bardOnly)).toBe(c);
    expect(applyDiscoveriesSpell(c, 1, pool(1)[0])).toBe(c);
    expect(applyDiscoveriesSpell(c, 0, 'nonsense')).toBe(c);
    expect(discoveriesSpellIds(applyDiscoveriesSpell(c, 0, pool(3)[0]))).toHaveLength(1);
  });

  it('refuses a spell another source grants, naming it, and a repeat', () => {
    const held = bard(6, { spellcasting: { byClass: { bard: { prepared: [wizardOnly] } } } as never });
    expect(applyDiscoveriesSpell(held, 0, wizardOnly)).toBe(held);
    expect(discoveriesOptions(held, 0).find((o) => o.spell.id === wizardOnly)?.blockedBy).toMatch(/Bard/);
    const [a] = pool(2);
    const one = applyDiscoveriesSpell(bard(6), 0, a);
    expect(applyDiscoveriesSpell(one, 1, a)).toBe(one);
    expect(characterDuplicateFlags(one).filter((f) => f.kind === 'spell')).toEqual([]);
  });

  it('allows one replacement per Bard level gained', () => {
    const [a, b, c2] = pool(1);
    const done = applyDiscoveriesSpell(applyDiscoveriesSpell(bard(6), 0, a), 1, b);
    expect(discoveriesCanReplace(done)).toBe(false);
    expect(applyDiscoveriesSpell(done, 0, c2)).toBe(done);
    const leveled = { ...done, level: 7, classes: [{ ...done.classes![0], level: 7 }] } as Character;
    expect(discoveriesCanReplace(leveled)).toBe(true);
    const swapped = applyDiscoveriesSpell(leveled, 0, c2);
    expect(discoveriesSpellIds(swapped)).toEqual([c2, b]);
    expect(applyDiscoveriesSpell(swapped, 1, pool(2)[0])).toBe(swapped);
  });

  it('the picks are always prepared and known outside the prepared and cantrip caps', () => {
    const cantrip = pool(0)[0];
    const lvl1 = pool(1)[0];
    const c = applyDiscoveriesSpell(applyDiscoveriesSpell(bard(6), 0, cantrip), 1, lvl1);
    const entry = c.classes![0];
    expect(classAlwaysPreparedSpells(entry, c)).toContain(lvl1);
    expect(classAlwaysPreparedSpells(entry, c)).not.toContain(cantrip);
    const known = knownSpellsByClass(c).find((k) => k.classId === 'bard')!;
    expect(known.cantrips).toContain(cantrip);
    expect(known.prepared).toContain(lvl1);
    expect(c.spellcasting?.byClass?.bard?.prepared ?? []).toEqual([]);
  });

  it('old saves load unchanged and the sanitizer drops junk', () => {
    const old = bard(6);
    expect(importFromJSON(JSON.stringify(old)).character?.spellcasting).toEqual(old.spellcasting);
    const a = pool(1)[0];
    const sc: Record<string, unknown> = { magicalDiscoveries: ['nonsense', a, a, bardOnly, pool(1)[1], pool(1)[2]], magicalDiscoveriesAt: 6 };
    sanitizeMagicalDiscoveries(sc);
    expect(sc.magicalDiscoveries).toEqual([a, pool(1)[1]]);
    expect(sc.magicalDiscoveriesAt).toBe(6);
    const bad: Record<string, unknown> = { magicalDiscoveries: 'x', magicalDiscoveriesAt: -2 };
    sanitizeMagicalDiscoveries(bad);
    expect('magicalDiscoveries' in bad || 'magicalDiscoveriesAt' in bad).toBe(false);
  });
});