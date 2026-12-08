import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { applyLevelUp } from '../advancement';
import { applyLevelsTo, levelUpOnce, maxLevelTarget, planLevelsTo } from '../level-to';
import { pendingChoices } from '../pending-choices';

function level1(classId: 'fighter' | 'wizard'): Character {
  return {
    ...createCharacter('Tester'),
    level: 1,
    classes: [{ id: classId, level: 1 }],
    abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
  };
}

const fixed = () => ({ mode: 'fixed' as const });

describe('level-to (bring me to level N)', () => {
  it('brings a fighter from 1 to 5 through the single-level engine', () => {
    const start = level1('fighter');
    const result = applyLevelsTo(start, 5, { hp: fixed, timestamp: 7 });
    expect(result?.level).toBe(5);
    expect(result?.classes?.[0].level).toBe(5);
    // Identical to four single-level level-ups: the engine is shared, not forked.
    let stepwise: Character = start;
    for (let i = 0; i < 4; i += 1) stepwise = applyLevelUp(stepwise, { mode: 'fixed' }, 7) as Character;
    expect(result).toEqual(stepwise);
    // Every level has an HP record, so no HP choice is left owed.
    expect(pendingChoices(result as Character).unrecordedHpLevels).toEqual([]);
  });

  it('lists the choices each level owes: subclass at 3, feat at 4 (fighter)', () => {
    const plan = planLevelsTo(level1('fighter'), 5);
    expect(plan.steps.map((s) => s.level)).toEqual([2, 3, 4, 5]);
    expect(plan.steps[1].owed).toContain('Subclass');
    expect(plan.steps[2].owed).toContain('Feat or Ability Score Improvement');
    expect(plan.steps[0].owed).not.toContain('Subclass');
  });

  it('lists spell picks, subclass and the feat slot for a wizard, and leaves them owed after the batch', () => {
    const start = level1('wizard');
    const plan = planLevelsTo(start, 5);
    const all = plan.steps.flatMap((s) => s.owed);
    expect(plan.steps[1].owed).toContain('Subclass');
    expect(plan.steps[2].owed).toContain('Feat or Ability Score Improvement');
    expect(all.some((label) => /spell/i.test(label))).toBe(true);
    const result = applyLevelsTo(start, 5, { hp: fixed, timestamp: 1 }) as Character;
    const owed = pendingChoices(result);
    expect(owed.subclassDue).toEqual(['wizard']);
    expect(owed.unfilledFeatLevels).toEqual([4]);
    expect(owed.spellPicks.length).toBeGreaterThan(0);
  });

  it('does not change the character it plans from', () => {
    const start = level1('fighter');
    const copy = structuredClone(start);
    planLevelsTo(start, 5);
    expect(start).toEqual(copy);
  });

  it('records rolled HP per level when the caller supplies rolled faces', () => {
    const result = applyLevelsTo(level1('fighter'), 3, {
      hp: () => ({ mode: 'rolled', face: 3 }),
      timestamp: 1,
    }) as Character;
    const records = result.advancement?.levels ?? [];
    expect(records.map((r) => [r.level, r.hp?.mode, r.hp?.value])).toEqual([
      [2, 'rolled', 3],
      [3, 'rolled', 3],
    ]);
  });

  it('passes the leveled class Hit Die to the HP callback', () => {
    const dice: Array<number | undefined> = [];
    applyLevelsTo(level1('wizard'), 3, {
      hp: (_level, die) => {
        dice.push(die);
        return { mode: 'fixed' };
      },
      timestamp: 1,
    });
    expect(dice).toEqual([6, 6]);
  });

  it('advances the chosen class of a multiclass character', () => {
    const start: Character = {
      ...level1('fighter'),
      level: 4,
      classes: [
        { id: 'fighter', level: 3 },
        { id: 'wizard', level: 1 },
      ],
    };
    const result = applyLevelsTo(start, 6, { classId: 'wizard', hp: fixed, timestamp: 1 }) as Character;
    expect(result.level).toBe(6);
    expect(result.classes?.map((c) => [c.id, c.level])).toEqual([
      ['fighter', 3],
      ['wizard', 3],
    ]);
    const plan = planLevelsTo(start, 6, 'wizard');
    expect(plan.steps.map((s) => s.className)).toEqual(['Wizard', 'Wizard']);
  });

  it('caps at level 20 and, in XP mode, at the level the XP total permits', () => {
    const start = level1('fighter');
    expect(maxLevelTarget(start)).toBe(20);
    expect((applyLevelsTo(start, 99, { hp: fixed, timestamp: 1 }) as Character).level).toBe(20);
    const xp: Character = { ...start, advancement: { leveling: { mode: 'xp', xp: 900 } } };
    expect(maxLevelTarget(xp)).toBe(3);
    expect((applyLevelsTo(xp, 10, { hp: fixed, timestamp: 1 }) as Character).level).toBe(3);
    const poor: Character = { ...start, advancement: { leveling: { mode: 'xp', xp: 0 } } };
    expect(planLevelsTo(poor, 5).blockedReason).toBeDefined();
    expect(applyLevelsTo(poor, 5, { hp: fixed, timestamp: 1 })).toBeNull();
  });

  it('returns null when the target is not above the current level', () => {
    const start = level1('fighter');
    expect(applyLevelsTo(start, 1, { hp: fixed, timestamp: 1 })).toBeNull();
    expect(levelUpOnce(start, undefined, { mode: 'fixed' }, 1)?.level).toBe(2);
  });
});
