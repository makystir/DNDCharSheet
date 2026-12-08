/**
 * Option lists for the class-feature choice pickers: id, display name, a
 * paraphrased summary and the source citation, for every choice group in
 * class-choices.ts. Pure; the UI renders these without knowing the catalogs.
 *
 * Spell Mastery (Wizard 18, PHB 2024 L7479-7483): a level 1 and a level 2 spell
 * from the spellbook with a casting time of an action. Signature Spells
 * (Wizard 20, L7489-7491): level 3 spells from the spellbook. Both are offered
 * from the Wizard spellbook only.
 */

import { wizardBookIds } from './savant-core';
import type { Character, ClassChoiceKey } from '../types/character';
import { SKILLS } from '../types/character';
import { getSpell } from '../data/spells';
import { INVOCATION_CATALOG } from '../data/invocations';
import { METAMAGIC_CATALOG } from '../data/metamagic';
import { MANEUVER_CATALOG } from '../data/maneuvers';
import { INVOCATION_FULL_TEXT, MANEUVER_FULL_TEXT, METAMAGIC_FULL_TEXT } from '../data/option-full-text';
import {
  ARTISANS_TOOLS,
  BLESSED_STRIKES_OPTIONS,
  DIVINE_ORDER_OPTIONS,
  ELEMENTAL_FURY_OPTIONS,
  MUSICAL_INSTRUMENTS,
  PRIMAL_ORDER_OPTIONS,
  SUBCLASS_PICK_OPTIONS,
} from '../data/class-options';
import { choiceOptionIds, spellChoiceEligible } from './class-choices';
import { chosenLandType, landSpellIds, landTypeOptions } from './class-choice-effects';
import { pickOptions, proficienciesAlreadyGranted, proficiencyKey, toolNameForOption } from './proficiency-granted';

export interface ChoiceOptionView {
  id: string;
  name: string;
  summary: string;
  source: string;
}

/** Every Artisan's Tools and Musical Instrument: the full list of the tool kind a tool pick can fall back to. */
const ALL_TOOL_OPTIONS = [...ARTISANS_TOOLS, ...MUSICAL_INSTRUMENTS];

/** What a skill or tool choice group can still supply (see `pickOptions` in proficiency-granted.ts). */
export interface ChoicePool {
  kind: 'skill' | 'tool';
  /** The group's own option ids the character does not already have (its own picks count as free). */
  ownFree: string[];
  /** Every id of the group's own list. */
  ownAll: string[];
  /** Ids of the same kind outside the own list that are free, offered when the own list runs short. */
  replacementIds: string[];
  /** The picks that can actually be made: never above `needed`, never above what is pickable. */
  effectiveNeed: number;
  /** How many picks may be replacements. */
  replacementsAllowed: number;
  note?: string;
}

/**
 * The pool of a skill or tool choice group with `needed` picks owed, or undefined for any other group. A pick
 * the character already has from another source is not offered; when the own list runs short the remaining
 * picks open to the full list of the kind (house rule "Replacement proficiency when a list is exhausted") or
 * the requirement is lowered when the rule is off.
 */
export function choicePool(character: Character, key: ClassChoiceKey, needed: number): ChoicePool | undefined {
  const own = choiceOptionIds(key);
  if (own === undefined) return undefined;
  const excluding = [`class-choice:${key}`];
  switch (key) {
    case 'barbarian.primalKnowledge':
    case 'fighter.studentOfWarSkill':
    case 'bard.loreSkills':
    case 'ranger.glamourSkill': {
      const r = pickOptions(character, 'skill', own, needed, excluding);
      return { kind: 'skill', ownFree: r.options, ownAll: [...own], replacementIds: r.replacementOptions, effectiveNeed: r.effectiveNeed, replacementsAllowed: r.replacementsAllowed, note: r.note };
    }
    case 'bard.instruments':
    case 'bard.multiclassInstrument':
    case 'monk.tool':
    case 'fighter.studentOfWarTool': {
      const nameOf = (id: string): string => toolNameForOption(id) ?? id;
      const idOf = new Map(ALL_TOOL_OPTIONS.map((t) => [proficiencyKey(t.name), t.id]));
      const r = pickOptions(character, 'tool', own.map(nameOf), needed, excluding, ALL_TOOL_OPTIONS.map((t) => t.name));
      const toId = (name: string): string => idOf.get(proficiencyKey(name)) ?? name;
      return { kind: 'tool', ownFree: r.options.map(toId), ownAll: [...own], replacementIds: r.replacementOptions.map(toId), effectiveNeed: r.effectiveNeed, replacementsAllowed: r.replacementsAllowed, note: r.note };
    }
    default:
      return undefined;
  }
}

/** The replacement rows of a skill or tool group: entries outside its own list, free to take once the list is exhausted. */
export function choiceReplacementViews(character: Character, key: ClassChoiceKey, needed: number): ChoiceOptionView[] {
  const pool = choicePool(character, key, needed);
  if (!pool || pool.replacementIds.length === 0) return [];
  if (pool.kind === 'skill') {
    return pool.replacementIds.map((id) => ({ id, name: skillName(id), summary: 'Skill proficiency.', source: 'PHB 2024' }));
  }
  return ALL_TOOL_OPTIONS.filter((t) => pool.replacementIds.includes(t.id)).map((t) => ({ id: t.id, name: t.name, summary: 'Tool proficiency.', source: t.source }));
}

/** "3: Blur, Burning Hands, Fire Bolt; 5: Fireball; ..." for a land type (all rows, for the picker). */
function landSpellSummary(landId: string): string {
  const land = landTypeOptions().find((o) => o.id === landId);
  return (land?.spells ?? [])
    .map((row) => `${row.level}: ${row.spells.map((id) => getSpell(id)?.name ?? id).join(', ')}`)
    .join('; ');
}

/**
 * The chosen land's spells already granted at the Druid's level, as names (for the
 * read-only display next to the chosen land type). Empty when no land is chosen.
 */
export function landGrantedSpellNames(character: Character): string[] {
  const druid = (character.classes ?? []).find((e) => e.id === 'druid' && e.subclassId === 'land');
  if (!druid) return [];
  return landSpellIds(chosenLandType(character), druid.level).map((id) => getSpell(id)?.name ?? id);
}

const skillName = (id: string): string => SKILLS.find((s) => s.id === id)?.name ?? id;

/**
 * The options of a skill or tool choice that another source already grants, by option id with the
 * source in words ("your Soldier background"). A pick there would be wasted, so the pickers disable
 * the option and show the reason (wizard audit Q2). Empty for every other kind of choice. The
 * choice's own picks are left out, so a pick never blocks itself.
 */
export function choiceOptionUnavailable(character: Character, key: ClassChoiceKey): Record<string, string> {
  const out: Record<string, string> = {};
  const excluding = [`class-choice:${key}`];
  switch (key) {
    case 'barbarian.primalKnowledge':
    case 'fighter.studentOfWarSkill':
    case 'bard.loreSkills':
    case 'ranger.glamourSkill': {
      const granted = proficienciesAlreadyGranted(character, 'skill', excluding);
      for (const option of choiceOptionViews(character, key)) {
        const source = granted[option.id as keyof typeof granted];
        if (source !== undefined) out[option.id] = source;
      }
      return out;
    }
    case 'bard.instruments':
    case 'bard.multiclassInstrument':
    case 'monk.tool':
    case 'fighter.studentOfWarTool': {
      const granted = proficienciesAlreadyGranted(character, 'tool', excluding);
      for (const option of choiceOptionViews(character, key)) {
        const source = granted[proficiencyKey(option.name)];
        if (source !== undefined) out[option.id] = source;
      }
      return out;
    }
    default:
      return out;
  }
}

/** The pickable options for one choice group (spell groups depend on the character). */
export function choiceOptionViews(character: Character, key: ClassChoiceKey): ChoiceOptionView[] {
  switch (key) {
    case 'sorcerer.metamagic':
      return Object.values(METAMAGIC_CATALOG).map((m) => ({
        id: m.id,
        name: m.name,
        summary: `${m.cost} Sorcery Point${m.cost === 1 ? '' : 's'}. ${METAMAGIC_FULL_TEXT[m.id] ?? m.summary}`,
        source: m.source,
      }));
    case 'warlock.invocations':
      return Object.values(INVOCATION_CATALOG).map((i) => ({
        id: i.id,
        name: i.name,
        summary: INVOCATION_FULL_TEXT[i.id] ?? i.summary,
        source: i.source,
      }));
    case 'fighter.maneuvers':
      return Object.values(MANEUVER_CATALOG).map((m) => ({ id: m.id, name: m.name, summary: MANEUVER_FULL_TEXT[m.id] ?? m.summary, source: m.source }));
    case 'cleric.divineOrder':
      return DIVINE_ORDER_OPTIONS.map((o) => ({ id: o.id, name: o.name, summary: o.summary, source: o.source }));
    case 'druid.primalOrder':
      return PRIMAL_ORDER_OPTIONS.map((o) => ({ id: o.id, name: o.name, summary: o.summary, source: o.source }));
    case 'cleric.blessedStrikes':
      return BLESSED_STRIKES_OPTIONS.map((o) => ({ id: o.id, name: o.name, summary: o.summary, source: o.source }));
    case 'druid.elementalFury':
      return ELEMENTAL_FURY_OPTIONS.map((o) => ({ id: o.id, name: o.name, summary: o.summary, source: o.source }));
    case 'ranger.huntersPrey':
    case 'ranger.defensiveTactics':
    case 'ranger.primalCompanion':
    case 'barbarian.aspectOfTheWilds':
    case 'sorcerer.elementalAffinity':
    case 'ranger.glamourSkill': {
      const group = {
        'ranger.huntersPrey': 'huntersPrey',
        'ranger.defensiveTactics': 'defensiveTactics',
        'ranger.primalCompanion': 'primalCompanion',
        'barbarian.aspectOfTheWilds': 'aspectOfTheWilds',
        'sorcerer.elementalAffinity': 'elementalAffinity',
        'ranger.glamourSkill': 'glamourSkill',
      } as const;
      return SUBCLASS_PICK_OPTIONS[group[key]].map((o) => ({ id: o.id, name: o.name, summary: o.summary, source: o.source }));
    }
    case 'druid.landType':
      return landTypeOptions().map((o) => ({
        id: o.id,
        name: o.name,
        summary: `Always-prepared Circle spells by Druid level: ${landSpellSummary(o.id)}.`,
        source: 'PHB 2024 "Circle of the Land: Circle of the Land Spells" (L3860-3890)',
      }));
    case 'fighter.studentOfWarTool':
      return ARTISANS_TOOLS.map((t) => ({ id: t.id, name: t.name, summary: "Artisan's Tools proficiency.", source: t.source }));
    case 'bard.instruments':
    case 'bard.multiclassInstrument':
      return MUSICAL_INSTRUMENTS.map((t) => ({ id: t.id, name: t.name, summary: 'Musical Instrument proficiency.', source: t.source }));
    case 'monk.tool':
      return [
        ...ARTISANS_TOOLS.map((t) => ({ id: t.id, name: t.name, summary: "Artisan's Tools proficiency.", source: t.source })),
        ...MUSICAL_INSTRUMENTS.map((t) => ({ id: t.id, name: t.name, summary: 'Musical Instrument proficiency.', source: t.source })),
      ];
    case 'barbarian.primalKnowledge':
    case 'fighter.studentOfWarSkill':
    case 'bard.loreSkills':
      return (choiceOptionIds(key) ?? []).map((id) => ({
        id,
        name: skillName(id),
        summary: 'Skill proficiency.',
        source: 'PHB 2024',
      }));
    case 'wizard.spellMastery':
    case 'wizard.signatureSpells': {
      const book = wizardBookIds(character, 'wizard', character.spellcasting?.byClass?.wizard?.spellbook ?? []);
      return book.flatMap((id) => {
        const spell = getSpell(id);
        if (!spell || !spellChoiceEligible(key, spell.level, spell.castingTime)) return [];
        return [{ id: spell.id, name: spell.name, summary: `Level ${spell.level} spell in your spellbook.`, source: 'PHB 2024 Wizard' }];
      });
    }
  }
}
