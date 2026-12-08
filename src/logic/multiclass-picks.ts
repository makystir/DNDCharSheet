/**
 * Multiclass proficiency picks (D&D 5.5e / 2024): a class taken as a NON-INITIAL
 * class grants a reduced proficiency set, and some of it is a choice.
 *
 * PHB 2024 "Multiclassing: Proficiencies" (L2104-ish) and each class's "As a
 * Multiclass Character" entry: Bard (one skill of your choice + one Musical
 * Instrument, L2716), Ranger (one skill from the Ranger list, L5364), Rogue (one
 * skill from the Rogue list, L5875-5877; Thieves' Tools is fixed, not a pick).
 * The data lives in ClassData.multiclassProficiencies.
 *
 * Skills are stored in the existing ClassEntry.skillChoices (classGrantedSkills
 * already unions them); the Bard instrument is stored in
 * classChoices['bard.multiclassInstrument']. Over-allocation is a warning, never
 * a block. Pure.
 */

import type { Character, SkillId } from '../types/character';
import { SKILLS } from '../types/character';
import { resolveClasses } from './classes';
import { choicePool } from './class-choice-options';
import { acceptPick, pickOptions } from './proficiency-granted';

export interface MulticlassPick {
  classId: string;
  kind: 'skill' | 'instrument';
  owed: number;
  chosen: number;
  remaining: number;
  over: number;
  /** Skill picks: the allowed skills (the class list, or every skill for 'any'). */
  from?: readonly SkillId[];
  /** Skill picks: the free class-list skills not already granted, then the replacements (house rule), see pickOptions. */
  options?: readonly SkillId[];
  replacementOptions?: readonly SkillId[];
  /** Explains a replacement or a lowered requirement. */
  note?: string;
}

/** Owed / chosen multiclass skill and instrument picks for every non-initial class. */
export function multiclassPickStatus(character: Character): MulticlassPick[] {
  const picks: MulticlassPick[] = [];
  for (const { entry, data, initial } of resolveClasses(character)) {
    if (initial) continue;
    const mc = data.multiclassProficiencies;
    if (mc.skills > 0) {
      const list = data.skillChoices.from;
      const from: readonly SkillId[] = Array.isArray(list) ? list : SKILLS.map((s) => s.id);
      // Skills the character already has are not offered; a short class list opens to any skill (house rule).
      const source = `class-skills:${entry.id}`;
      const pool = pickOptions(character, 'skill', from, mc.skills, [source]);
      // Own-list picks always count (over-picking is a warning); replacements only up to what the list is short by.
      const picked = entry.skillChoices ?? [];
      const replacementsPicked = picked.filter((id) => (pool.replacementOptions as readonly string[]).includes(id)).length;
      const chosen = picked.filter((id) => from.includes(id)).length + Math.min(replacementsPicked, pool.replacementsAllowed);
      picks.push({
        classId: entry.id,
        kind: 'skill',
        owed: pool.effectiveNeed,
        chosen,
        remaining: Math.max(0, pool.effectiveNeed - chosen),
        over: Math.max(0, (entry.skillChoices ?? []).length - pool.effectiveNeed),
        from,
        options: pool.options as SkillId[],
        replacementOptions: pool.replacementOptions as SkillId[],
        ...(pool.note ? { note: pool.note } : {}),
      });
    }
    if ((mc.tools as readonly string[]).includes('musical-instrument')) {
      const chosen = character.classChoices?.['bard.multiclassInstrument']?.length ?? 0;
      // A tool the character already has is not offered; with none free the pick opens to any tool (house rule).
      const pool = choicePool(character, 'bard.multiclassInstrument', 1);
      const owed = pool ? pool.effectiveNeed : 1;
      picks.push({
        classId: entry.id,
        kind: 'instrument',
        owed,
        chosen,
        remaining: Math.max(0, owed - chosen),
        over: Math.max(0, chosen - owed),
        ...(pool?.note ? { note: pool.note } : {}),
      });
    }
  }
  return picks;
}

/** Multiclass picks still to make. */
export function pendingMulticlassPicks(character: Character): MulticlassPick[] {
  return multiclassPickStatus(character).filter((p) => p.remaining > 0);
}

/**
 * Add or remove a multiclass skill pick on class entry `classId`. Adding a skill another source already grants
 * (background, species, feats, class feature choices, another class) or one the class does not offer returns the
 * character unchanged (wizard audit Q2); removing is always allowed.
 */
export function setMulticlassSkill(character: Character, classId: string, skill: SkillId, on: boolean): Character {
  const entry = (character.classes ?? []).find((e) => e.id === classId);
  if (!entry) return character;
  const current: SkillId[] = entry.skillChoices ?? [];
  if (on) {
    if (current.includes(skill)) return character;
    const data = resolveClasses(character).find((c) => c.entry.id === classId)?.data;
    const list = data?.skillChoices.from;
    const own: SkillId[] = Array.isArray(list) ? list : SKILLS.map((s) => s.id);
    // An own-list skill, or a replacement once the class list has no unused skill left (house rule).
    if (acceptPick(character, 'skill', current, skill, own, data?.multiclassProficiencies.skills ?? 0, [`class-skills:${classId}`]) === undefined) return character;
  }
  const next = on ? [...current, skill] : current.filter((s) => s !== skill);
  return {
    ...character,
    classes: (character.classes ?? []).map((e) => (e.id === classId ? { ...e, skillChoices: next.length > 0 ? next : undefined } : e)),
  };
}
