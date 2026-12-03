import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character, InventoryItem } from '../../types/character';
import {
  attuneBlockedReason,
  attunedCountBreakdown,
  attunedItems,
  attunementLimitBreakdown,
  attunementRequirement,
  itemNeedsAttunement,
  sanitizeAttuned,
  setItemAttuned,
  trackedItems,
} from '../attunement';

const nameOf = (i: InventoryItem) => i.name ?? i.catalogId ?? 'Item';
const item = (id: string, name: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  kind: 'equipment',
  name,
  quantity: 1,
  notes: 'Ring, Rare. Requires attunement.\nText',
  ...extra,
});
const withItems = (items: InventoryItem[], extra: Partial<Character> = {}): Character => ({ ...BLANK_CHARACTER, inventory: items, ...extra });

describe('attunement limit (PHB 2024 p.217)', () => {
  it('is three, with a zero Thief line shown for the tooltip', () => {
    const b = attunementLimitBreakdown(withItems([]));
    expect(b.total).toBe(3);
    expect(b.components.map((c) => c.value)).toEqual([3, 0]);
  });

  it('is four for a level 13 Thief (Use Magic Device) and only for that', () => {
    const rogue = (level: number, subclassId: string) =>
      withItems([], { classes: [{ id: 'rogue', level, subclassId }] } as unknown as Partial<Character>);
    expect(attunementLimitBreakdown(rogue(13, 'thief')).total).toBe(4);
    expect(attunementLimitBreakdown(rogue(12, 'thief')).total).toBe(3);
    expect(attunementLimitBreakdown(rogue(13, 'assassin')).total).toBe(3);
  });
});

describe('which items are tracked', () => {
  it('lists items whose text says Requires attunement, plus any marked attuned', () => {
    const a = item('a', 'Ring');
    const b = item('b', 'Rope', { notes: undefined });
    const c = item('c', 'Cloak', { notes: 'Wondrous Item, Rare. No attunement.', attuned: true });
    expect(itemNeedsAttunement(a)).toBe(true);
    expect(itemNeedsAttunement(b)).toBe(false);
    expect(trackedItems(withItems([a, b, c])).map((i) => i.id)).toEqual(['a', 'c']);
  });

  it('reads the requirement as the item words it', () => {
    expect(attunementRequirement(item('a', 'Blade', { notes: 'Weapon, Rare. Requires attunement by a Paladin.\nx' }))).toBe('Requires attunement by a Paladin');
    expect(attunementRequirement(item('a', 'Rope', { notes: 'None' }))).toBeNull();
  });
});

describe('attuning and ending', () => {
  it('marks and unmarks without touching other fields', () => {
    const c = withItems([item('a', 'Ring')]);
    const on = setItemAttuned(c, 'a', true, nameOf);
    expect(on?.inventory?.[0]).toEqual({ ...c.inventory![0], attuned: true });
    const off = setItemAttuned(on!, 'a', false, nameOf);
    expect(off?.inventory?.[0]).toEqual(c.inventory![0]);
    expect(setItemAttuned(c, 'missing', true, nameOf)).toBeNull();
  });

  it('refuses a fourth item and explains it, but always allows ending', () => {
    const c = withItems([item('a', 'A', { attuned: true }), item('b', 'B', { attuned: true }), item('c', 'C', { attuned: true }), item('d', 'D')]);
    expect(attuneBlockedReason(c, c.inventory![3], nameOf)).toBe('limit');
    expect(setItemAttuned(c, 'd', true, nameOf)).toBeNull();
    expect(setItemAttuned(c, 'a', false, nameOf)).not.toBeNull();
  });

  it('refuses a second copy of the same item', () => {
    const c = withItems([item('a', 'Ring of Protection', { attuned: true }), item('b', 'ring of protection ')]);
    expect(attuneBlockedReason(c, c.inventory![1], nameOf)).toBe('copy');
    const catalog = withItems([item('a', 'x', { catalogId: 'k', attuned: true }), item('b', 'y', { catalogId: 'k' })]);
    expect(attuneBlockedReason(catalog, catalog.inventory![1], nameOf)).toBe('copy');
  });

  it('allows a fourth for a level 13 Thief', () => {
    const c = withItems(
      [item('a', 'A', { attuned: true }), item('b', 'B', { attuned: true }), item('c', 'C', { attuned: true }), item('d', 'D')],
      { classes: [{ id: 'rogue', level: 13, subclassId: 'thief' }] } as unknown as Partial<Character>,
    );
    expect(setItemAttuned(c, 'd', true, nameOf)).not.toBeNull();
  });

  it('counts one component per attuned item so the number explains itself', () => {
    const c = withItems([item('a', 'A', { attuned: true }), item('b', 'B')]);
    expect(attunedItems(c)).toHaveLength(1);
    const b = attunedCountBreakdown(c, nameOf);
    expect(b.total).toBe(1);
    expect(b.components).toEqual([{ label: 'A', value: 1 }]);
  });
});

describe('sanitizeAttuned', () => {
  it('keeps only true and tolerates non-arrays', () => {
    const inv = [{ attuned: true }, { attuned: 'yes' }, { attuned: false }, {}, null];
    sanitizeAttuned(inv);
    expect(inv[0]).toEqual({ attuned: true });
    expect(inv[1]).toEqual({});
    expect(inv[2]).toEqual({});
    expect(() => sanitizeAttuned('nope')).not.toThrow();
    expect(() => sanitizeAttuned(undefined)).not.toThrow();
  });
});