/**
 * "Save ends" helper for an active condition (UX report O36).
 *
 * Bookkeeping only. The PHB gives conditions no generic end-of-turn save (the
 * Conditions glossary, Docs/PlayersHandbook.md L1197-1216): a spell or feature's own
 * text says whether a saving throw ends its condition, with which ability and which
 * DC. The player types those two numbers from that text; this module stores them on
 * the condition (`saveAbility`, `saveDc`), compares a re-save to the DC, and never
 * decides by itself that a condition ends. The comparison is the D20 Test rule: a
 * total that equals or exceeds the DC succeeds (PHB 2024 "D20 Tests", L472-492). A
 * condition that makes the save an automatic failure (Paralyzed on a Strength or
 * Dexterity save, see logic/save-conditions.ts) is a failure whatever is rolled.
 */

import { ABILITIES } from '../types/character';
import type { Ability, ActiveCondition, Character } from '../types/character';
import type { ConditionId } from '../data/conditions';

export const MIN_SAVE_DC = 1;
export const MAX_SAVE_DC = 40;

/** True for a whole-number DC the helper accepts. */
export function isValidSaveDc(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_SAVE_DC && value <= MAX_SAVE_DC;
}

/** True for one of the six abilities. */
export function isSaveAbility(value: unknown): value is Ability {
  return typeof value === 'string' && (ABILITIES as readonly string[]).includes(value);
}

/**
 * Set or clear (with undefined) the save ability and DC of one stored condition.
 * An invalid value clears that field. Other conditions and fields are untouched.
 */
export function setConditionSave(
  character: Character,
  id: Exclude<ConditionId, 'exhaustion'>,
  patch: { saveAbility?: Ability | undefined; saveDc?: number | undefined },
): Character {
  const list = character.conditions ?? [];
  return {
    ...character,
    conditions: list.map((c): ActiveCondition => {
      if (c.id !== id) return c;
      const next: ActiveCondition = { ...c };
      if ('saveAbility' in patch) {
        if (isSaveAbility(patch.saveAbility)) next.saveAbility = patch.saveAbility;
        else delete next.saveAbility;
      }
      if ('saveDc' in patch) {
        if (isValidSaveDc(patch.saveDc)) next.saveDc = patch.saveDc;
        else delete next.saveDc;
      }
      return next;
    }),
  };
}

/** Whether a re-save succeeded: not an automatic failure and the total equals or exceeds the DC. */
export function saveEndsSucceeded(total: number, dc: number, autoFail: boolean): boolean {
  return !autoFail && total >= dc;
}

/** Clean `saveAbility` / `saveDc` on one untrusted condition entry: invalid values are dropped, the rest is untouched. */
export function sanitizeConditionSave(entry: Record<string, unknown>): Record<string, unknown> {
  if (!('saveAbility' in entry) && !('saveDc' in entry)) return entry;
  const { saveAbility, saveDc, ...rest } = entry;
  return {
    ...rest,
    ...(isSaveAbility(saveAbility) ? { saveAbility } : {}),
    ...(isValidSaveDc(saveDc) ? { saveDc } : {}),
  };
}
