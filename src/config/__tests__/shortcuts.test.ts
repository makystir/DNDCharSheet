import { describe, expect, it } from 'vitest';
import { DM_SHORTCUT_GROUPS, SHORTCUT_GROUPS } from '../shortcuts';

describe('shortcut overlay content', () => {
  it('lists the player page keys in key order, whatever the navigation order is', () => {
    const nav = SHORTCUT_GROUPS.find((g) => g.title === 'Navigation');
    const keys = nav?.shortcuts.map((s) => s.keys) ?? [];
    expect(keys.length).toBeGreaterThan(3);
    expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
    expect(keys[0]).toBe('1');
  });

  it('documents the ? key for players and for the DM', () => {
    const player = SHORTCUT_GROUPS.flatMap((g) => g.shortcuts).find((s) => s.keys === '?');
    const dm = DM_SHORTCUT_GROUPS.flatMap((g) => g.shortcuts).find((s) => s.keys === '?');
    expect(player?.description).toMatch(/shortcuts/i);
    expect(dm?.description).toMatch(/shortcuts/i);
  });

  it('does not call search a command palette', () => {
    const all = [...SHORTCUT_GROUPS, ...DM_SHORTCUT_GROUPS].flatMap((g) => g.shortcuts.map((s) => s.description));
    expect(all.join(' ')).not.toMatch(/command palette/i);
  });
});
