import { describe, expect, it } from 'vitest';
import { spellsForClass, type SpellId } from '../../data/spells';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { canCastAsRitual, canCastQuickRitual, castSpellAsQuickRitual, castSpellAsRitual } from '../cast-spell';
import { applyFeatSpellPicks } from '../feat-spell-picks';
import { characterResources } from '../resources';
import type { FeatSelection } from '../../types/character';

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
/** PHB 2024 "Ritual Caster" feat (p.206), Quick Ritual: a prepared Ritual spell at its regular casting time, no slot, once per Long Rest. */
describe('Quick Ritual (Ritual Caster feat)', () => {
  const RC: FeatSelection = { featId: 'ritual-caster', level: 4, abilityIncreases: { wis: 1 } };
  const rituals = spellsForClass('wizard').filter((s) => s.ritual && s.level === 1).map((s) => s.id as SpellId);
  function withFeat(): Character {
    const base = { ...createCharacter('Fighter'), level: 4, classes: [{ id: 'fighter', level: 4 }], advancement: { feats: [RC] } } as unknown as Character;
    return applyFeatSpellPicks(base, RC, { cantrips: [], level1: rituals.slice(0, 2) });
  }
  it('casts a prepared Ritual spell with no slot, spends the one use, and refuses a second cast', () => {
    const c = withFeat();
    expect(canCastQuickRitual(c, rituals[0])).toBe(true);
    const out = castSpellAsQuickRitual(c, rituals[0]);
    expect(out?.message).toContain('regular casting time');
    expect(out?.message).not.toContain('+10 minutes');
    expect(out!.character.spellcasting?.slotsExpended).toBeUndefined();
    expect(characterResources(out!.character).find((s) => s.id === 'feat:ritual-caster.quick-ritual')?.remaining).toBe(0);
    expect(canCastQuickRitual(out!.character, rituals[0])).toBe(false);
    expect(castSpellAsQuickRitual(out!.character, rituals[0])).toBeNull();
  });
  it('is not offered without the feat or for a spell that is not prepared (a spellbook-only Ritual stays a normal Ritual)', () => {
    expect(canCastQuickRitual(createCharacter('None'), rituals[0])).toBe(false);
    const wizard = {
      ...caster('wizard', []),
      spellcasting: { byClass: { wizard: { cantrips: [], prepared: [], spellbook: ['find-familiar'] } } },
      advancement: { feats: [RC] },
    } as unknown as Character;
    expect(canCastAsRitual(wizard, 'find-familiar')).toBe(true);
    expect(canCastQuickRitual(wizard, 'find-familiar')).toBe(false);
  });
});