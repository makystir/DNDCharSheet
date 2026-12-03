import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import {
  MAX_PINNED_SPELLS,
  isPinned,
  pinnedFirst,
  sanitizePinnedIds,
  togglePin,
  togglePinnedSpell,
  togglePinnedWeapon,
} from '../pins';

describe('pins', () => {
  it('toggles an id on and off, dropping the list when it empties', () => {
    expect(togglePin(undefined, 'a', 5)).toEqual(['a']);
    expect(togglePin(['a'], 'b', 5)).toEqual(['a', 'b']);
    expect(togglePin(['a', 'b'], 'a', 5)).toEqual(['b']);
    expect(togglePin(['a'], 'a', 5)).toBeUndefined();
  });

  it('keeps only the newest pins past the cap', () => {
    expect(togglePin(['a', 'b'], 'c', 2)).toEqual(['b', 'c']);
  });

  it('adds and removes the character fields without touching anything else', () => {
    const base = createCharacter('Pinner');
    const pinned = togglePinnedSpell(base, 'fireball');
    expect(pinned.pinnedSpells).toEqual(['fireball']);
    expect(isPinned(pinned.pinnedSpells, 'fireball')).toBe(true);
    expect(togglePinnedSpell(pinned, 'fireball')).not.toHaveProperty('pinnedSpells');
    expect(togglePinnedWeapon(base, 'w1').pinnedWeapons).toEqual(['w1']);
    expect(pinned.name).toBe(base.name);
  });

  it('shows pinned items first, in pin order, and keeps the rest in order', () => {
    const items = ['a', 'b', 'c', 'd'];
    expect(pinnedFirst(items, (x) => x, ['c', 'a'])).toEqual(['c', 'a', 'b', 'd']);
    expect(pinnedFirst(items, (x) => x, undefined)).toEqual(items);
    expect(pinnedFirst(items, (x) => x, ['zzz'])).toEqual(items);
  });

  it('sanitizes an untrusted list', () => {
    expect(sanitizePinnedIds('nope', 5)).toBeUndefined();
    expect(sanitizePinnedIds([], 5)).toBeUndefined();
    expect(sanitizePinnedIds(['a', 'a', 3, '', 'b'], 5)).toEqual(['a', 'b']);
    expect(sanitizePinnedIds(Array.from({ length: 50 }, (_, i) => 'id' + i), MAX_PINNED_SPELLS)).toHaveLength(
      MAX_PINNED_SPELLS,
    );
    expect(sanitizePinnedIds(['x'.repeat(500)], 5)).toBeUndefined();
  });
});
