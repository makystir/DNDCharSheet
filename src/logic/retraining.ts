/**
 * Retraining house rule (player improvements O21): swap a class skill proficiency, or swap a subclass.
 *
 * Tasha's 2020 (5e, 2014 rules), Chapter 1 "Character Options" (Docs/TashasCauldronOfEverything.md, near
 * "CHANGING A SKILL" and "CHANGING YOUR SUBCLASS"). Optional, opt-in (houseRules.retraining), off by default.
 * Compatibility with the 2024 rules is not stated by either book; it is flagged in the resolution log only.
 *
 * - Changing a Skill: replace a skill proficiency with another skill proficiency offered by your class at 1st
 *   level. A convenient time is a level that grants Ability Score Improvement (advice only, so not enforced).
 *   The DM approves it. No cost is printed.
 * - Changing Your Subclass: with the DM's approval, when you would normally gain a new subclass feature, choose
 *   another subclass of the class and replace all old subclass features. Training Time: a number of days equal
 *   to twice your new level in the class; the DM might also require money, typically 100 gp times your new
 *   level. Returning to a subclass you previously held: no gold, and the time is halved.
 *
 * Nothing here charges coins on its own: `payRetrainingGold` is a separate step the player chooses.
 */
import type { Character, ClassEntry, SkillId } from '../types/character';
import { SKILLS } from '../types/character';
import type { ClassId, SubclassId } from '../data/classes';
import { applyCurrencyDelta, validateDelta, ZERO_CURRENCY } from './currency';
import { characterCoins } from './encumbrance';
import { appendLogEntry, setSubclassAt } from './advancement';
import { resolveClasses } from './classes';
import { proficienciesAlreadyGranted } from './proficiency-granted';
import { effectiveSkillTraining } from './skills';
import type { Breakdown } from './breakdown';

/** Tasha's 2020 "Training Time": days = twice the new level in the class. */
export const SUBCLASS_SWAP_DAYS_PER_LEVEL = 2;
/** Tasha's 2020 "Training Time": cost is typically 100 gp times the new level. */
export const SUBCLASS_SWAP_GP_PER_LEVEL = 100;

/** Whether the opt-in retraining rule is on (absent = off). */
export function retrainingEnabled(character: Character): boolean {
  return character.houseRules?.retraining === true;
}

export interface SkillSwapOption {
  classIndex: number;
  classId: ClassId;
  className: string;
  /** The class skill proficiency that would be replaced. */
  current: SkillId;
  /** Skills the class offers at 1st level that no source already grants. */
  replacements: SkillId[];
  /** Offered skills left out because another source already grants them, with that source in words. */
  blocked: { id: SkillId; source: string }[];
}

/** Every class skill pick that could be swapped, with its allowed replacements. Empty when the rule is off. */
export function skillSwapOptions(character: Character): SkillSwapOption[] {
  if (!retrainingEnabled(character)) return [];
  const options: SkillSwapOption[] = [];
  resolveClasses(character).forEach(({ entry, data }, classIndex) => {
    const from = data.skillChoices.from;
    const offered: SkillId[] = from === 'any' ? SKILLS.map((s) => s.id) : from;
    const granted = proficienciesAlreadyGranted(character, 'skill');
    const replacements = offered.filter((id) => granted[id] === undefined && !effectiveSkillTraining(character, id).proficient);
    for (const current of entry.skillChoices ?? []) {
      if (replacements.length === 0) continue;
      const blocked = offered.flatMap((id) => (granted[id] === undefined || id === current ? [] : [{ id, source: granted[id] as string }]));
      options.push({ classIndex, classId: data.id as ClassId, className: data.name, current, replacements, blocked });
    }
  });
  return options;
}

/** Replace one class skill pick with another the class offers. Unchanged when the swap is not allowed. */
export function applySkillSwap(character: Character, classIndex: number, from: SkillId, to: SkillId): Character {
  const option = skillSwapOptions(character).find((o) => o.classIndex === classIndex && o.current === from);
  if (option === undefined || !option.replacements.includes(to)) return character;
  const classes = (character.classes ?? []).map((e, i): ClassEntry =>
    i === classIndex ? { ...e, skillChoices: (e.skillChoices ?? []).map((s) => (s === from ? to : s)) } : e,
  );
  return { ...character, classes };
}

export interface SubclassSwapPreview {
  /** The class level the training is priced on (Tasha's "your new level in the class"). */
  level: number;
  /** True when the new subclass was held before (no gold, half the time). */
  returning: boolean;
  days: Breakdown;
  gp: Breakdown;
}

/**
 * Days and gold for swapping the subclass of class entry `classIndex` to `newSubclass`. Null when there is no
 * current subclass to swap away from, the class has not reached its subclass level, or the target is the
 * current or an unknown subclass.
 */
export function subclassSwapPreview(
  character: Character,
  classIndex: number,
  newSubclass: SubclassId | string,
): SubclassSwapPreview | null {
  if (!retrainingEnabled(character)) return null;
  const resolved = resolveClasses(character)[classIndex];
  if (resolved === undefined) return null;
  const { entry, data } = resolved;
  if (entry.subclassId === undefined || entry.subclassId === newSubclass) return null;
  if (entry.level < data.subclassLevel) return null;
  if (!data.subclasses.some((s) => s.id === newSubclass)) return null;
  const level = entry.level;
  const returning = (character.advancement?.formerSubclasses ?? []).includes(newSubclass as SubclassId);
  const baseDays = SUBCLASS_SWAP_DAYS_PER_LEVEL * level;
  const baseGp = SUBCLASS_SWAP_GP_PER_LEVEL * level;
  const days: Breakdown = {
    total: returning ? baseDays / 2 : baseDays,
    components: [{ label: `${SUBCLASS_SWAP_DAYS_PER_LEVEL} days x level ${level}`, value: baseDays }],
  };
  const gp: Breakdown = {
    total: returning ? 0 : baseGp,
    components: [{ label: `${SUBCLASS_SWAP_GP_PER_LEVEL} gp x level ${level}`, value: baseGp }],
    note: 'Typical cost; your DM sets what is actually required.',
  };
  if (returning) {
    days.components.push({ label: 'Returning to a former subclass: half the time', value: -baseDays / 2 });
    gp.components.push({ label: 'Returning to a former subclass: no gold', value: -baseGp });
  }
  return { level, returning, days, gp };
}

/**
 * Swap the subclass of class entry `classIndex` through the existing subclass path (all old subclass features
 * go, the new ones apply), remember the old subclass for the "returning" discount, and log it. The character is
 * unchanged when the preview is not available. Coins are not touched.
 */
export function applySubclassSwap(
  character: Character,
  classIndex: number,
  newSubclass: SubclassId | string,
  timestamp: number,
): Character {
  const preview = subclassSwapPreview(character, classIndex, newSubclass);
  const resolved = resolveClasses(character)[classIndex];
  if (preview === null || resolved === undefined || resolved.entry.subclassId === undefined) return character;
  const oldId = resolved.entry.subclassId;
  const nameOf = (id: string) => resolved.data.subclasses.find((s) => s.id === id)?.name ?? id;
  const swapped = setSubclassAt(character, classIndex, newSubclass);
  const former = swapped.advancement?.formerSubclasses ?? [];
  const withFormer: Character = {
    ...swapped,
    advancement: { ...swapped.advancement, formerSubclasses: former.includes(oldId) ? former : [...former, oldId] },
  };
  return appendLogEntry(withFormer, {
    timestamp,
    kind: 'subclass',
    level: resolved.entry.level,
    detail: `${resolved.data.name}: subclass changed from ${nameOf(oldId)} to ${nameOf(newSubclass)} (retraining, ${preview.days.total} days, ${preview.gp.total} gp)`,
  });
}

export type PayGoldResult = { ok: true; character: Character } | { ok: false; have: number };

/** Pay `gp` gold pieces from the purse (gold only, no conversion). Chosen by the player; never automatic. */
export function payRetrainingGold(character: Character, gp: number): PayGoldResult {
  const coins = characterCoins(character);
  const delta = { ...ZERO_CURRENCY, gp: -gp };
  if (!validateDelta(coins, delta)) return { ok: false, have: coins.gp };
  return { ok: true, character: { ...character, coins: applyCurrencyDelta(character.coins ?? ZERO_CURRENCY, delta) } };
}
