import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { vitalsSummary } from '../vitals-summary';

function wizard(overrides: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Caster'),
    level: 3,
    classes: [{ id: 'wizard', level: 3 }],
    ...overrides,
  };
}

describe('vitalsSummary', () => {
  it('reports Hit Points, Temp HP and no slots for a character without spells', () => {
    const c = { ...createCharacter('Tester'), hpMax: 30, currentHp: 12, tempHp: 4 };
    const v = vitalsSummary(c);
    expect(v.hp).toBe(12);
    expect(v.max).toBe(30);
    expect(v.temp).toBe(4);
    expect(v.slots).toEqual([]);
    expect(v.concentrationName).toBeUndefined();
  });

  it('has no maximum when none is set', () => {
    const v = vitalsSummary(createCharacter('Blank'));
    expect(v.max).toBeUndefined();
  });

  it('lists slot groups with how many are left (a level 3 Wizard has 4 level 1 and 2 level 2 slots)', () => {
    const c = wizard({ spellcasting: { slotsExpended: { 1: 1, 2: 2 } } });
    const v = vitalsSummary(c);
    expect(v.slots).toEqual([
      { label: 'Level 1', remaining: 3, max: 4 },
      { label: 'Level 2', remaining: 0, max: 2 },
    ]);
  });

  it('names the spell being concentrated on', () => {
    const v = vitalsSummary(wizard({ concentration: { spellId: 'fog-cloud' } }));
    expect(v.concentrationName).toBe('Fog Cloud');
  });

  it('adds Pact Magic as its own group after the levelled slots', () => {
    const c = {
      ...createCharacter('Lock'),
      level: 3,
      classes: [{ id: 'warlock', level: 3 }],
    } as Character;
    const v = vitalsSummary(c);
    const pact = v.slots.find((s) => s.label.startsWith('Pact Magic'));
    expect(pact).toBeDefined();
    expect(pact?.remaining).toBe(pact?.max);
  });
});
