import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { ONE_SLOT_PER_TURN_REMINDER, castSpell, isBonusActionSpell } from '../cast-spell';
import { castSlotOptions } from '../spell-slot-spend';

/** Level 3 Wizard: four level 1 and two level 2 slots (PHB 2024 Wizard Features). */
function wizard(overrides: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Caster'),
    level: 3,
    classes: [{ id: 'wizard', level: 3 }],
    spellcasting: {
      byClass: { wizard: { cantrips: ['fire-bolt'], spellbook: ['magic-missile', 'expeditious-retreat'], prepared: ['magic-missile', 'expeditious-retreat'] } },
    },
    ...overrides,
  };
}

describe('castSpell', () => {
  it('spends the lowest valid slot when no slot is chosen', () => {
    const out = castSpell(wizard(), 'magic-missile')!;
    expect(out.character.spellcasting?.slotsExpended?.[1]).toBe(1);
    expect(out.message).toBe('Cast Magic Missile with a level 1 slot.');
  });

  it('spends the chosen higher slot (upcast) and only that slot', () => {
    const c = wizard();
    const choice = castSlotOptions(c, 1).find((o) => o.level === 2)!;
    const out = castSpell(c, 'magic-missile', choice)!;
    expect(out.character.spellcasting?.slotsExpended?.[2]).toBe(1);
    expect(out.character.spellcasting?.slotsExpended?.[1] ?? 0).toBe(0);
    expect(out.message).toBe('Cast Magic Missile with a level 2 slot.');
  });

  it('casts a cantrip without a slot', () => {
    const out = castSpell(wizard(), 'fire-bolt')!;
    expect(out.character.spellcasting?.slotsExpended).toBeUndefined();
    expect(out.message).toBe('Cast Fire Bolt.');
  });

  it('returns null for an unknown spell or when no slot can cast it', () => {
    expect(castSpell(wizard(), 'not-a-spell')).toBeNull();
    expect(castSpell(wizard({ spellcasting: { ...wizard().spellcasting, slotsExpended: { 1: 4, 2: 2 } } }), 'magic-missile')).toBeNull();
  });

  it('adds the one-slot-per-turn reminder only for a Bonus Action spell cast with a slot', () => {
    expect(castSpell(wizard(), 'magic-missile')!.message).not.toContain(ONE_SLOT_PER_TURN_REMINDER);
    expect(castSpell(wizard(), 'expeditious-retreat')!.message).toContain(ONE_SLOT_PER_TURN_REMINDER);
    expect(isBonusActionSpell('Bonus Action, which you take immediately after hitting')).toBe(true);
    expect(isBonusActionSpell('Action')).toBe(false);
  });
});
