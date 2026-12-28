/**
 * Dangling-state notes (Assistant audit AS-16): things the sheet records that the rules do not allow
 * as they stand. Info-level only; nothing here changes a number or blocks anything.
 *
 * Only wording verified in the PHB 2024 is used:
 *  - Attunement, p.217 "No More Than Three Items" (L10573): "You can be attuned to no more than three
 *    magic items at a time. Any attempt to attune to a fourth item fails; you must end your Attunement
 *    to an item first." The limit is `attunementLimitBreakdown` (a level 13 Thief gets four).
 *  - Armor Training, p.219 (L9626) and the Glossary "Armor Training" (L20653): "If you wear Light,
 *    Medium, or Heavy armor and lack training with it, you have Disadvantage on any D20 Test that
 *    involves Strength or Dexterity, and you can't cast spells. If you use a Shield and lack training
 *    with it, you don't gain its AC bonus."
 *
 * NOT implemented (wording not in the book): "concentrating on a spell that is no longer prepared".
 * The Concentration rules (L20767-20775) list only another Concentration effect, damage and
 * Incapacitated or Dead as ways to lose it; they say nothing about preparing spells. See
 * FUTURE-FUNCTIONALITY.md.
 *
 * Pure: no React, no storage.
 */
import { getArmor } from '../data/armor';
import type { Character } from '../types/character';
import { attunedItems, attunementLimitBreakdown } from './attunement';
import { magicEffectViews } from './magic-item-effects';
import { armorTrainings } from './feats';

export interface DanglingNote {
  /** Stable id, unique per note. */
  id: string;
  label: string;
  /** What is wrong, in words that complete "Heads up: ...". */
  reason: string;
  citation: string;
  /** Changes when the reported situation changes, so a dismissed note returns for a new one. */
  stateKey: string;
  /** The inventory card that fixes it. */
  anchor: 'attunement' | 'armor';
}

/** The notes that apply to a character, attunement first, then armor, then shield. */
export function danglingStateNotes(character: Character): DanglingNote[] {
  const notes: DanglingNote[] = [];

  const attuned = attunedItems(character);
  const limit = attunementLimitBreakdown(character).total;
  if (attuned.length > limit) {
    const over = attuned.length - limit;
    notes.push({
      id: 'attunement-over-limit',
      label: 'Attuned to too many items',
      reason: `you are attuned to ${attuned.length} magic items and the limit is ${limit}; end your Attunement to ${over} of them`,
      citation: 'PHB 2024 p.217 "Attunement: No More Than Three Items"',
      stateKey: `attunement|${attuned.length}|${limit}|${attuned.map((i) => i.id).sort().join(',')}`,
      anchor: 'attunement',
    });
  }

  // Magic items (data/magic-item-effects.ts) that are worn or equipped but whose Attunement is missing: the item
  // works only while attuned (PHB 2024 p.217 "Attunement"), so its numbers are not counted yet.
  const seen = new Set<string>();
  for (const view of magicEffectViews(character)) {
    if (view.active || seen.has(view.itemId) || (view.reason !== 'not-attuned' && view.reason !== 'prerequisite')) continue;
    seen.add(view.itemId);
    notes.push({
      id: `magic-item-attunement:${view.itemId}`,
      label: `Attune to ${view.name}`,
      reason:
        view.reason === 'not-attuned'
          ? `${view.name} needs Attunement before its effect counts; tick Attuned on Inventory once you have attuned to it`
          : `${view.name} needs Attunement by a class you do not have, so its effect does not count`,
      citation: 'PHB 2024 p.217 "Attunement"',
      stateKey: `magic-attune|${view.itemId}|${view.reason}`,
      anchor: 'attunement',
    });
  }  const inventory = character.inventory ?? [];
  const equipped = character.equipped;
  const trainings = armorTrainings(character);
  const wornArmor = equipped?.armorItemId ? inventory.find((i) => i.id === equipped.armorItemId) : undefined;
  const armor = wornArmor?.catalogId ? getArmor(wornArmor.catalogId) : undefined;
  if (wornArmor && armor && !trainings.has(armor.category)) {
    notes.push({
      id: 'armor-untrained',
      label: `Armor without training: ${armor.name}`,
      reason: `you wear ${armor.name} without ${armor.category} armor training, so you have Disadvantage on D20 Tests that involve Strength or Dexterity and you can't cast spells`,
      citation: 'PHB 2024 p.219 "Armor Training"',
      stateKey: `armor|${wornArmor.id}|${armor.category}`,
      anchor: 'armor',
    });
  }
  const wornShield = equipped?.shieldItemId ? inventory.find((i) => i.id === equipped.shieldItemId) : undefined;
  const shield = wornShield?.catalogId ? getArmor(wornShield.catalogId) : undefined;
  if (wornShield && shield && !trainings.has('shield')) {
    notes.push({
      id: 'shield-untrained',
      label: `Shield without training: ${shield.name}`,
      reason: `you use ${shield.name} without Shield training, so it adds no Armor Class`,
      citation: 'PHB 2024 p.219 "Armor Training"',
      stateKey: `shield|${wornShield.id}`,
      anchor: 'armor',
    });
  }
  return notes;
}
