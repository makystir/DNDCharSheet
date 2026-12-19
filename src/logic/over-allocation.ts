/**
 * Picks held beyond what the class grants (assistant nudge audit G-04): more prepared spells, cantrips or spellbook spells than
 * the class table allows, more class-choice picks than the grant (Metamagic, Eldritch Invocations, Maneuvers, ...), more Weapon
 * Mastery weapons than the cap, and more Expertise, feature languages or multiclass picks than owed. It can happen after Level
 * Undo, a class change, an import or an edited file.
 *
 * Each group reports how many picks are over. The app never removes a pick itself: the completeness model turns each into a
 * recommended "N more than your class allows, remove N" item that links to the picker (PHB 2024 class feature tables give the
 * counts; the existing `over` fields of the choice, Expertise, language and multiclass modules already compute the surplus).
 * Pure.
 */

import type { Character } from '../types/character';
import { getClass } from '../data/classes';
import { choiceStatus } from './class-choices';
import { allClasses, primaryClass } from './classes';
import { expertiseStatus } from './expertise';
import { languagePicksStatus } from './language-picks';
import { multiclassPickStatus } from './multiclass-picks';
import { spellPickCounts } from './starting-choices';
import { masteryChoices } from './weapon-mastery';

export interface OverAllocation {
  /** Stable id suffix: `choice:<key>`, `spells:<kind>:<classId>`, `mastery`, `expertise`, `feature-languages`, `multiclass:<classId>:<kind>`. */
  id: string;
  /** What is over, e.g. "Metamagic options" or "Wizard prepared spells". */
  label: string;
  /** Picks held (valid ones) and picks the class grants. */
  have: number;
  need: number;
  /** How many to remove (`have - need`, at least 1). */
  over: number;
  classId?: string;
  /** Where the picker is, the same anchors the under-allocation items use. */
  page: 'advancement' | 'spells' | 'character';
  subTab?: string;
  anchor: string;
}

const SPELL_LABEL = { cantrips: 'cantrips', spellbook: 'spellbook spells', prepared: 'prepared spells' } as const;

/** Every group of the character that holds more picks than it is owed, in a stable order. */
export function overAllocations(character: Character): OverAllocation[] {
  const out: OverAllocation[] = [];
  const classes = allClasses(character);
  if (classes.length === 0) return out;
  const initialId = primaryClass(character)?.id;
  const multi = classes.length >= 2;

  for (const status of choiceStatus(character)) {
    if (status.over <= 0) continue;
    out.push({
      id: `choice:${status.key}`,
      label: status.label,
      have: status.chosen,
      need: status.owed,
      over: status.over,
      page: 'advancement',
      anchor: 'class-choices',
    });
  }

  for (const count of spellPickCounts(character)) {
    if (count.kind === 'class-skills' || count.have <= count.need) continue;
    const classId = count.classId ?? initialId ?? '';
    const className = getClass(classId)?.name;
    out.push({
      id: `spells:${count.kind}:${classId}`,
      label: `${className ? `${className} ` : multi && count.className ? `${count.className} ` : ''}${SPELL_LABEL[count.kind]}`,
      have: count.have,
      need: count.need,
      over: count.have - count.need,
      ...(classId ? { classId } : {}),
      page: 'spells',
      subTab: 'prepared',
      anchor: `spell-picks-${classId}-${count.kind}`,
    });
  }

  // Weapon Mastery: only a class that has the feature shows the chooser where the extras can be removed.
  const mastery = masteryChoices(character);
  if (mastery.cap > 0 && mastery.chosen.length > mastery.cap) {
    out.push({
      id: 'mastery',
      label: 'Weapon Mastery weapons',
      have: mastery.chosen.length,
      need: mastery.cap,
      over: mastery.chosen.length - mastery.cap,
      page: 'character',
      subTab: 'build',
      anchor: 'weapon-mastery',
    });
  }

  // Expertise, feature languages and multiclass picks are removed from the Choices Pending card, where their notes are shown.
  const expertise = expertiseStatus(character);
  if (expertise.over > 0) {
    out.push({
      id: 'expertise',
      label: 'Expertise skills',
      have: expertise.chosen,
      need: expertise.owed,
      over: expertise.over,
      page: 'advancement',
      anchor: 'choices-pending',
    });
  }
  const languages = languagePicksStatus(character);
  if (languages.over > 0) {
    out.push({
      id: 'feature-languages',
      label: 'Feature languages',
      have: languages.chosen,
      need: languages.owed,
      over: languages.over,
      page: 'advancement',
      anchor: 'choices-pending',
    });
  }
  for (const pick of multiclassPickStatus(character)) {
    if (pick.over <= 0) continue;
    const className = getClass(pick.classId)?.name ?? pick.classId;
    out.push({
      id: `multiclass:${pick.classId}:${pick.kind}`,
      label: `${className} multiclass ${pick.kind === 'skill' ? 'skills' : 'instruments'}`,
      have: pick.chosen,
      need: pick.owed,
      over: pick.over,
      classId: pick.classId,
      page: 'advancement',
      anchor: 'choices-pending',
    });
  }
  return out;
}
