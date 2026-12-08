/**
 * Cosmetic subclass flavour picks: the Fey Wanderer's Feywild Gift (Ranger) and the Clockwork Soul's Manifestation of
 * Order (Sorcerer). They change no number and no rule; the book only asks the player to "choose it from the table or
 * determine it randomly". Owner decision: build them as optional pickers (never required, never counted in the badge).
 *
 * PHB 2024 "Fey Wanderer: Fey Wanderer Spells" (Docs/PlayersHandbook.md L5728, Feywild Gifts table, printed p.124):
 * "You also possess a fey blessing. Choose it from the Feywild Gifts table or determine it randomly."
 * PHB 2024 "Clockwork Soul: Clockwork Spells" (L6607, Manifestations of Order table, printed p.146): "consult the
 * Manifestations of Order table and choose or randomly determine a way your connection to order manifests while you
 * are casting any of your Sorcerer spells." Both tables were checked on the PDF text layer.
 *
 * Each pick is stored as the 1-6 table row on an optional Character field (additive, no `_v` bump). Reading ignores a
 * value that is not 1-6 or when the feature is not held, so old saves, drafts, exports and share codes load unchanged.
 *
 * Pure: no React, no storage. There is no proficiency, skill, tool, language, spell or feat here, so the duplicate
 * helpers (proficienciesAlreadyGranted, featSelectionConflicts) have nothing to check; a table row may repeat.
 */
import type { Character } from '../types/character';
import { allClasses } from './classes';

export type ClassFlavorId = 'feywild-gift' | 'manifestation-of-order';

export interface ClassFlavorTrait {
  id: ClassFlavorId;
  /** The pick's name, as shown to the player. */
  label: string;
  /** The table's name in the book. */
  tableName: string;
  /** The class feature whose line shows the pick on the Overview. */
  featureName: string;
  /** Sheet field that stores the 1-6 row. */
  field: 'feywildGift' | 'manifestationOfOrder';
  classId: string;
  subclassId: string;
  /** Class level at which the feature (and so the pick) starts: both are level 3 features. */
  level: number;
  /** PHB 2024 citation for code, UI and the Assistant. */
  citation: string;
  /** The d6 table, row 1 first. */
  rows: readonly string[];
}

export const CLASS_FLAVOR_TRAITS: readonly ClassFlavorTrait[] = [
  {
    id: 'feywild-gift',
    label: 'Feywild Gift',
    tableName: 'Feywild Gifts',
    featureName: 'Fey Wanderer Spells',
    field: 'feywildGift',
    classId: 'ranger',
    subclassId: 'feyWanderer',
    level: 3,
    citation: 'PHB 2024 "Fey Wanderer: Fey Wanderer Spells" (Feywild Gifts table)',
    rows: [
      'Illusory butterflies flutter around you while you take a Short or Long Rest.',
      'Flowers bloom from your hair each dawn.',
      'You faintly smell of cinnamon, lavender, nutmeg, or another comforting herb or spice.',
      'Your shadow dances while no one is looking directly at it.',
      'Horns or antlers sprout from your head.',
      'Your skin and hair change color each dawn.',
    ],
  },
  {
    id: 'manifestation-of-order',
    label: 'Manifestation of Order',
    tableName: 'Manifestations of Order',
    featureName: 'Clockwork Spells',
    field: 'manifestationOfOrder',
    classId: 'sorcerer',
    subclassId: 'clockwork',
    level: 3,
    citation: 'PHB 2024 "Clockwork Soul: Clockwork Spells" (Manifestations of Order table)',
    rows: [
      'Spectral cogwheels hover behind you.',
      'The hands of a clock spin in your eyes.',
      'Your skin glows with a brassy sheen.',
      'Floating equations and geometric objects overlay your body.',
      'Your Spellcasting Focus temporarily takes the form of a Tiny clockwork mechanism.',
      'The ticking of gears or ringing of a clock can be heard by you and those affected by your magic.',
    ],
  },
];

export function classFlavorTrait(id: string): ClassFlavorTrait | undefined {
  return CLASS_FLAVOR_TRAITS.find((t) => t.id === id);
}

/** Whether the character holds the subclass feature that offers the pick. */
export function hasClassFlavor(character: Character, trait: ClassFlavorTrait): boolean {
  return allClasses(character).some((e) => e.id === trait.classId && e.subclassId === trait.subclassId && e.level >= trait.level);
}

/** The saved table row (1-6) when the feature is held and the value is valid. */
export function classFlavorRow(character: Character, trait: ClassFlavorTrait): number | undefined {
  if (!hasClassFlavor(character, trait)) return undefined;
  const value = character[trait.field];
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= trait.rows.length ? value : undefined;
}

/** The chosen row's text, when there is one. */
export function classFlavorText(character: Character, trait: ClassFlavorTrait): string | undefined {
  const row = classFlavorRow(character, trait);
  return row === undefined ? undefined : trait.rows[row - 1];
}

/** The traits the character holds, for the Personal Details card. */
export function heldClassFlavors(character: Character): ClassFlavorTrait[] {
  return CLASS_FLAVOR_TRAITS.filter((t) => hasClassFlavor(character, t));
}

/**
 * Choose, or change, the table row. Returns the character unchanged (same reference) when the feature is not held
 * (wrong class, subclass or level) or the row is not a whole number from 1 to 6. A change is always allowed; the book
 * sets no limit on a cosmetic blessing.
 */
export function applyClassFlavor(character: Character, id: ClassFlavorId, row: number): Character {
  const trait = classFlavorTrait(id);
  if (!trait || !hasClassFlavor(character, trait)) return character;
  if (!Number.isInteger(row) || row < 1 || row > trait.rows.length) return character;
  if (character[trait.field] === row) return character;
  return { ...character, [trait.field]: row };
}

/** Feature-line text for the Overview: the pick for the class feature named, when held and chosen. */
export function classFlavorForFeature(character: Character, featureName: string): { tableName: string; text: string } | undefined {
  const trait = CLASS_FLAVOR_TRAITS.find((t) => t.featureName === featureName);
  if (!trait) return undefined;
  const text = classFlavorText(character, trait);
  return text === undefined ? undefined : { tableName: trait.tableName, text };
}

/** Traits held with no pick yet (an optional, info-level item in the completeness model). */
export function unchosenClassFlavors(character: Character): ClassFlavorTrait[] {
  return heldClassFlavors(character).filter((t) => classFlavorRow(character, t) === undefined);
}
