/**
 * Effects of magic items on derived numbers. The effect data is in data/magic-item-effects.ts.
 *
 * Rules as written (PHB 2024 "Magic Items", Docs/PlayersHandbook.md L10551-10595, and DMG 2024 chapter 7):
 *  - An item that requires Attunement works only while you are attuned to it ("Attunement"). Without it you get
 *    only the nonmagical benefits (a magic Shield is a plain Shield).
 *  - Attunement ends if you no longer satisfy its prerequisites ("Ending Attunement"), so an attuned item whose
 *    class requirement is not met does not work.
 *  - A worn item must be donned as intended and a weapon held ("Wearing and Wielding Items"). The app asks the
 *    player to tick Worn (armor and Shield use the Equipped state).
 *  - You can't normally wear more than one pair of footwear, one pair of gloves, one pair of bracers, one suit of
 *    armor, one item of headwear or one cloak ("Multiple Items of the Same Kind"; the DM may allow exceptions).
 *    The second item of a kind is listed with 0 and the reason.
 *  - "Sets your score" items (Amulet of Health, Belt of Giant Strength, Gauntlets of Ogre Power, Headband of
 *    Intellect) have no effect when the score is already that high, so they never lower a score.
 *
 * The books do not say whether bonuses from different items add together, so every bonus counts and the sheet
 * lists each one by item name. The books also do not say whether an increase ("increases by 2, to a maximum of
 * 20", Ioun Stones, Belt of Dwarvenkind) applies before or after a set-score item; this code applies increases
 * first, which gives the lower result, and says so in the breakdown when both apply to one score.
 */
import type { Ability, AbilityScores, Character, InventoryItem } from '../types/character';
import { ABILITIES, ABILITY_NAMES } from '../types/character';
import type { BreakdownComponent } from './breakdown';
import { allClasses } from './classes';
import { anySpellcaster } from './spellcasting';
import { effectDefFor, hasEffects, MAGIC_ITEM_EFFECTS, type MagicEffect, type MagicItemEffectDef } from '../data/magic-item-effects';

export type InactiveReason =
  | 'not-attuned'
  | 'not-worn'
  | 'not-equipped'
  | 'prerequisite'
  | 'same-kind'
  | 'pick-variant';

export interface MagicEffectView {
  /** Inventory item id. */
  itemId: string;
  /** Source name for the breakdown. */
  name: string;
  def: MagicItemEffectDef;
  effect: MagicEffect;
  active: boolean;
  reason?: InactiveReason;
}

const REASON_TEXT: Record<InactiveReason, string> = {
  'not-attuned': 'not attuned',
  'not-worn': 'not worn',
  'not-equipped': 'not equipped',
  prerequisite: 'attunement requirement not met',
  'same-kind': 'another item of the same kind is worn',
  'pick-variant': 'pick its type',
};

export function inactiveReasonText(reason: InactiveReason): string {
  return REASON_TEXT[reason];
}

function meetsRequirement(character: Character, def: MagicItemEffectDef): boolean {
  if (def.requires === undefined) return true;
  if (def.requires === 'spellcaster') return anySpellcaster(character);
  const ids = def.requires;
  return allClasses(character).some((c) => ids.includes(c.id));
}

/** Why the item's effects do not count, or null when they do. */
function inactiveReason(character: Character, item: InventoryItem, def: MagicItemEffectDef): InactiveReason | null {
  const equipped = character.equipped;
  if (def.where === 'armor' && equipped?.armorItemId !== item.id) return 'not-equipped';
  if (def.where === 'shield' && equipped?.shieldItemId !== item.id) return 'not-equipped';
  if (def.where === 'worn' && item.worn !== true) return 'not-worn';
  if (def.attunement && item.attuned !== true) return 'not-attuned';
  if (def.attunement && !meetsRequirement(character, def)) return 'prerequisite';
  return null;
}

/** Every effect of every inventory item that has one, active or not, in inventory order. */
export function magicEffectViews(character: Character): MagicEffectView[] {
  const inventory = character.inventory ?? [];
  if (!inventory.some((i) => i.magicItemId !== undefined)) return [];
  const views: MagicEffectView[] = [];
  const slotsTaken = new Set<string>();
  for (const item of inventory) {
    if (item.magicItemId === undefined || !hasEffects(item.magicItemId)) continue;
    const def = effectDefFor(item.magicItemId, item.magicVariant);
    if (!def) {
      // A family item with no variant picked yet: one placeholder per catalog effect would need the variant, so none.
      continue;
    }
    let reason = inactiveReason(character, item, def);
    if (reason === null && def.slot !== undefined) {
      if (slotsTaken.has(def.slot)) reason = 'same-kind';
      else slotsTaken.add(def.slot);
    }
    for (const effect of def.effects) {
      views.push({ itemId: item.id, name: def.label, def, effect, active: reason === null, ...(reason ? { reason } : {}) });
    }
  }
  return views;
}

function component(view: MagicEffectView, value: number): BreakdownComponent {
  return {
    label: view.active ? view.name : `${view.name} (${REASON_TEXT[view.reason as InactiveReason]})`,
    value: view.active ? value : 0,
  };
}

/** The item is a modelled magic item that still needs a type picked (a Belt, a +N item, an Ioun Stone). */
export function needsVariant(item: InventoryItem): boolean {
  if (item.magicItemId === undefined || !hasEffects(item.magicItemId)) return false;
  return effectDefFor(item.magicItemId, item.magicVariant) === undefined;
}

// Armor Class ------------------------------------------------------------------------------------------------

export interface MagicAc {
  /** Flat AC components, listed even at 0 (not attuned, not worn, bonus that needs no armor). */
  components: BreakdownComponent[];
  /** The Robe of the Archmagi base, when it is active. */
  robe?: { name: string; base: number };
  /** The Robe is held but cannot apply (for the AC note). */
  notes: string[];
}

export function magicAcEffects(character: Character): MagicAc {
  const result: MagicAc = { components: [], notes: [] };
  const wearsArmor = character.equipped?.armorItemId !== undefined;
  const usesShield = character.equipped?.shieldItemId !== undefined;
  const armorItem = character.inventory?.find((i) => i.id === character.equipped?.armorItemId);
  for (const v of magicEffectViews(character)) {
    if (v.effect.t === 'ac') {
      const unarmored = v.effect.unarmored === true;
      if (v.active && unarmored && (wearsArmor || usesShield)) {
        result.components.push({ label: `${v.name} (needs no armor and no Shield)`, value: 0 });
        continue;
      }
      if (v.active && v.def.where === 'armor' && armorItem?.catalogId === undefined) {
        result.components.push({ label: `${v.name} (pick the base armor)`, value: 0 });
        result.notes.push(`${v.name} is worn but has no base armor, so its bonus is not added. Add the armor from the list and mark it magic.`);
        continue;
      }
      result.components.push(component(v, v.effect.value));
    } else if (v.effect.t === 'ac-base' && v.active && !wearsArmor) {
      result.robe = { name: v.name, base: v.effect.base };
    } else if (v.effect.t === 'ac-base' && v.active) {
      result.components.push({ label: `${v.name} (base AC only while no armor is worn)`, value: 0 });
    } else if (v.effect.t === 'ac-base') {
      result.components.push(component(v, 0));
    }
  }
  return result;
}

// Saving throws, ability checks, spell numbers, speed, HP -------------------------------------------------------

function sumComponents(character: Character, kind: 'save' | 'check' | 'speed-min' | 'hp-per-level'): BreakdownComponent[] {
  return magicEffectViews(character)
    .filter((v) => v.effect.t === kind)
    .map((v) => component(v, (v.effect as { value: number }).value));
}

/** Components added to every saving throw (Ring and Cloak of Protection, Robe of Stars, Stone of Good Luck, Staff of Power). */
export function magicSaveComponents(character: Character): BreakdownComponent[] {
  return sumComponents(character, 'save');
}

/** Components added to ability checks, skills included (Stone of Good Luck). */
export function magicCheckComponents(character: Character): BreakdownComponent[] {
  return sumComponents(character, 'check');
}

export function magicSpellAttackComponents(character: Character): BreakdownComponent[] {
  return magicEffectViews(character)
    .filter((v) => v.effect.t === 'spell-attack')
    .map((v) => component(v, (v.effect as { value: number }).value));
}

/** Spell save DC components; `classId` is the class whose spell list the DC is for (omit for the main one). */
export function magicSpellDcComponents(character: Character, classId?: string): BreakdownComponent[] {
  return magicEffectViews(character)
    .filter((v) => v.effect.t === 'spell-dc')
    .map((v) => {
      const e = v.effect as { value: number; classId?: string };
      if (e.classId !== undefined && classId !== undefined && e.classId !== classId) {
        return { label: `${v.name} (only for ${e.classId} spells)`, value: 0 };
      }
      return component(v, e.value);
    });
}

/** The Hit Point maximum components: level x the item's value (Berserker Axe). */
export function magicHpComponents(character: Character, totalLevel: number): BreakdownComponent[] {
  return sumComponents(character, 'hp-per-level').map((c) => ({ ...c, value: c.value * totalLevel }));
}

/** The Speed floor from items (Boots of Striding and Springing) with its name, or undefined. */
export function magicSpeedFloor(character: Character): { name: string; feet: number } | undefined {
  const v = magicEffectViews(character).find((e) => e.effect.t === 'speed-min' && e.active);
  return v && v.effect.t === 'speed-min' ? { name: v.name, feet: v.effect.feet } : undefined;
}

/** All "speed-min" effects for display (inactive ones too). */
export function magicSpeedViews(character: Character): MagicEffectView[] {
  return magicEffectViews(character).filter((e) => e.effect.t === 'speed-min');
}

// Ability scores --------------------------------------------------------------------------------------------------

export interface MagicAbilityStep {
  label: string;
  /** What the step added to the score (0 when it has no effect). */
  applied: number;
}

export interface MagicAbilityResult {
  scores: AbilityScores;
  steps: Record<Ability, MagicAbilityStep[]>;
  /** Abilities where an increase and a set-score item both apply (the book gives no order). */
  orderNotes: Partial<Record<Ability, string>>;
}

/** Applies magic item ability effects on top of the scores from the base and feats. */
export function applyMagicAbilityScores(character: Character, base: AbilityScores): MagicAbilityResult {
  const steps = {} as Record<Ability, MagicAbilityStep[]>;
  const scores: AbilityScores = { ...base };
  const orderNotes: Partial<Record<Ability, string>> = {};
  for (const a of ABILITIES) steps[a] = [];
  const views = magicEffectViews(character);
  if (views.length === 0) return { scores, steps, orderNotes };
  for (const ability of ABILITIES) {
    // Increases first (to a maximum), then set-score items, highest first. See the file header.
    const adds = views.filter((v) => v.effect.t === 'ability-add' && v.effect.ability === ability);
    const sets = views
      .filter((v) => v.effect.t === 'ability-set' && v.effect.ability === ability)
      .sort((x, y) => (y.effect as { score: number }).score - (x.effect as { score: number }).score);
    for (const v of adds) {
      const e = v.effect as Extract<MagicEffect, { t: 'ability-add' }>;
      if (!v.active) {
        steps[ability].push({ label: `${v.name} (${REASON_TEXT[v.reason as InactiveReason]})`, applied: 0 });
        continue;
      }
      const before = scores[ability];
      const next = before + e.amount > e.max ? Math.max(before, e.max) : before + e.amount;
      scores[ability] = next;
      steps[ability].push({ label: next - before < e.amount ? `${v.name} (maximum ${e.max})` : v.name, applied: next - before });
    }
    for (const v of sets) {
      const e = v.effect as Extract<MagicEffect, { t: 'ability-set' }>;
      if (!v.active) {
        steps[ability].push({ label: `${v.name} (${REASON_TEXT[v.reason as InactiveReason]})`, applied: 0 });
        continue;
      }
      const before = scores[ability];
      if (before >= e.score) {
        steps[ability].push({ label: `${v.name} (no effect: score is already ${e.score} or more)`, applied: 0 });
        continue;
      }
      scores[ability] = e.score;
      steps[ability].push({ label: `${v.name} (sets the score to ${e.score})`, applied: e.score - before });
    }
    if (adds.some((v) => v.active) && sets.some((v) => v.active)) {
      orderNotes[ability] = `${ABILITY_NAMES[ability]}: the books do not say whether an increase or a set-score item applies first. The increase is applied first, which gives the lower result.`;
    }
  }
  return { scores, steps, orderNotes };
}

/** A breakdown with the given components appended (and their sum added to the total). */
export function withMagicComponents<B extends { total: number; components: BreakdownComponent[]; note?: string }>(
  breakdown: B,
  components: BreakdownComponent[],
): B {
  if (components.length === 0) return breakdown;
  return {
    ...breakdown,
    total: breakdown.total + components.reduce((n, c) => n + c.value, 0),
    components: [...breakdown.components, ...components],
  };
}

/**
 * Mark or unmark an item as worn. Refuses (returns null with a reason) when another worn item is of the same kind
 * (PHB 2024 "Multiple Items of the Same Kind": one pair of footwear, gloves, bracers, one item of headwear, one cloak).
 */
export function setItemWorn(
  character: Character,
  itemId: string,
  on: boolean,
): { character: Character } | { error: string } {
  const inventory = character.inventory ?? [];
  const item = inventory.find((i) => i.id === itemId);
  if (!item) return { error: 'That item is not in your inventory.' };
  if (on) {
    const def = effectDefFor(item.magicItemId, item.magicVariant);
    if (def?.slot !== undefined) {
      const other = inventory.find((i) => {
        if (i.id === itemId || i.worn !== true) return false;
        return effectDefFor(i.magicItemId, i.magicVariant)?.slot === def.slot;
      });
      if (other) {
        return { error: `You can't wear two items of the same kind (${def.slot}). Take off ${other.name ?? 'the other item'} first (PHB 2024 "Multiple Items of the Same Kind").` };
      }
    }
  }
  return {
    character: {
      ...character,
      inventory: inventory.map((i) => {
        if (i.id !== itemId) return i;
        const { worn: _old, ...rest } = i;
        void _old;
        return on ? { ...rest, worn: true } : rest;
      }),
    },
  };
}

/** Import guard: keep only well-formed magic item fields (a string id and variant, `worn` only when true). */
export function sanitizeMagicFields(inventory: unknown): void {
  if (!Array.isArray(inventory)) return;
  for (const item of inventory) {
    if (!item || typeof item !== 'object') continue;
    const o = item as { magicItemId?: unknown; magicVariant?: unknown; worn?: unknown };
    if (typeof o.magicItemId !== 'string' || o.magicItemId.length === 0 || o.magicItemId.length > 100) {
      delete o.magicItemId;
      delete o.magicVariant;
    } else if (o.magicVariant !== undefined && (typeof o.magicVariant !== 'string' || o.magicVariant.length > 40)) {
      delete o.magicVariant;
    }
    if (o.worn !== undefined && o.worn !== true) delete o.worn;
  }
}

/** Whether the item list has anything to show for this character. */
export function hasMagicEffects(character: Character): boolean {
  return magicEffectViews(character).length > 0;
}

/** Weapon bonus for an inventory weapon (attack and damage), with its source name and status. */
export function magicWeaponBonus(
  character: Character,
  item: InventoryItem,
): { attack: BreakdownComponent; damage: BreakdownComponent } | undefined {
  const v = magicEffectViews(character).find((e) => e.itemId === item.id && e.effect.t === 'weapon');
  if (!v || v.effect.t !== 'weapon') return undefined;
  return { attack: component(v, v.effect.attack), damage: component(v, v.effect.damage) };
}

/** Items that look like modelled catalog items, for the data self-check. */
export function modelledItemIds(): string[] {
  return [...new Set(MAGIC_ITEM_EFFECTS.map((d) => d.itemId))];
}
