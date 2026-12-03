import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import type { Character } from '../../types/character';
import { checkAdvice, checkConditionEffects } from '../check-conditions';
import { availableReactions } from '../reactions';
import {
  beginFight,
  nextRound,
  sanitizeCombat,
  toggleTurnChip,
  turnChipUsed,
} from '../combat-round';
import { sanitizeConditionDurations } from '../condition-duration';
import { isValidSaveDc, saveEndsSucceeded, setConditionSave } from '../save-ends';

const base = (): Character => createCharacter('Tester');
const withConditions = (...ids: string[]): Character =>
  ({ ...base(), conditions: ids.map((id) => ({ id })) }) as Character;

describe('check advice from conditions (O05)', () => {
  it('suggests Disadvantage on ability and skill checks while Poisoned', () => {
    const a = checkAdvice(withConditions('poisoned'), false);
    expect(a.mode).toBe('disadvantage');
    expect(a.hint).toContain('Poisoned');
  });

  it('suggests nothing without a condition', () => {
    expect(checkAdvice(base(), true)).toEqual({ mode: 'normal' });
  });

  it('Frightened gives Disadvantage only when the player ticks that the source is in sight', () => {
    const c = withConditions('frightened');
    expect(checkAdvice(c, false).mode).toBe('normal');
    expect(checkAdvice(c, true).mode).toBe('disadvantage');
    expect(checkConditionEffects(c).disadvantageWhileInSightFrom).toEqual(['Frightened']);
  });

  it('Blinded and Deafened add an automatic-failure note and never a suggestion', () => {
    const blind = checkAdvice(withConditions('blinded'), true);
    expect(blind.mode).toBe('normal');
    expect(blind.hint).toContain('requires sight');
    const deaf = checkAdvice(withConditions('deafened'), true);
    expect(deaf.mode).toBe('normal');
    expect(deaf.hint).toContain('requires hearing');
  });

  it('does not stack: Poisoned and Frightened in sight is still one Disadvantage', () => {
    expect(checkAdvice(withConditions('poisoned', 'frightened'), true).mode).toBe('disadvantage');
  });
});

describe('turn chips (O19)', () => {
  it('toggles each chip, starting the fight when none is on', () => {
    let c = base();
    expect(turnChipUsed(c, 'reactionUsed')).toBe(false);
    c = toggleTurnChip(c, 'reactionUsed');
    expect(c.combat).toEqual({ inCombat: true, round: 1, turn: { reactionUsed: true } });
    c = toggleTurnChip(c, 'moveUsed');
    expect(turnChipUsed(c, 'moveUsed')).toBe(true);
    c = toggleTurnChip(c, 'reactionUsed');
    c = toggleTurnChip(c, 'moveUsed');
    expect(c.combat?.turn).toBeUndefined();
  });

  it('Next round clears the chips and still counts the round', () => {
    let c = beginFight(base());
    c = toggleTurnChip(toggleTurnChip(c, 'actionUsed'), 'reactionUsed');
    const r = nextRound(c);
    expect(r.round).toBe(2);
    expect(r.character.combat?.turn).toBeUndefined();
    expect(turnChipUsed(r.character, 'actionUsed')).toBe(false);
  });

  it('the Reaction chip makes every listed Reaction say it is already used', () => {
    const c = toggleTurnChip(base(), 'reactionUsed');
    const list = availableReactions(c);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.unavailable === 'spent')).toBe(true);
    expect(availableReactions(toggleTurnChip(c, 'reactionUsed')).some((r) => r.unavailable === 'spent')).toBe(false);
  });
});

describe('old saves with the retired combat fields (Q1 cleanup)', () => {
  const legacy = {
    inCombat: true,
    round: 3,
    initiative: 14,
    combatants: [{ id: 'a', name: 'Orc', initiative: 12 }],
    activeIndex: 0,
    turn: { actionUsed: true, bonusUsed: false, reactionUsed: true, objectInteractionUsed: false, movementUsed: 20, dashes: 1 },
  };

  it('sanitizeCombat drops the retired fields and keeps the rest', () => {
    expect(sanitizeCombat(legacy)).toEqual({
      inCombat: true,
      round: 3,
      initiative: 14,
      turn: { actionUsed: true, reactionUsed: true },
    });
    expect(sanitizeCombat('x')).toBeUndefined();
    expect(sanitizeCombat({ round: 2 })).toBeUndefined();
  });

  it('an old save and an old share code (JSON) load, with the Reaction still spent', () => {
    const json = JSON.stringify({ ...base(), combat: legacy });
    const result = importFromJSON(json);
    expect(result.success).toBe(true);
    const combat = result.character?.combat as unknown as Record<string, unknown>;
    expect(combat.round).toBe(3);
    expect('combatants' in combat).toBe(false);
    expect('activeIndex' in combat).toBe(false);
    expect(availableReactions(result.character as Character)[0].unavailable).toBe('spent');
  });

  it('a save with no combat field loads unchanged', () => {
    const result = importFromJSON(JSON.stringify(base()));
    expect(result.success).toBe(true);
    expect(result.character?.combat).toBeUndefined();
  });
});

describe('Save ends helper (O36)', () => {
  it('stores and clears the save ability and DC on one condition', () => {
    let c = withConditions('frightened', 'poisoned');
    c = setConditionSave(c, 'frightened', { saveAbility: 'wis', saveDc: 14 });
    expect(c.conditions).toEqual([{ id: 'frightened', saveAbility: 'wis', saveDc: 14 }, { id: 'poisoned' }]);
    c = setConditionSave(c, 'frightened', { saveDc: undefined });
    expect(c.conditions?.[0]).toEqual({ id: 'frightened', saveAbility: 'wis' });
    expect(setConditionSave(c, 'frightened', { saveDc: 999 }).conditions?.[0].saveDc).toBeUndefined();
  });

  it('meets-or-beats succeeds, below fails, and an automatic failure always fails', () => {
    expect(saveEndsSucceeded(14, 14, false)).toBe(true);
    expect(saveEndsSucceeded(13, 14, false)).toBe(false);
    expect(saveEndsSucceeded(30, 14, true)).toBe(false);
    expect(isValidSaveDc(0)).toBe(false);
    expect(isValidSaveDc(15)).toBe(true);
  });

  it('sanitizer drops bad values, keeps good ones, and old entries load unchanged', () => {
    const out = sanitizeConditionDurations(
      [
        { id: 'frightened', saveAbility: 'wis', saveDc: 14 },
        { id: 'poisoned', saveAbility: 'luck', saveDc: 'high' },
        { id: 'prone', ends: 'until stood' },
      ],
      false,
    );
    expect(out).toEqual([
      { id: 'frightened', saveAbility: 'wis', saveDc: 14 },
      { id: 'poisoned' },
      { id: 'prone', ends: 'until stood' },
    ]);
  });

  it('an old save without the fields, and a save with them, both import', () => {
    const old = importFromJSON(JSON.stringify(withConditions('prone')));
    expect(old.character?.conditions).toEqual([{ id: 'prone' }]);
    const withSave = importFromJSON(
      JSON.stringify({ ...base(), conditions: [{ id: 'frightened', saveAbility: 'wis', saveDc: 13 }] }),
    );
    expect(withSave.character?.conditions).toEqual([{ id: 'frightened', saveAbility: 'wis', saveDc: 13 }]);
  });
});
