import { describe, expect, it } from 'vitest';
import { spellsForClass, type SpellId } from '../../data/spells';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { canCastAsRitual, castSpellAsRitual } from '../cast-spell';

/**
 * PHB 2024 "Casting Without Slots" > "Rituals" (p.235): a spell with the Ritual tag can be cast as a Ritual,
 * which expends no slot, if the caster has it prepared. The rule belongs to the spell tag, not to a class.
 */
const CASTERS = ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'] as const;

function caster(classId: (typeof CASTERS)[number], prepared: SpellId[]): Character {
  return {
    ...createCharacter('Caster'),
    level: 5,
    classes: [{ id: classId, level: 5 }],
    // A Wizard prepares only from its spellbook, so the prepared spells are scribed there too.
    spellcasting: { byClass: { [classId]: { cantrips: [], prepared, ...(classId === 'wizard' ? { spellbook: prepared } : {}) } } },
  } as unknown as Character;
}

describe('ritual casting is general (p.235)', () => {
  it.each(CASTERS)('a %s with a Ritual-tagged spell prepared can cast it as a Ritual', (classId) => {
    const ritual = spellsForClass(classId).find((s) => s.ritual && s.level > 0);
    expect(ritual, `${classId} has a Ritual spell on its list`).toBeDefined();
    const id = ritual!.id as SpellId;
    expect(canCastAsRitual(caster(classId, [id]), id)).toBe(true);
    const out = castSpellAsRitual(caster(classId, [id]), id);
    expect(out?.message).toContain('no spell slot');
    // Not prepared: no Ritual (only the Wizard spellbook can skip preparing).
    if (classId !== 'wizard') expect(canCastAsRitual(caster(classId, []), id)).toBe(false);
  });

  it('a Ranger can ritual cast Alarm and a Paladin has no per-class barrier', () => {
    expect(canCastAsRitual(caster('ranger', ['alarm']), 'alarm')).toBe(true);
    expect(canCastAsRitual(caster('paladin', ['detect-magic']), 'detect-magic')).toBe(true);
  });

  it('a non-Ritual spell is never a Ritual, prepared or not', () => {
    expect(canCastAsRitual(caster('paladin', ['bless']), 'bless')).toBe(false);
  });

  it('the Wizard still casts a spellbook Ritual spell without preparing it (Ritual Adept)', () => {
    const wizard = {
      ...caster('wizard', []),
      spellcasting: { byClass: { wizard: { cantrips: [], prepared: [], spellbook: ['find-familiar'] } } },
    } as unknown as Character;
    expect(canCastAsRitual(wizard, 'find-familiar')).toBe(true);
  });
});
