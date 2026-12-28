/**
 * Armor Class rules (D&D 5.5e / 2024).
 *
 * PHB 2024 "Armor Class": the unarmored base AC is 10 + the Dexterity
 * modifier. PHB 2024 "Only One Base AC" (Docs/PlayersHandbook.md L2106-2110):
 * a creature uses exactly one base AC calculation at a time — so the engine
 * never sums two base calculations.
 *
 * PHB 2024 "Armor" (Docs/PlayersHandbook.md L9589-9646): worn armor sets a base
 * AC; Light armor adds the full Dexterity modifier, Medium armor adds Dex
 * capped at +2, Heavy armor adds no Dex. A Shield adds a flat +2 on top. These
 * are resolved from the character's equipped armor/shield against the A1
 * ArmorData catalog.
 *
 * The manual numeric override is NOT a PHB mechanic — the book's "different
 * way to calculate AC" refers to armor and class features. The override is a
 * non-RAW app affordance (a sheet convenience) and is labelled as such; it
 * supersedes everything (computed base, armor, shield) so "Only One Base AC"
 * still holds.
 *
 * Unarmored Defense class variants are wired here (A5e, blueprint decision 7.4
 * / D9). While NO armour is worn and the class grants Unarmored Defense, the
 * base AC is 10 + Dex mod + the governing ability modifier:
 *   - Barbarian (PHB 2024, L2446): 10 + Dex + Con; a Shield's +2 still applies.
 *   - Monk (PHB 2024, L4534): 10 + Dex + Wis, only while NOT wielding a Shield —
 *     a Shield disables it, falling back to the plain 10 + Dex (+ the Shield +2).
 * Draconic Sorcerer (Cha) is a SUBCLASS feature and is OUT of A5e scope (no
 * subclass AC wiring yet). "Only One Base AC" (L2106-2110) holds: a single
 * class grants at most one Unarmored Defense, and because Unarmored Defense
 * requires not wearing armour, it and a worn-armour base are never both
 * available — when a suit is worn, Unarmored Defense simply does not apply (even
 * if it would be higher). For a MULTICLASS character that has two base-AC
 * features (only Barbarian Con-UD + Monk Wis-UD is possible with the shipped
 * base classes), `unarmoredDefenseFor(character)` auto-picks the higher-AC one
 * (decision 9-D) and records the superseded source so the breakdown stays
 * explainable. `unarmoredDefenseFor(character)` reads all the character's
 * classes.
 *
 * Functions are pure and return a Breakdown (calculated-totals steering): every
 * component — including zeros — is listed, and non-additive facts (a Dex cap, a
 * heavy-armor Dex of 0, a superseded override) go in the `note` so the number
 * is always explainable (calculated-totals rules 4 and 7).
 */

import type { AbilityScores, Ability, Character } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import type { ArmorCategory, ArmorData } from '../data/armor';
import { getArmor } from '../data/armor';
import { parseInvocationEntry } from './class-choices';
import { abilityModifier } from './abilities';
import type { Breakdown } from './breakdown';
import { resolveClasses } from './classes';
import { armorTrainings, characterFeats, effectiveAbilityScores } from './feats';
import { magicAcEffects, type MagicAc } from './magic-item-effects';

/** Unarmored base AC: 10 + Dexterity modifier (PHB 2024 "Armor Class"). */
export function baseArmorClass(dexMod: number): number {
  return 10 + dexMod;
}

/**
 * A class-granted Unarmored Defense feature (A5e / D9). The base AC it sets is
 * 10 + Dex mod + the modifier of `ability`.
 */
export interface UnarmoredDefense {
  /** The governing ability: 'con' (Barbarian) or 'wis' (Monk). */
  ability: Extract<Ability, 'con' | 'wis'>;
  /** Whether a Shield may be wielded while keeping the benefit. */
  shieldAllowed: boolean;
  /** Feature name used to label the breakdown component. */
  sourceLabel: string;
  /**
   * When a multiclass character has TWO base-AC features (only Barbarian Con +
   * Monk Wis is possible with the shipped base classes), the higher-AC one is
   * auto-picked (PHB 2024 "Only One Base AC", L2106-2110) and this names the
   * SUPERSEDED feature so the AC breakdown can state what was set aside. Absent
   * for a single Unarmored Defense (the common case). */
  supersededLabel?: string;
}

/**
 * Which 2024 classes grant an Unarmored Defense that A5e wires, and its
 * governing ability + Shield rule.
 *   - Barbarian (PHB 2024 L2446): 10 + Dex + Con; "You can use a Shield and
 *     still gain this benefit" → shieldAllowed true.
 *   - Monk (PHB 2024 L4534): 10 + Dex + Wis, only "While you aren't wearing
 *     armor or wielding a Shield" → shieldAllowed false.
 * Draconic Sorcerer (Cha) is a SUBCLASS feature and is OUT of A5e scope.
 */
const UNARMORED_DEFENSE_BY_CLASS: Record<string, UnarmoredDefense> = {
  barbarian: { ability: 'con', shieldAllowed: true, sourceLabel: 'Barbarian Unarmored Defense' },
  monk: { ability: 'wis', shieldAllowed: false, sourceLabel: 'Monk Unarmored Defense' },
};

/**
 * Resolves the character's class-granted Unarmored Defense, or undefined when
 * no class grants one (A5e / D9). Barbarian and Monk both grant it at level 1
 * (PHB 2024 Barbarian/Monk level-1 "Unarmored Defense"), so no level gate is
 * needed. Tolerates an unset/unknown class.
 *
 * PHB 2024 "Only One Base AC" (L2106-2110): a multiclass character with TWO
 * base-AC features (only Barbarian Con-UD + Monk Wis-UD is possible with the
 * shipped base classes) uses only ONE. This auto-picks the one that yields the
 * higher AC (decision 9-D) — since both compute 10 + Dex + an ability mod, the
 * winner is simply the class whose governing ability modifier is higher (ties
 * keep the first in class order) — and records the superseded feature in
 * `supersededLabel` for the breakdown. A single-class character (or a
 * multiclass with only one base-AC feature) is unaffected: exactly that one
 * Unarmored Defense, with no `supersededLabel`.
 */
export function unarmoredDefenseFor(character: Character): UnarmoredDefense | undefined {
  const options: UnarmoredDefense[] = [];
  for (const { data } of resolveClasses(character)) {
    const ud = UNARMORED_DEFENSE_BY_CLASS[data.id];
    // A class can appear only once per character, so no de-dup is needed; guard
    // against listing the same feature twice defensively all the same.
    if (ud && !options.some((o) => o.sourceLabel === ud.sourceLabel)) options.push(ud);
  }
  if (options.length === 0) return undefined;
  if (options.length === 1) return options[0];

  // Two base-AC features: pick the higher resulting AC by the governing ability
  // modifier (PHB "Only One Base AC"). Ties keep the first in class order.
  const scores = effectiveAbilityScores(character);
  let chosen = options[0];
  for (let i = 1; i < options.length; i += 1) {
    if (abilityModifier(scores[options[i].ability]) > abilityModifier(scores[chosen.ability])) {
      chosen = options[i];
    }
  }
  const superseded = options.find((o) => o.sourceLabel !== chosen.sourceLabel);
  return { ...chosen, supersededLabel: superseded?.sourceLabel };
}

/**
 * The applied Dexterity contribution to AC for a piece of worn armor.
 * PHB 2024 "Armor" (L9611-9646): Light adds full Dex, Medium adds Dex capped at
 * the armor's dexCap (+2), Heavy adds none. Returns the APPLIED value (after any
 * cap); the caller surfaces the cap in the breakdown note.
 */
function appliedDexForArmor(armor: ArmorData, dexMod: number): number {
  if (!armor.addsDex) return 0; // Heavy armor: no Dex (PHB 2024 "Armor").
  if (armor.dexCap !== undefined) return Math.min(dexMod, armor.dexCap); // Medium: cap.
  return dexMod; // Light: full Dex.
}

/** Options for the AC computation (equipped armor/shield + Unarmored Defense). */
export interface ArmorClassOptions {
  /** The resolved worn armor (ArmorData), or undefined when unarmored. */
  armor?: ArmorData;
  /** The resolved wielded shield (ArmorData, category 'shield'), or undefined. */
  shield?: ArmorData;
  /**
   * The character's class-granted Unarmored Defense (A5e / D9), resolved by
   * `unarmoredDefenseFor(character)`. When present AND no armour is worn, it
   * sets the base AC to 10 + Dex mod + the governing ability modifier.
   * - `ability`: the governing ability ('con' Barbarian, 'wis' Monk).
   * - `shieldAllowed`: whether a Shield can be wielded while keeping the
   *   benefit (Barbarian true, Monk false). When false and a Shield is wielded,
   *   Unarmored Defense is unavailable and the plain 10 + Dex base is used.
   * - `sourceLabel`: the feature name for the breakdown component label.
   * Absent = the class grants no Unarmored Defense (plain 10 + Dex base).
   */
  unarmoredDefense?: UnarmoredDefense;
  /**
   * The display name of a worn armour item that has NO catalog stats (a custom,
   * catalog-less suit). Such an item cannot set a base AC — the app does not
   * invent armour values (rules-compliance rule 1) — so the character is treated
   * as unarmored. This name is surfaced in the breakdown `note` to reconcile the
   * ticked "Worn" box with the unchanged AC (finding #3). It does NOT change the
   * total or components, only the explanatory note.
   */
  wornArmorIgnoredName?: string;
  /**
   * The armor training the character has ('light' | 'medium' | 'heavy' |
   * 'shield'), from `armorTrainings(character)`. PHB 2024 "Armor Training"
   * (p.219): "You gain the Armor Class benefit of a Shield only if you have
   * training with it", so an untrained Shield adds nothing to AC. Untrained
   * Light/Medium/Heavy armor still sets its base AC in the book (the penalty is
   * Disadvantage on Str/Dex D20 Tests and no spellcasting), so only a note is
   * added for it. Absent = training is not checked (every item counts).
   */
  trainings?: ReadonlySet<ArmorCategory>;
  /**
   * The Defense Fighting Style feat is held. PHB 2024 "Defense": while you wear
   * Light, Medium or Heavy armor, +1 bonus to AC.
   */
  defense?: boolean;
  /**
   * Source label of a feature that casts Mage Armor at will (Warlock "Armor of
   * Shadows"). PHB 2024 "Mage Armor": the target's base AC becomes 13 + Dex
   * while it isn't wearing armor. Absent = no such feature.
   */
  mageArmorSource?: string;
  /** Magic item effects on AC (logic/magic-item-effects.ts): flat bonuses named by item, and the Robe of the Archmagi base (DMG 2024 chapter 7). */
  magicAc?: MagicAc;
}

/**
 * The Armor Class with a breakdown for a tooltip.
 *
 * Resolution order (PHB 2024):
 *  1. A finite `acOverride` supersedes everything (single additive component;
 *     the superseded computed value in `note`) — honours "Only One Base AC".
 *  2. Worn armor sets the base AC; Dex is added per the armor category
 *     (Light full / Medium capped at +2 / Heavy none), plus +2 for a Shield.
 *  3. Unarmored (no armor) = 10 + Dex mod, plus +2 for a Shield if wielded.
 *
 * The breakdown always lists every component, including zeros (calculated-totals
 * rule 4: Shield 0 when none, Other 0 always). A Dex cap, a heavy-armor Dex of
 * 0, or a superseded override are stated in `note` (rule 7: make
 * stacking/superseding legible).
 */
// PHB 2024 "Armor" (L9589-9646) + "Armor Class" / "Only One Base AC" (L2106-2110).
function armorClassCore(
  scores: AbilityScores,
  acOverride?: number,
  options: ArmorClassOptions = {},
): Breakdown {
  const dexMod = abilityModifier(scores.dex);
  const { armor, shield, trainings } = options;
  // PHB 2024 "Armor Training" (p.219, Shield): the Shield's AC counts only with
  // training. An untrained Shield adds nothing and is NOT treated as wielded for
  // Monk Unarmored Defense (interpretation: the book does not say; the user
  // chose that an AC-less Shield should not turn the Monk feature off).
  const shieldUntrained =
    shield !== undefined && trainings !== undefined && !trainings.has('shield');
  const shieldWielded = shield !== undefined && !shieldUntrained;
  // The shield bonus is only added when a trained Shield is actually equipped
  // (PHB "One at a Time"); its stored baseAc is the +2 bonus.
  const shieldBonus = shieldWielded && shield !== undefined ? shield.baseAc : 0;
  const trainingNotes: string[] = [];
  if (shield !== undefined && shieldUntrained) {
    trainingNotes.push(
      `${shield.name} adds no AC because you lack Shield training (PHB "Armor Training")`,
    );
  }
  if (armor !== undefined && trainings !== undefined && !trainings.has(armor.category)) {
    trainingNotes.push(
      `You lack ${armor.category} armor training: Disadvantage on Strength and Dexterity D20 Tests and no spellcasting while wearing ${armor.name} (PHB "Armor Training"); its AC still applies`,
    );
  }
  // PHB 2024 "Defense": +1 AC only while wearing Light, Medium or Heavy armor.
  const defenseBonus = options.defense === true && armor !== undefined ? 1 : 0;

  // 1. Manual override supersedes everything (non-RAW sheet affordance).
  if (acOverride !== undefined && Number.isFinite(acOverride)) {
    // The superseded value is whatever the rules would compute without it.
    const computed = armorClassBreakdown(scores, undefined, options).total;
    return {
      total: acOverride,
      components: [{ label: 'Manual override', value: acOverride }],
      note: `Computed AC = ${computed} (superseded by manual override)`,
    };
  }

  // 2. Armored.
  if (armor) {
    const appliedDex = appliedDexForArmor(armor, dexMod);
    const total = armor.baseAc + appliedDex + shieldBonus + defenseBonus;

    // Dex component label + note make any cap / heavy-armor-zeroing legible
    // (calculated-totals rule 7): show the APPLIED value, explain it in note.
    let dexLabel: string;
    const notes: string[] = [...trainingNotes];
    if (!armor.addsDex) {
      dexLabel = 'Dex mod';
      notes.push(`${armor.name} is heavy armor — the Dexterity modifier does not apply to AC`);
    } else if (armor.dexCap !== undefined) {
      dexLabel = `Dex mod (max +${armor.dexCap})`;
      if (dexMod > armor.dexCap) {
        notes.push(`Dex +${dexMod} capped at +${armor.dexCap} by ${armor.name} (medium armor)`);
      }
    } else {
      dexLabel = 'Dex mod';
    }

    return {
      total,
      components: [
        { label: `Armor base (${armor.name})`, value: armor.baseAc },
        { label: dexLabel, value: appliedDex },
        { label: 'Shield', value: shieldBonus },
        ...(options.defense === true ? [{ label: 'Defense (Fighting Style)', value: defenseBonus }] : []),
        { label: 'Other', value: 0 },
      ],
      note: notes.length > 0 ? notes.join('; ') : undefined,
    };
  }

  // 3. Unarmored. Unarmored Defense (Barbarian Con / Monk Wis) applies here —
  // it is a base AC available only while NOT wearing armour (PHB 2024
  // Barbarian/Monk "Unarmored Defense"), which is exactly this branch. Monk
  // loses it while wielding a Shield; Barbarian keeps it with a Shield.
  const ud = options.unarmoredDefense;
  const notes: string[] = [...trainingNotes];
  // Defense applies only in armor (PHB "Defense"); shown as 0 here so the
  // held feat stays visible and the reason is explained.
  const defenseRow =
    options.defense === true ? [{ label: 'Defense (Fighting Style)', value: 0 }] : [];
  if (options.defense === true) {
    notes.push('Defense gives +1 AC only while wearing armor (PHB "Defense")');
  }
  if (options.wornArmorIgnoredName !== undefined) {
    notes.push(
      `${options.wornArmorIgnoredName} is worn but has no catalog stats, so it does not change AC (no armour value is invented); the character is treated as unarmored.`,
    );
  }

  // Monk Unarmored Defense is unavailable while a Shield is wielded; fall back
  // to the plain 10 + Dex base (the Shield's +2 still applies on top).
  const udActive = ud !== undefined && (ud.shieldAllowed || !shieldWielded);
  if (ud !== undefined && !udActive) {
    notes.push(
      `${ud.sourceLabel} is unavailable while wielding a Shield; the base AC is 10 + Dex mod.`,
    );
  }
  if (ud !== undefined && udActive && shieldUntrained) {
    notes.push(
      `The untrained ${shield?.name ?? 'Shield'} does not count as wielded, so ${ud.sourceLabel} still applies`,
    );
  }

  // PHB 2024 "Mage Armor" (Warlock "Armor of Shadows" casts it at will): while no
  // armor is worn the base AC becomes 13 + Dex. "Only One Base AC": use it only
  // when it beats the Unarmored Defense (or plain 10 + Dex) base.
  const otherBase = udActive && ud !== undefined ? 10 + abilityModifier(scores[ud.ability]) : 10;
  // DMG 2024 Robe of the Archmagi: while no armor is worn the base AC is 15 + Dex. "Only One Base AC" (PHB):
  // it is used only when it beats the other base.
  const robe = options.magicAc?.robe;
  if (robe !== undefined) {
    const mageBase = options.mageArmorSource !== undefined ? 13 : 0;
    if (robe.base > Math.max(otherBase, mageBase)) {
      notes.push(
        `${robe.name} sets the base AC to ${robe.base} + Dex while no armor is worn (DMG 2024 "Robe of the Archmagi"); only one base AC applies, so the other base is set aside`,
      );
      return {
        total: robe.base + dexMod + shieldBonus,
        components: [
          { label: `Base (${robe.name})`, value: robe.base },
          { label: 'Dex mod', value: dexMod },
          { label: 'Shield', value: shieldBonus },
          ...defenseRow,
          { label: 'Other', value: 0 },
        ],
        note: notes.join('; '),
      };
    }
    notes.push(`${robe.name} (base ${robe.base} + Dex) is not used: another base AC is as high (PHB "Only One Base AC")`);
  }
  if (options.mageArmorSource !== undefined && 13 > otherBase) {
    notes.push(
      `Mage Armor (${options.mageArmorSource}) sets the base AC to 13 + Dex while no armor is worn and ends if you don armor (PHB "Mage Armor"); only one base AC applies`,
    );
    return {
      total: 13 + dexMod + shieldBonus,
      components: [
        { label: `Base (Mage Armor, ${options.mageArmorSource})`, value: 13 },
        { label: 'Dex mod', value: dexMod },
        { label: 'Shield', value: shieldBonus },
        ...defenseRow,
        { label: 'Other', value: 0 },
      ],
      note: notes.join('; '),
    };
  }

  if (udActive && ud !== undefined) {
    const udMod = abilityModifier(scores[ud.ability]);
    const abilityLabel = ABILITY_NAMES[ud.ability];
    const total = baseArmorClass(dexMod) + udMod + shieldBonus;
    // PHB 2024 "Only One Base AC": name the superseded base-AC feature when a
    // multiclass character had two and this one was auto-picked as higher.
    if (ud.supersededLabel !== undefined) {
      notes.push(
        `${ud.sourceLabel} gives the higher AC and is used; ${ud.supersededLabel} is set aside (PHB "Only One Base AC").`,
      );
    }
    return {
      total,
      components: [
        { label: `Base (${ud.sourceLabel})`, value: 10 },
        { label: 'Dex mod', value: dexMod },
        { label: `${abilityLabel} mod`, value: udMod },
        { label: 'Shield', value: shieldBonus },
        ...defenseRow,
        { label: 'Other', value: 0 },
      ],
      note: notes.length > 0 ? notes.join('; ') : undefined,
    };
  }

  // Plain unarmored: 10 + Dex (+ shield if any).
  const total = baseArmorClass(dexMod) + shieldBonus;
  return {
    total,
    components: [
      { label: 'Base', value: 10 },
      { label: 'Dex mod', value: dexMod },
      { label: 'Shield', value: shieldBonus },
      ...defenseRow,
      { label: 'Other', value: 0 },
    ],
    note: notes.length > 0 ? notes.join('; ') : undefined,
  };
}

/**
 * The Armor Class with a breakdown (see armorClassCore). Magic item bonuses are added as labelled components
 * before the 'Other' row: each names its item and shows 0 when it does not count (not attuned, not worn, needs no
 * armor). A manual override supersedes them, so nothing is counted twice.
 */
export function armorClassBreakdown(
  scores: AbilityScores,
  acOverride?: number,
  options: ArmorClassOptions = {},
): Breakdown {
  const core = armorClassCore(scores, acOverride, options);
  const magic = options.magicAc;
  if (magic === undefined) return core;
  if (acOverride !== undefined && Number.isFinite(acOverride)) {
    const listed = magic.components.some((m) => m.value !== 0) || magic.robe !== undefined;
    return listed
      ? { ...core, note: [core.note, 'Magic item bonuses are not added on top of a manual override.'].filter(Boolean).join('; ') }
      : core;
  }
  const flat = magic.components.reduce((n, m) => n + m.value, 0);
  const noteParts = [core.note, ...magic.notes].filter((n): n is string => n !== undefined && n !== '');
  if (magic.components.length === 0) return noteParts.length > 0 ? { ...core, note: noteParts.join('; ') } : core;
  const other = core.components.findIndex((c) => c.label === 'Other');
  const components = [...core.components];
  components.splice(other >= 0 ? other : components.length, 0, ...magic.components);
  return { total: core.total + flat, components, ...(noteParts.length > 0 ? { note: noteParts.join('; ') } : {}) };
}
/**
 * The character's Armor Class breakdown, assembled from the character's own
 * state: effective ability scores (base + feat increases), the manual override,
 * the equipped armour/shield resolved through the inventory and armour catalog,
 * and the class-derived Unarmored Defense. This is the single assembly shared by
 * the Combat page, the Defenses panel, the Overview and the print sheet so every
 * surface shows the same number. A worn item with no catalog stats is named in
 * the note (it never invents an armour value).
 */
export function characterArmorClassBreakdown(character: Character): Breakdown {
  const inventory = character.inventory ?? [];
  const equipped = character.equipped;
  const resolveWorn = (id: string | undefined) => {
    if (!id) return undefined;
    const item = inventory.find((i) => i.id === id);
    return item?.catalogId ? getArmor(item.catalogId) : undefined;
  };
  const armor = resolveWorn(equipped?.armorItemId);
  const shield = resolveWorn(equipped?.shieldItemId);
  const wornArmorItem = equipped?.armorItemId
    ? inventory.find((i) => i.id === equipped.armorItemId)
    : undefined;
  const wornArmorIgnoredName =
    wornArmorItem && armor === undefined ? (wornArmorItem.name ?? 'Custom armor') : undefined;
  return armorClassBreakdown(effectiveAbilityScores(character), character.acOverride, {
    armor,
    shield,
    wornArmorIgnoredName,
    magicAc: magicAcEffects(character),
    unarmoredDefense: unarmoredDefenseFor(character),
    trainings: armorTrainings(character),
    // PHB 2024 "Defense" Fighting Style feat (level-0 grant or ASI feat).
    defense: characterFeats(character).some((f) => f.featId === 'defense'),
    // PHB 2024 Warlock "Armor of Shadows" (p.155, L6916): Mage Armor at will.
    mageArmorSource: (character.classChoices?.['warlock.invocations'] ?? []).some(
      (e) => parseInvocationEntry(e).id === 'armor-of-shadows',
    )
      ? 'Armor of Shadows'
      : undefined,
  });
}