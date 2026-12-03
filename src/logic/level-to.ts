/**
 * "Bring me to level N" (player-improvements O16): advance a character several levels in one action.
 *
 * This is NOT a second level-up engine. Every level is gained through the existing single-level functions in
 * logic/advancement.ts (`levelUpOnce` -> applyLevelUp / applyMulticlassLevel), so HP records, spell reconcile, log
 * entries and the class-by-class rules are exactly those of a normal level-up. The choices each level owes (feat
 * slot, subclass, spell picks, ...) are read from logic/pending-choices.ts and answered afterwards with the same
 * components the Advancement page already uses; nothing is invented here.
 *
 * Rules (PHB 2024, Docs/PlayersHandbook.md): "Gaining a Level" (L2011-2026) and the Character Advancement table
 * (L1982-2003): levels are gained one at a time up to 20. The XP rule (optional) permits a level only when the XP
 * total has reached its threshold, so in XP mode the target is capped at xpToLevel(xp).
 */
import type { Character } from '../types/character';
import { getClass } from '../data/classes';
import { clampLevel, MAX_LEVEL } from './abilities';
import {
  applyLevelUp,
  applyMulticlassLevel,
  canLevelUp,
  levelingMode,
  characterXp,
  xpToLevel,
  type HpChoice,
} from './advancement';
import { allClasses, resolveClasses } from './classes';
import { pendingChoices } from './pending-choices';
import { spellPickLabel } from './spell-picks-pending';

/** Gain ONE level in `classId` (default: the single/primary class). The shared single-level step. */
export function levelUpOnce(
  character: Character,
  classId: string | undefined,
  choice: HpChoice,
  timestamp: number,
): Character | null {
  if (classId !== undefined && resolveClasses(character).length >= 2) {
    return applyMulticlassLevel(character, classId, choice, timestamp);
  }
  return applyLevelUp(character, choice, timestamp);
}

/** The highest level "bring me to" may target: 20 in milestone mode, the XP-permitted level in XP mode. */
export function maxLevelTarget(character: Character): number {
  const level = clampLevel(character.level);
  if (levelingMode(character) === 'milestone') return MAX_LEVEL;
  return Math.max(level, xpToLevel(characterXp(character)));
}

/** What one level in the plan owes the player (labels of choices that are new at that level). */
export interface LevelPlanStep {
  /** The total character level gained by this step. */
  level: number;
  classId: string | undefined;
  className: string;
  /** Plain-language names of the choices this level adds, e.g. "Subclass". */
  owed: string[];
}

export interface LevelPlan {
  target: number;
  steps: LevelPlanStep[];
  /** Set when nothing can be planned (target not above the current level, or XP mode without enough XP). */
  blockedReason?: string;
}

/** Counts of every owed choice, keyed by a display label. */
function owedCounts(character: Character): Map<string, number> {
  const p = pendingChoices(character);
  const counts = new Map<string, number>();
  const add = (label: string, n: number) => {
    if (n > 0) counts.set(label, (counts.get(label) ?? 0) + n);
  };
  add('Feat or Ability Score Improvement', p.unfilledFeatLevels.length);
  add('Subclass', p.subclassDue ? 1 : 0);
  add('Fighting Style', p.unfilledFightingStyles.length);
  add('Expertise', p.expertise.remaining);
  add('Languages', p.languagePicks.remaining);
  for (const status of p.classChoices) add(status.label, status.remaining);
  add('Multiclass proficiency picks', p.pendingMulticlassCount);
  for (const item of p.spellPicks) add(spellPickLabel(item), Math.max(0, item.need - item.have));
  return counts;
}

/**
 * Walk from the current level to `target`, one level at a time with the fixed HP value, collecting the choices
 * each level owes. Pure; the character is never changed. `classId` picks the class that gains every level for a
 * multiclass character (a single-class character always advances its one class).
 */
export function planLevelsTo(character: Character, target: number, classId?: string): LevelPlan {
  const goal = Math.min(clampLevel(target), maxLevelTarget(character));
  const level = clampLevel(character.level);
  if (goal <= level) {
    const xpBlocked = levelingMode(character) === 'xp' && !canLevelUp(character) && level < MAX_LEVEL;
    return {
      target: goal,
      steps: [],
      blockedReason: xpBlocked ? 'Not enough XP for the next level.' : 'Pick a level above the current one.',
    };
  }
  const steps: LevelPlanStep[] = [];
  let current = character;
  let before = owedCounts(current);
  while (clampLevel(current.level) < goal) {
    const targetId = resolveTarget(current, classId);
    const next = levelUpOnce(current, targetId, { mode: 'fixed' }, 0);
    if (next === null) break;
    const after = owedCounts(next);
    const owed: string[] = [];
    for (const [label, count] of after) {
      const gained = count - (before.get(label) ?? 0);
      if (gained > 0) owed.push(gained > 1 ? `${label} (${gained})` : label);
    }
    steps.push({
      level: clampLevel(next.level),
      classId: targetId,
      className: (targetId !== undefined ? getClass(targetId)?.name : undefined) ?? 'Class',
      owed,
    });
    current = next;
    before = after;
  }
  return { target: goal, steps };
}

/** The class that gains the level: the chosen one when the character is multiclass, else undefined (single class). */
function resolveTarget(character: Character, classId: string | undefined): string | undefined {
  const held = allClasses(character);
  if (held.length < 2) return undefined;
  return held.some((e) => e.id === classId) ? classId : held[0].id;
}

/**
 * Gain every level up to `target` in one pure step (the caller commits it with ONE onChange, so it is one undo
 * entry). `hp` returns the HP choice for each level and the Hit Die of the class that gains it, so the caller
 * decides fixed vs rolled (houseRules.rolledHp) without this module rolling dice. Returns null when no level
 * could be gained.
 */
export function applyLevelsTo(
  character: Character,
  target: number,
  options: {
    classId?: string;
    hp: (level: number, hitDie: number | undefined) => HpChoice;
    timestamp: number;
  },
): Character | null {
  const goal = Math.min(clampLevel(target), maxLevelTarget(character));
  let current = character;
  let gained = 0;
  while (clampLevel(current.level) < goal) {
    const targetId = resolveTarget(current, options.classId);
    const nextLevel = clampLevel(current.level) + 1;
    const hitDie = getClass(targetId ?? allClasses(current)[0]?.id ?? '')?.hitDie;
    const next = levelUpOnce(current, targetId, options.hp(nextLevel, hitDie), options.timestamp);
    if (next === null) break;
    current = next;
    gained += 1;
  }
  return gained > 0 ? current : null;
}
