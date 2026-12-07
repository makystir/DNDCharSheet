/**
 * CLER-09: stored cantrips never exceed the class cap plus the Thaumaturge /
 * Magician extra cantrip (PHB 2024 Cleric "Divine Order", Druid "Primal Order").
 */
import { describe, it, expect } from 'vitest';
import type { Character } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
import type { SpellId } from '../../data/spells';
import { extraCantrips } from '../class-choice-effects';
import { startingChoicesFor } from '../starting-choices';
import { capCantripPicks } from '../starting-spells';

const ids = (...n: string[]) => n as SpellId[];

function capFor(classId: 'cleric' | 'druid', choiceKey: string, order: string): number {
  const c: Character = {
    ...BLANK_CHARACTER,
    level: 1,
    classes: [{ id: classId, level: 1 }],
    classChoices: { [choiceKey]: [order] },
  };
  return (startingChoicesFor(classId)?.spells?.cantrips ?? 0) + extraCantrips(c, classId);
}

describe('cantrip cap with the order choice', () => {
  it('Protector 3, Thaumaturge 4', () => {
    expect(capFor('cleric', 'cleric.divineOrder', 'protector')).toBe(3);
    expect(capFor('cleric', 'cleric.divineOrder', 'thaumaturge')).toBe(4);
  });

  it('Warden 2, Magician 3', () => {
    expect(capFor('druid', 'druid.primalOrder', 'warden')).toBe(2);
    expect(capFor('druid', 'druid.primalOrder', 'magician')).toBe(3);
  });
});

describe('capCantripPicks', () => {
  it('trims four picks to three when the order changes to Protector', () => {
    expect(capCantripPicks(ids('a', 'b', 'c', 'd'), [], 3)).toEqual(ids('a', 'b', 'c'));
  });

  it('keeps picks unchanged under the cap', () => {
    expect(capCantripPicks(ids('a', 'b', 'c', 'd'), [], 4)).toEqual(ids('a', 'b', 'c', 'd'));
  });

  it('keeps required cantrips and counts them toward the cap', () => {
    expect(capCantripPicks(ids('a', 'req', 'b', 'c'), ids('req'), 3)).toEqual(ids('a', 'req', 'b'));
  });
});