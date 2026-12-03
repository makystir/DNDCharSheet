import { describe, it, expect } from 'vitest';
import { isUsableItem } from '../usable-items';
import type { InventoryItem } from '../../types/character';

const item = (o: Partial<InventoryItem>): InventoryItem => ({ id: 'x', kind: 'equipment', quantity: 1, ...o });

describe('isUsableItem', () => {
  it('is true for a catalog consumable', () => {
    expect(isUsableItem(item({ catalogId: 'potion-of-healing' }))).toBe(true);
  });
  it('is false for ordinary catalog gear', () => {
    expect(isUsableItem(item({ catalogId: 'backpack' }))).toBe(false);
  });
  it('is true for a Potion or Scroll that came from a DM code, judged by the notes', () => {
    expect(isUsableItem(item({ name: 'Elixir', notes: 'Potion, Rare. No attunement.\nText' }))).toBe(true);
    expect(isUsableItem(item({ name: 'Scroll of X', notes: 'Scroll, Uncommon. No attunement.' }))).toBe(true);
    expect(isUsableItem(item({ name: 'Lantern', notes: 'Wondrous Item, Rare. No attunement.' }))).toBe(false);
  });
  it('is false for weapons, armor and dose-tracked consumables', () => {
    expect(isUsableItem(item({ kind: 'weapon', notes: 'Potion' }))).toBe(false);
    expect(isUsableItem(item({ catalogId: 'potion-of-healing', maxDoses: 3, currentDoses: 3 }))).toBe(false);
  });
});
