/**
 * Language model (D&D 5.5e / 2024), Stage A7 PART 1.
 *
 * In 2024 a species grants NO fixed languages: you know Common and choose
 * additional languages at creation, and a background's narrative/Origin feat
 * may contribute one (PHB 2024 "Choose Languages", Docs/PlayersHandbook.md
 * L1294). This module models that invariant: Common is ALWAYS known, appears
 * first, and is never duplicated; chosen + granted languages are unioned and
 * de-duplicated. All functions are pure.
 */

import type { Character } from '../types/character';
import { resolveClasses } from './classes';

/** The always-known base language (stored/compared lowercase). PHB 2024 L1294. */
export const COMMON_LANGUAGE = 'common';

/**
 * How many additional languages a character CHOOSES at creation beyond Common.
 *
 * PHB 2024 "Choose Languages" (Docs/PlayersHandbook.md L1627): "Your character
 * knows at least three languages: Common plus two languages you roll or choose
 * from the Standard Languages table." So creation grants Common + exactly TWO
 * chosen standard languages. ("Your class and other features might also give
 * you languages" — those are feature-driven grants applied elsewhere, NOT free
 * picks in the creation wizard, so the wizard caps the player's choice at this
 * number.)
 */
export const CREATION_LANGUAGE_CHOICES = 2;
/** How many creation languages count: distinct entries. The picker and the completeness item both use it. */
export const creationLanguagesPicked = (chosen: readonly string[]): number => new Set(chosen).size;

/**
 * Whether a set of chosen (non-Common) creation languages is valid: no more than
 * CREATION_LANGUAGE_CHOICES, none of them Common (Common is implicit), and no
 * duplicates. Pure. PHB 2024 "Choose Languages" (L1627).
 */
export function isLanguageSelectionValid(
  chosen: string[],
  max: number = CREATION_LANGUAGE_CHOICES,
): boolean {
  const keys = chosen.map((l) => l.trim().toLowerCase()).filter((k) => k.length > 0);
  if (keys.length > max) return false;
  if (keys.some((k) => k === COMMON_LANGUAGE)) return false;
  return new Set(keys).size === keys.length;
}

/**
 * The standard-language option list the creation UI offers (PHB 2024 "Languages"
 * table). Common is implicit (always known) and is intentionally NOT repeated
 * here as a choosable option. Values are lowercase ids; the UI title-cases them.
 */
// PHB 2024 "Languages" table (standard languages). Common is always known.
export const LANGUAGES: string[] = [
  'common-sign-language',
  'draconic',
  'dwarvish',
  'elvish',
  'giant',
  'gnomish',
  'goblin',
  'halfling',
  'orc',
];

/**
 * The Standard Languages table (PHB 2024 p.37 "Choose Languages", read from the page image). Common
 * has no die value ("-"), so only the nine others can be rolled. Each row is [low, high, id].
 */
export const STANDARD_LANGUAGE_D12: ReadonlyArray<readonly [number, number, string]> = [
  [1, 1, 'common-sign-language'],
  [2, 2, 'draconic'],
  [3, 4, 'dwarvish'],
  [5, 6, 'elvish'],
  [7, 7, 'giant'],
  [8, 8, 'gnomish'],
  [9, 9, 'goblin'],
  [10, 11, 'halfling'],
  [12, 12, 'orc'],
];

/** The language a d12 result gives on the Standard Languages table, or undefined for a value off the die. */
export function standardLanguageForRoll(d12: number): string | undefined {
  return STANDARD_LANGUAGE_D12.find(([low, high]) => d12 >= low && d12 <= high)?.[2];
}

/**
 * Roll a language: a d12 on the Standard Languages table. A result the character already has is rolled
 * again, because the book asks for two different languages ("two languages you roll or choose").
 * `rng` returns a float in [0, 1).
 */
export function rollStandardLanguage(rng: () => number, exclude: readonly string[]): { roll: number; language: string } | undefined {
  if (STANDARD_LANGUAGE_D12.every(([, , id]) => exclude.includes(id))) return undefined;
  for (;;) {
    const roll = Math.floor(rng() * 12) + 1;
    const language = standardLanguageForRoll(roll);
    if (language !== undefined && !exclude.includes(language)) return { roll, language };
  }
}
/**
 * Resolve the set of known languages: Common first (always, never duplicated),
 * then the union of `chosen` and any `granted` languages, de-duplicated while
 * preserving first-seen order. Comparison is case-insensitive on the stored
 * lowercase id; Common supplied again in either list is dropped.
 * PHB 2024 "Choose Languages" (L1294).
 */
export function resolveLanguages(chosen: string[], granted?: string[]): string[] {
  const result: string[] = [COMMON_LANGUAGE];
  const seen = new Set<string>([COMMON_LANGUAGE]);
  for (const lang of [...chosen, ...(granted ?? [])]) {
    const key = lang.trim().toLowerCase();
    if (key.length === 0 || seen.has(key)) continue;
    seen.add(key);
    result.push(lang.trim());
  }
  return result;
}

/**
 * The fixed, auto-granted language id for a base-class feature, keyed by the
 * feature's printed name, plus how many languages that feature lets the player
 * choose. Anchored to the actual feature ROWS in src/data/classes.ts (matched
 * by name + gated on the feature's level there) — this is a small mapping from
 * "this feature grants a language" to the mechanical effect, because the effect
 * text in classes.ts is prose, NOT a parallel table of which classes/levels
 * grant languages (classes.ts stays the source of truth for that).
 *
 *  - Rogue L1 "Thieves' Cant" (PHB 2024 "Rogue: Thieves' Cant"): "You know
 *    Thieves' Cant plus one other language of your choice." → fixed
 *    'thieves-cant' + choose 1.
 *  - Ranger L2 "Deft Explorer" (PHB 2024 "Ranger: Deft Explorer"): "...learn
 *    two languages of your choice." → no fixed grant + choose 2.
 *  - Druid L1 "Druidic" (PHB 2024 "Druid: Druidic"): "You know Druidic, the
 *    secret language of Druids." → fixed 'druidic', no choice (chooseCount 0).
 *
 * 'thieves-cant' and 'druidic' are intentionally NOT in LANGUAGES: they are auto-grants, never a
 * creation or feature "choose" option.
 */
const FEATURE_LANGUAGE_GRANTS: Record<string, { fixed: string[]; chooseCount: number }> = {
  // PHB 2024 "Rogue: Thieves' Cant"
  "Thieves' Cant": { fixed: ['thieves-cant'], chooseCount: 1 },
  // PHB 2024 "Ranger: Deft Explorer"
  'Deft Explorer': { fixed: [], chooseCount: 2 },
  // PHB 2024 "Druid: Druidic" (Level 1): "You know Druidic, the secret language of Druids."
  Druidic: { fixed: ['druidic'], chooseCount: 0 },
};

/**
 * The feature-driven language grant for the character across ALL its classes:
 * the FIXED auto-granted ids and how many languages the player CHOOSES from
 * features. Derived by scanning each class's feature rows in src/data/classes.ts
 * for a language-granting feature the character has REACHED in THAT class
 * (feature.level <= that class's own level — PHB 2024 "Multiclassing": you gain
 * each class's features of your level or lower in that class), so classes.ts
 * stays the source of truth for which class/level grants what.
 *
 * Multiclass-aware: e.g. a Rogue 1 / Ranger 2 gets Thieves' Cant (fixed
 * 'thieves-cant' + choose 1, Rogue L1) AND Deft Explorer (choose 2, Ranger L2).
 * A single-class character yields exactly that class's reached grants
 * (unchanged). A character with no reached language feature yields
 * { fixed: [], chooseCount: 0 }. PHB 2024 (Rogue L1 "Thieves' Cant"; Ranger L2
 * "Deft Explorer").
 */
export function featureLanguageGrants(
  character: Character,
): { fixed: string[]; chooseCount: number } {
  const fixed: string[] = [];
  let chooseCount = 0;
  for (const { entry, data } of resolveClasses(character)) {
    for (const feature of data.features) {
      const grant = FEATURE_LANGUAGE_GRANTS[feature.name];
      // Gate on the feature being REACHED in THIS class (per-class level).
      if (!grant || feature.level > entry.level) continue;
      for (const id of grant.fixed) {
        if (!fixed.includes(id)) fixed.push(id);
      }
      chooseCount += grant.chooseCount;
    }
  }
  return { fixed, chooseCount };
}

/**
 * The class ids whose LEVEL 1 feature grants a "choose N" language (today Rogue
 * "Thieves' Cant", PHB 2024 L5873-5898), for characters that have that class.
 * Used by the setup checklist, which only lists level-1 features.
 */
export function levelOneLanguageClassIds(character: Character): string[] {
  const ids: string[] = [];
  for (const { entry, data } of resolveClasses(character)) {
    const grants = data.features.some((f) => {
      const grant = FEATURE_LANGUAGE_GRANTS[f.name];
      return grant !== undefined && grant.chooseCount > 0 && f.level === 1 && entry.level >= 1;
    });
    if (grants) ids.push(entry.id);
  }
  return ids;
}

/**
 * Whether a set of feature "choose N" language picks is valid for the
 * character's class/level: at most `chooseCount` picks, none Common, none a
 * fixed auto-grant id (those are automatic, not a pick), and no duplicates. A
 * class/level whose chooseCount is 0 (no reached language feature) rejects any
 * pick. Pure. PHB 2024 (Rogue L1 "Thieves' Cant"; Ranger L2 "Deft Explorer").
 */
export function isFeatureLanguageSelectionValid(
  character: Character,
  granted: string[],
): boolean {
  const { fixed, chooseCount } = featureLanguageGrants(character);
  const keys = granted.map((l) => l.trim().toLowerCase()).filter((k) => k.length > 0);
  if (keys.length > chooseCount) return false;
  if (keys.some((k) => k === COMMON_LANGUAGE)) return false;
  const fixedKeys = new Set(fixed.map((f) => f.trim().toLowerCase()));
  if (keys.some((k) => fixedKeys.has(k))) return false;
  return new Set(keys).size === keys.length;
}

/**
 * The languages a character knows: Common (always first, never duplicated) plus
 * the creation `chosen` languages, the stored feature `granted` picks, and the
 * fixed auto-grants from the character's base-class features — unioned and
 * de-duplicated (PHB 2024 "Choose Languages", L1294; Rogue L1 "Thieves' Cant";
 * Ranger L2 "Deft Explorer"). Reads the additive-optional `languages.chosen`
 * and `languages.granted` fields; absent = just Common. A grant below its
 * feature level does not apply: if the feature is not reached (chooseCount 0)
 * the stored `granted` picks are ignored, and granted picks are capped at
 * chooseCount so a stale over-long list cannot leak extra languages.
 */
export function knownLanguages(character: Character): string[] {
  const chosen = character.languages?.chosen ?? [];
  const { fixed, chooseCount } = featureLanguageGrants(character);
  const grantedPicks = (character.languages?.granted ?? []).slice(0, chooseCount);
  return resolveLanguages(chosen, [...grantedPicks, ...fixed]);
}
