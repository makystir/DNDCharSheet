import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { SPELL_CATALOG } from '../../data/spells';
import { characterCompleteness } from '../completeness';
import { isSpellLegalForEntry } from '../spellcasting';
import { characterDuplicateFlags } from '../proficiency-granted';
import { savantSpellIds, savantSpellsOwed, wizardBookIds } from '../savant-core';
import { applySavantSpell, savantOptions, sanitizeSavantSpells } from '../savant-spells';

// PHB 2024 Evocation Savant (Docs/PlayersHandbook.md L7732): two school spells of level 2 or lower, then one per new slot level.
const evo = (lvl: number) =>
  SPELL_CATALOG.filter((s) => s.school === 'evocation' && s.level === lvl && (s.classes as readonly string[]).includes('wizard')).map((s) => s.id);
const abj1 = SPELL_CATALOG.filter((s) => s.school === 'abjuration' && s.level === 1 && (s.classes as readonly string[]).includes('wizard'))[0].id;

function wizard(level: number, over: Partial<Character> = {}, subclassId: 'evoker' | 'abjurer' | null = 'evoker'): Character {
  return {
    ...createCharacter('Mira'),
    level,
    classes: [{ id: 'wizard', level, ...(subclassId && level >= 3 ? { subclassId } : {}) } as never],
    ...over,
  };
}
const ids = (c: Character) => characterCompleteness(c).map((i) => i.id);

describe('Wizard Savant spells', () => {
  it('owes two at level 3 and one more at each new slot level, only with a Savant subclass', () => {
    expect(savantSpellsOwed(wizard(3))).toBe(2);
    expect(savantSpellsOwed(wizard(4))).toBe(2);
    expect(savantSpellsOwed(wizard(5))).toBe(3);
    expect(savantSpellsOwed(wizard(17))).toBe(9);
    expect(savantSpellsOwed(wizard(5, {}, null))).toBe(0);
  });

  it('saves a school spell of level 2 or lower and refuses wrong school, wrong level, a skipped slot and a repeat', () => {
    const c = wizard(3);
    const [a, b] = evo(1);
    const first = applySavantSpell(c, 0, a);
    expect(savantSpellIds(first)).toEqual([a]);
    expect(applySavantSpell(c, 0, abj1)).toBe(c);
    expect(applySavantSpell(c, 1, a)).toBe(c);
    const level3 = evo(3)[0];
    expect(applySavantSpell(c, 0, level3)).toBe(c);
    expect(applySavantSpell(first, 1, a)).toBe(first);
    const second = applySavantSpell(first, 1, b);
    expect(savantSpellIds(second)).toEqual([a, b]);
    expect(applySavantSpell(second, 2, evo(1)[2])).toBe(second);
  });

  it('refuses a spell another source already grants, naming it', () => {
    const [a] = evo(1);
    const c = wizard(3, { spellcasting: { byClass: { wizard: { spellbook: [a] } } } as never });
    expect(applySavantSpell(c, 0, a)).toBe(c);
    expect(savantOptions(c, 0).find((o) => o.spell.id === a)?.blockedBy).toMatch(/Wizard/);
  });

  it('keeps a chosen spell unless the retraining house rule is on', () => {
    const [a, b] = evo(1);
    const first = applySavantSpell(wizard(3), 0, a);
    expect(applySavantSpell(first, 0, b)).toBe(first);
    const retrain = { ...first, houseRules: { retraining: true } } as Character;
    expect(savantSpellIds(applySavantSpell(retrain, 0, b))).toEqual([b]);
  });

  it('later picks may be of the new slot level (level 3 at Wizard 5)', () => {
    const [a, b] = evo(1);
    let c = wizard(5);
    c = applySavantSpell(applySavantSpell(c, 0, a), 1, b);
    const third = evo(3)[0];
    expect(savantSpellIds(applySavantSpell(c, 2, third))).toEqual([a, b, third]);
  });

  it('does not count toward the spellbook allowance and can be prepared', () => {
    const [a] = evo(1);
    const c = applySavantSpell(wizard(3), 0, a);
    expect(c.spellcasting?.byClass?.wizard?.spellbook ?? []).toEqual([]);
    expect(wizardBookIds(c, 'wizard', [])).toContain(a);
    const entry = c.classes![0];
    expect(isSpellLegalForEntry(c, entry, 'prepared', a)).toBe(true);
    expect(characterDuplicateFlags(c).filter((f) => f.kind === 'spell')).toEqual([]);
  });

  it('is owed until chosen (completeness row)', () => {
    const [a, b] = evo(1);
    const start = wizard(3);
    expect(characterCompleteness(start).find((i) => i.id === 'savant-spells')).toMatchObject({ have: 0, need: 2, severity: 'required', fix: { page: 'spells', anchor: 'savant-spells' } });
    const done = applySavantSpell(applySavantSpell(start, 0, a), 1, b);
    expect(ids(done)).not.toContain('savant-spells');
    expect(ids(wizard(3, {}, null))).not.toContain('savant-spells');
    // 'Bring me to level N' leaves picks owed: a level up adds one more.
    expect(characterCompleteness({ ...done, level: 5, classes: [{ ...done.classes![0], level: 5 }] }).find((i) => i.id === 'savant-spells')).toMatchObject({ have: 2, need: 3 });
  });

  it('old saves load unchanged and the sanitizer drops junk', () => {
    const old = wizard(3);
    expect(importFromJSON(JSON.stringify(old)).character?.spellcasting).toEqual(old.spellcasting);
    const sc = { savantSpells: ['nonsense', evo(1)[0], evo(1)[0], 7] };
    sanitizeSavantSpells(sc);
    expect(sc.savantSpells).toEqual([evo(1)[0]]);
    const empty = { savantSpells: 'x' };
    sanitizeSavantSpells(empty);
    expect('savantSpells' in empty).toBe(false);
  });
});