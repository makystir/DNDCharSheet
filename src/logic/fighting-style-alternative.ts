/**
 * The Fighting Style alternatives: Paladin "Blessed Warrior" and Ranger "Druidic Warrior".
 *
 * RULES (PHB 2024, verified on the page text layer and the OCR):
 *  - Paladin, Level 2 Fighting Style (p.110): "You gain a Fighting Style feat of your choice.
 *    Instead of choosing one of those feats, you can choose the option below. Blessed Warrior.
 *    You learn two Cleric cantrips of your choice. Guidance and Sacred Flame are recommended.
 *    The chosen cantrips count as Paladin spells for you, and Charisma is your spellcasting
 *    ability for them. Whenever you gain a Paladin level, you can replace one of these
 *    cantrips with another Cleric cantrip."
 *  - Ranger, Level 2 Fighting Style (p.120): the same with Druid cantrips, "Guidance and Starry
 *    Wisp are recommended", the cantrips count as Ranger spells, and Wisdom is the ability.
 *
 * Only the choice is stored (`Character.fightingStyleAlternatives[slotKey]`); the cantrips are
 * derived into the class's known cantrips (known-spells.ts) and a granted source
 * (granted-spells.ts). The class's own cantrips-known number is not touched: the book grants
 * these cantrips through the style, and the Paladin and Ranger tables have no cantrips column.
 *
 * Pure: no React, no storage.
 */
import { getSpell, spellsForClass, type SpellId } from '../data/spells';
import type { Ability, Character } from '../types/character';

export type FightingStyleAlternativeKind = 'blessed-warrior' | 'druidic-warrior';

export interface FightingStyleAlternativeDef {
  kind: FightingStyleAlternativeKind;
  name: string;
  /** The class whose Fighting Style feature offers it (and whose spells the cantrips count as). */
  classId: string;
  /** The class whose list the two cantrips come from. */
  listClassId: string;
  listName: string;
  ability: Ability;
  /** Page of the rule, for citations. */
  page: number;
  recommended: SpellId[];
  /** The book's benefit text (PHB 2024), shown in the tooltip. */
  benefit: string;
}

/** Cantrips the alternative grants (PHB 2024 pp.110 and 120). */
export const FIGHTING_STYLE_ALTERNATIVE_CANTRIPS = 2;

const DEFS: FightingStyleAlternativeDef[] = [
  {
    kind: 'blessed-warrior',
    name: 'Blessed Warrior',
    classId: 'paladin',
    listClassId: 'cleric',
    listName: 'Cleric',
    ability: 'cha',
    page: 110,
    recommended: ['guidance', 'sacred-flame'] as SpellId[],
    benefit:
      'You learn two Cleric cantrips of your choice. Guidance and Sacred Flame are recommended. The chosen cantrips count as Paladin spells for you, and Charisma is your spellcasting ability for them. Whenever you gain a Paladin level, you can replace one of these cantrips with another Cleric cantrip.',
  },
  {
    kind: 'druidic-warrior',
    name: 'Druidic Warrior',
    classId: 'ranger',
    listClassId: 'druid',
    listName: 'Druid',
    ability: 'wis',
    page: 120,
    recommended: ['guidance', 'starry-wisp'] as SpellId[],
    benefit:
      'You learn two Druid cantrips of your choice. Guidance and Starry Wisp are recommended. The chosen cantrips count as Ranger spells for you, and Wisdom is your spellcasting ability for them. Whenever you gain a Ranger level, you can replace one of these cantrips with another Druid cantrip.',
  },
];

/** Tooltip content for the alternative: the book's full benefit text, never truncated. */
export function alternativeTooltip(def: FightingStyleAlternativeDef): { title: string; sections: { label: string; text: string }[] } {
  return {
    title: def.name,
    sections: [
      { label: 'Category', text: `Fighting Style alternative (${def.classId === 'paladin' ? 'Paladin' : 'Ranger'}), instead of a Fighting Style feat` },
      { label: 'Benefit', text: def.benefit },
    ],
  };
}

/** The alternative a class's own Fighting Style slot offers, or undefined (Fighter, subclass slots). */
export function fightingStyleAlternativeFor(classId: string, slotKey: string): FightingStyleAlternativeDef | undefined {
  return slotKey === classId ? DEFS.find((d) => d.classId === classId) : undefined;
}

export function getFightingStyleAlternativeDef(kind: string): FightingStyleAlternativeDef | undefined {
  return DEFS.find((d) => d.kind === kind);
}

/** The level 0 spells on the list the alternative draws from. */
export function alternativeCantripPool(def: FightingStyleAlternativeDef): SpellId[] {
  return spellsForClass(def.listClassId)
    .filter((s) => s.level === 0)
    .map((s) => s.id);
}

/** The stored cantrips, cleaned: real cantrips of the right list, no duplicates, at most two. */
export function cleanAlternativeCantrips(def: FightingStyleAlternativeDef, ids: readonly unknown[] | undefined): SpellId[] {
  const pool = new Set(alternativeCantripPool(def));
  const out: SpellId[] = [];
  for (const id of ids ?? []) {
    if (typeof id === 'string' && pool.has(id as SpellId) && getSpell(id)?.level === 0 && !out.includes(id as SpellId)) {
      if (out.length < FIGHTING_STYLE_ALTERNATIVE_CANTRIPS) out.push(id as SpellId);
    }
  }
  return out;
}

export interface FightingStyleAlternativeChoice {
  def: FightingStyleAlternativeDef;
  cantrips: SpellId[];
}

/** The alternative recorded for a slot, with cleaned cantrips; undefined when none (or the slot offers none). */
export function recordedAlternative(
  character: Character,
  classId: string,
  slotKey: string,
): FightingStyleAlternativeChoice | undefined {
  const stored = character.fightingStyleAlternatives?.[slotKey];
  const def = fightingStyleAlternativeFor(classId, slotKey);
  if (!stored || !def || stored.kind !== def.kind) return undefined;
  return { def, cantrips: cleanAlternativeCantrips(def, stored.cantrips) };
}

/** Record (or with `undefined` clear) the alternative for a slot. Returns a new Character. */
export function setFightingStyleAlternative(
  character: Character,
  slotKey: string,
  choice: { kind: FightingStyleAlternativeKind; cantrips: SpellId[] } | undefined,
): Character {
  const { [slotKey]: _previous, ...rest } = character.fightingStyleAlternatives ?? {};
  const next = choice ? { ...rest, [slotKey]: { kind: choice.kind, cantrips: [...choice.cantrips] } } : rest;
  const { fightingStyleAlternatives: _drop, ...others } = character;
  return Object.keys(next).length > 0 ? { ...others, fightingStyleAlternatives: next } : (others as Character);
}

/**
 * The cantrips Blessed Warrior or Druidic Warrior grants for one class (each counts as a spell of
 * that class, PHB 2024 pp.110 and 120). Empty for any other class.
 */
export function alternativeCantripsForClass(character: Character, classId: string): SpellId[] {
  const out: SpellId[] = [];
  for (const [slotKey, stored] of Object.entries(character.fightingStyleAlternatives ?? {})) {
    if (slotKey !== classId) continue;
    const def = fightingStyleAlternativeFor(classId, slotKey);
    if (def && stored.kind === def.kind) out.push(...cleanAlternativeCantrips(def, stored.cantrips));
  }
  return out;
}

/**
 * Normalise the optional `fightingStyleAlternatives` of an untrusted character, in place: only a
 * known kind on the class that offers it survives, with real cantrips of the right list (at most
 * two). An empty record is removed. Old saves have no field and load unchanged.
 */
export function sanitizeFightingStyleAlternatives(character: unknown): void {
  if (!character || typeof character !== 'object' || Array.isArray(character)) return;
  const c = character as Record<string, unknown>;
  if (!('fightingStyleAlternatives' in c)) return;
  const raw = c.fightingStyleAlternatives;
  const out: Record<string, { kind: FightingStyleAlternativeKind; cantrips: string[] }> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [slotKey, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const v = value as Record<string, unknown>;
      const def = DEFS.find((d) => d.kind === v.kind && d.classId === slotKey);
      if (!def) continue;
      out[slotKey] = {
        kind: def.kind,
        cantrips: cleanAlternativeCantrips(def, Array.isArray(v.cantrips) ? v.cantrips : []),
      };
    }
  }
  if (Object.keys(out).length === 0) delete c.fightingStyleAlternatives;
  else c.fightingStyleAlternatives = out;
}
