/**
 * Ability modifiers that class features add to a spell's damage roll (attack-entries audit item 2).
 *
 * Each feature is its own labelled row. The row is listed, with 0, when the spell qualifies by the book's wording and
 * the character has levels in the class that can have the feature but does not have it (a Wizard sees the Evoker
 * row, a Fighter sees none). A spell that cannot qualify, or a character with no such class, gets no row.
 *
 * Rules (PHB 2024, Docs/PlayersHandbook.md):
 * - Agonizing Blast (L6908-6914): "Choose one of your known Warlock cantrips that deals damage. You can add your
 *   Charisma modifier to that spell's damage rolls." Every damage roll of that cantrip (each Eldritch Blast beam).
 * - Cleric Blessed Strikes, Potent Spellcasting (L3266): "Add your Wisdom modifier to the damage you deal with
 *   any Cleric cantrip." Cleric level 7.
 * - Druid Elemental Fury, Potent Spellcasting (L3726): "Add your Wisdom modifier to the damage you deal with
 *   any Druid cantrip." Druid level 7.
 * - Evoker, Empowered Evocation (L7746): "Whenever you cast a Wizard spell from the Evocation school, you can add
 *   your Intelligence modifier to one damage roll of that spell." Wizard level 10.
 * - Draconic Sorcery, Elemental Affinity (L6677-6681): "when you cast a spell that deals damage of that type, you
 *   can add your Charisma modifier to one damage roll of that spell." Sorcerer level 6.
 * - Celestial Patron, Radiant Soul (L7258-7260): "Once per turn, when a spell you cast deals Radiant or Fire damage,
 *   you can add your Charisma modifier to that spell's damage against one of the spell's targets." Warlock level 6.
 *
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import type { DamageType } from '../data/damage-types';
import { getSpell } from '../data/spells';
import { abilityModifier } from './abilities';
import { entrySubclass, resolveClasses } from './classes';
import { effectiveAbilityScores } from './feats';
import { knownWarlockCantrips } from './invocation-params';
import { parseInvocationEntry } from './class-choices';

export type SpellDamageModifierId =
  | 'agonizing-blast'
  | 'potent-spellcasting-cleric'
  | 'potent-spellcasting-druid'
  | 'empowered-evocation'
  | 'elemental-affinity'
  | 'radiant-soul';

export interface SpellDamageModifier {
  id: SpellDamageModifierId;
  /** Breakdown label, e.g. 'Cha mod (Agonizing Blast)'. */
  label: string;
  /** The amount added: the ability modifier when the character has the feature and it applies, else 0. */
  value: number;
  /** Every damage roll of the spell, or one damage roll only. */
  scope: 'every-roll' | 'one-roll';
  /** Indexes (in the plan's hit order) of the damage rolls that get the amount. */
  hitIndexes: number[];
}

const FEATURE_CHOICE_KEYS = {
  cleric: 'cleric.blessedStrikes',
  druid: 'druid.elementalFury',
} as const;

const AFFINITY_TYPES: readonly DamageType[] = ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison'];

function mod(character: Character, ability: 'int' | 'wis' | 'cha'): number {
  return abilityModifier(effectiveAbilityScores(character)[ability]);
}

const hasClass = (character: Character, classId: string): boolean =>
  resolveClasses(character).some((c) => c.data.id === classId);

/** The class entry for `classId` at or above `level`, with its resolved subclass id. */
function entryAt(character: Character, classId: string, level: number) {
  const found = resolveClasses(character).find((c) => c.data.id === classId && c.entry.level >= level);
  return found ? { entry: found.entry, subclassId: entrySubclass(found.entry)?.id } : undefined;
}

/**
 * The modifier rows for a spell whose damage rolls have `hitTypes` (one per roll, in order). A cantrip
 * only qualifies for the cantrip features; the school and spell list come from the spell catalog.
 */
export function spellDamageModifiers(
  character: Character,
  spellId: string,
  hitTypes: readonly DamageType[],
): SpellDamageModifier[] {
  const spell = getSpell(spellId);
  if (!spell || hitTypes.length === 0) return [];
  const all = hitTypes.map((_, i) => i);
  const rows: SpellDamageModifier[] = [];
  const onList = (classId: string) => (spell.classes as readonly string[]).includes(classId);

  // Agonizing Blast: PHB L6912. Stored as the entry "agonizing-blast#<cantripId>" in warlock.invocations.
  if (spell.level === 0 && onList('warlock') && hasClass(character, 'warlock')) {
    const held = (character.classChoices?.['warlock.invocations'] ?? []).some((e) => {
      const p = parseInvocationEntry(e);
      return p.id === 'agonizing-blast' && p.param === spellId && (knownWarlockCantrips(character) as string[]).includes(spellId);
    });
    rows.push({
      id: 'agonizing-blast',
      label: 'Cha mod (Agonizing Blast)',
      value: held ? mod(character, 'cha') : 0,
      scope: 'every-roll',
      hitIndexes: all,
    });
  }

  // Potent Spellcasting: Cleric PHB L3266 and Druid PHB L3726, both from class level 7.
  for (const classId of ['cleric', 'druid'] as const) {
    if (spell.level !== 0 || !onList(classId) || !hasClass(character, classId)) continue;
    const entry = entryAt(character, classId, 7);
    const held = !!entry && (character.classChoices?.[FEATURE_CHOICE_KEYS[classId]] ?? []).includes('potent-spellcasting');
    rows.push({
      id: classId === 'cleric' ? 'potent-spellcasting-cleric' : 'potent-spellcasting-druid',
      label: `Wis mod (${classId === 'cleric' ? 'Cleric' : 'Druid'} Potent Spellcasting)`,
      value: held ? mod(character, 'wis') : 0,
      scope: 'every-roll',
      hitIndexes: all,
    });
  }

  // Empowered Evocation: PHB L7746, Evoker, Wizard level 10, a Wizard spell of the Evocation school.
  if (spell.school === 'evocation' && onList('wizard') && hasClass(character, 'wizard')) {
    const e = entryAt(character, 'wizard', 10);
    rows.push({
      id: 'empowered-evocation',
      label: 'Int mod (Empowered Evocation, one roll)',
      value: e?.subclassId === 'evoker' ? mod(character, 'int') : 0,
      scope: 'one-roll',
      hitIndexes: [0],
    });
  }

  // Elemental Affinity: PHB L6677-6681, Draconic Sorcery, Sorcerer level 6, one roll of a spell of the chosen type.
  const affinityHits = all.filter((i) => AFFINITY_TYPES.includes(hitTypes[i]));
  if (affinityHits.length > 0 && hasClass(character, 'sorcerer')) {
    const e = entryAt(character, 'sorcerer', 6);
    const chosen = e?.subclassId === 'draconic' ? (character.classChoices?.['sorcerer.elementalAffinity'] ?? [])[0] : undefined;
    const matching = affinityHits.filter((i) => hitTypes[i].toLowerCase() === chosen);
    rows.push({
      id: 'elemental-affinity',
      label: `Cha mod (Elemental Affinity${chosen ? `: ${chosen[0].toUpperCase()}${chosen.slice(1)}` : ''}, one roll)`,
      value: matching.length > 0 ? mod(character, 'cha') : 0,
      scope: 'one-roll',
      hitIndexes: matching.length > 0 ? [matching[0]] : [affinityHits[0]],
    });
  }

  // Radiant Soul: PHB L7258-7260, Celestial Patron, Warlock level 6, once per turn, Radiant or Fire damage.
  const soulHits = all.filter((i) => hitTypes[i] === 'Radiant' || hitTypes[i] === 'Fire');
  if (soulHits.length > 0 && hasClass(character, 'warlock')) {
    const e = entryAt(character, 'warlock', 6);
    rows.push({
      id: 'radiant-soul',
      label: 'Cha mod (Radiant Soul, once per turn, one target)',
      value: e?.subclassId === 'celestial' ? mod(character, 'cha') : 0,
      scope: 'one-roll',
      hitIndexes: [soulHits[0]],
    });
  }

  return rows;
}
