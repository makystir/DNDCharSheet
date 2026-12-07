import { describe, expect, it } from 'vitest';
import { LANGUAGES, rollStandardLanguage, standardLanguageForRoll } from '../languages';

// PHB 2024 p.37 Standard Languages d12 table: 1 Common Sign Language, 2 Draconic, 3-4 Dwarvish,
// 5-6 Elvish, 7 Giant, 8 Gnomish, 9 Goblin, 10-11 Halfling, 12 Orc. Common has no die value.
const EXPECTED = [
  'common-sign-language',
  'draconic',
  'dwarvish',
  'dwarvish',
  'elvish',
  'elvish',
  'giant',
  'gnomish',
  'goblin',
  'halfling',
  'halfling',
  'orc',
];

/** An rng that makes `Math.floor(rng() * 12) + 1` equal each value in turn. */
const rngFor = (...rolls: number[]) => {
  let i = 0;
  return () => (rolls[Math.min(i++, rolls.length - 1)] - 1) / 12 + 0.01;
};

describe('Roll a language (FLOW-06)', () => {
  it('maps every d12 value to the printed row, and values off the die to nothing', () => {
    EXPECTED.forEach((id, i) => expect(standardLanguageForRoll(i + 1)).toBe(id));
    expect(standardLanguageForRoll(0)).toBeUndefined();
    expect(standardLanguageForRoll(13)).toBeUndefined();
  });

  it('only ever produces languages the creation list offers (never Common)', () => {
    expect(new Set(EXPECTED)).toEqual(new Set(LANGUAGES));
  });

  it('returns the rolled value and its language', () => {
    expect(rollStandardLanguage(rngFor(11), [])).toEqual({ roll: 11, language: 'halfling' });
  });

  it('rolls again when the language is already known', () => {
    expect(rollStandardLanguage(rngFor(3, 4, 12), ['dwarvish'])).toEqual({ roll: 12, language: 'orc' });
  });

  it('returns nothing when every language is already known', () => {
    expect(rollStandardLanguage(rngFor(1), LANGUAGES)).toBeUndefined();
  });
});
