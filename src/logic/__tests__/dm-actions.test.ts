import { describe, it, expect } from 'vitest';
import { DM_COMMANDS, dmCommandById, dmCommandForKey } from '../dm-actions';
import { DM_PAGE_INFO } from '../dm-mode';

describe('DM commands', () => {
  it('finds a command by page and letter, ignoring case', () => {
    expect(dmCommandForKey('encounter', 'N')?.id).toBe('next-turn');
    expect(dmCommandForKey('journal', 'n')?.id).toBe('new-session');
    expect(dmCommandForKey('generators', 'n')).toBeUndefined();
    expect(dmCommandById('quick-note')?.page).toBe('journal');
    expect(dmCommandById('nope')).toBeUndefined();
  });

  it('uses single letters that cannot clash with the page keys, once per page', () => {
    const pageKeys = new Set(DM_PAGE_INFO.map((p) => p.shortcut));
    const seen = new Set<string>();
    for (const c of DM_COMMANDS) {
      if (!c.key) continue;
      expect(c.key).toMatch(/^[a-z]$/);
      expect(pageKeys.has(c.key)).toBe(false);
      const id = `${c.page}:${c.key}`;
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  });
});
