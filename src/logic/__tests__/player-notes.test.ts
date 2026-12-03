import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character } from '../../types/character';
import {
  MAX_PLAYER_NOTES,
  MAX_PLAYER_NOTE_CHARS,
  addPlayerNote,
  canAddPlayerNote,
  editPlayerNote,
  playerNotesChars,
  removePlayerNote,
  sanitizePlayerNotes,
  visiblePlayerNotes,
  withoutPlayerNotes,
} from '../player-notes';

const base = (): Character => ({ ...BLANK_CHARACTER, name: 'Tester' });

describe('player notes', () => {
  it('adds a trimmed note with its time and keeps the field absent when empty', () => {
    const c = addPlayerNote(base(), '  Hilda runs the inn  ', 'a', 1000);
    expect(c.playerNotes).toEqual([{ id: 'a', text: 'Hilda runs the inn', at: 1000 }]);
    expect(addPlayerNote(base(), '   ', 'b', 1)).toEqual(base());
    expect(base()).not.toHaveProperty('playerNotes');
  });

  it('cuts long text to the limit and refuses a note beyond the cap', () => {
    const c = addPlayerNote(base(), 'x'.repeat(MAX_PLAYER_NOTE_CHARS + 50), 'a', 1);
    expect(c.playerNotes?.[0].text).toHaveLength(MAX_PLAYER_NOTE_CHARS);
    let full = base();
    for (let i = 0; i < MAX_PLAYER_NOTES; i++) full = addPlayerNote(full, `n${i}`, `id${i}`, i);
    expect(canAddPlayerNote(full)).toBe(false);
    expect(addPlayerNote(full, 'one more', 'z', 1)).toBe(full);
  });

  it('edits text and keeps the date, removes, and drops the field when the last note goes', () => {
    let c = addPlayerNote(base(), 'one', 'a', 10);
    c = editPlayerNote(c, 'a', 'two');
    expect(c.playerNotes).toEqual([{ id: 'a', text: 'two', at: 10 }]);
    expect(editPlayerNote(c, 'missing', 'x')).toBe(c);
    expect(editPlayerNote(c, 'a', '  ')).toBe(c);
    c = removePlayerNote(c, 'a');
    expect(c).not.toHaveProperty('playerNotes');
  });

  it('lists newest first and filters by every word, ignoring case', () => {
    let c = addPlayerNote(base(), 'Hilda the innkeeper', 'a', 1);
    c = addPlayerNote(c, 'Clue: the amulet is cursed', 'b', 2);
    expect(visiblePlayerNotes(c.playerNotes ?? [], '').map((n) => n.id)).toEqual(['b', 'a']);
    expect(visiblePlayerNotes(c.playerNotes ?? [], 'AMULET cursed').map((n) => n.id)).toEqual(['b']);
    expect(visiblePlayerNotes(c.playerNotes ?? [], 'dragon')).toEqual([]);
  });

  it('counts note characters and strips notes for a link without them', () => {
    const c = addPlayerNote(addPlayerNote(base(), 'abc', 'a', 1), 'de', 'b', 2);
    expect(playerNotesChars(c.playerNotes ?? [])).toBe(5);
    expect(withoutPlayerNotes(c)).not.toHaveProperty('playerNotes');
  });

  it('sanitizes untrusted data: shape, duplicates, blank text, count and bad dates', () => {
    expect(sanitizePlayerNotes(undefined)).toBeUndefined();
    expect(sanitizePlayerNotes('x')).toBeUndefined();
    expect(sanitizePlayerNotes([{ id: 'a', text: '   ' }])).toBeUndefined();
    expect(
      sanitizePlayerNotes([
        { id: 'a', text: 'ok', at: -5 },
        { id: 'a', text: 'dup', at: 1 },
        { id: '', text: 'no id', at: 1 },
        { id: 'b', text: 'y'.repeat(MAX_PLAYER_NOTE_CHARS + 10), at: 2 },
      ]),
    ).toEqual([
      { id: 'a', text: 'ok', at: 0 },
      { id: 'b', text: 'y'.repeat(MAX_PLAYER_NOTE_CHARS), at: 2 },
    ]);
    const many = Array.from({ length: MAX_PLAYER_NOTES + 20 }, (_, i) => ({ id: `n${i}`, text: 't', at: i }));
    expect(sanitizePlayerNotes(many)).toHaveLength(MAX_PLAYER_NOTES);
  });
});