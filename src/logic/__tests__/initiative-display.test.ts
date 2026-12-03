import { describe, expect, it } from 'vitest';
import { characterInitiativeModifier } from '../initiative-roll';
import { initiativeBreakdown } from '../initiative';
import { effectiveAbilityScores } from '../feats';
import { exhaustionLevelOf } from '../conditions';
import { createCharacter } from '../../storage/character-store';

describe('initiative display vs roll (D12)', () => {
  // CombatRoundCard shows initiativeBreakdown (with Exhaustion) and rolls characterInitiativeModifier (the
  // d20 roll adds Exhaustion once, so the modifier excludes it). PHB 2024 Exhaustion: D20 Tests -2 x level.
  it.each([0, 1, 2, 3, 4, 5, 6])('displayed total = roll modifier + Exhaustion penalty at level %i', (level) => {
    const character = {
      ...createCharacter('Tester'),
      abilities: { ...createCharacter('Tester').abilities, dex: 16 },
      initiativeBonus: 2,
      exhaustionLevel: level,
    };
    const display = initiativeBreakdown(
      effectiveAbilityScores(character),
      character.initiativeBonus,
      exhaustionLevelOf(character),
    );
    expect(display.total).toBe(characterInitiativeModifier(character).total - 2 * level);
  });
});