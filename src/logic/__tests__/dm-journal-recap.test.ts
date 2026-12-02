import { describe, it, expect } from 'vitest';
import {
  NOTE_TEMPLATES,
  NOTE_KINDS,
  SESSION_TEMPLATE,
  newNote,
  openThreads,
  parseChecklist,
  toggleChecklistLine,
} from '../dm-journal';
import { buildRecap, buildRecapText, extractSection, latestSession } from '../dm-recap';
import type { DmNote } from '../../types/dm';

function note(over: Partial<DmNote>): DmNote {
  return { id: 'n', kind: 'note', title: 'T', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, ...over };
}

describe('journal templates', () => {
  it('has one template per kind, with sessions on the session outline and plain notes empty', () => {
    expect(Object.keys(NOTE_TEMPLATES).sort()).toEqual([...NOTE_KINDS].sort());
    expect(NOTE_TEMPLATES.session).toBe(SESSION_TEMPLATE);
    expect(NOTE_TEMPLATES.note).toBe('');
  });
  it('names the three attitudes of the DMG and has a Secret line for NPCs', () => {
    expect(NOTE_TEMPLATES.npc).toMatch(/Secret:/);
    expect(NOTE_TEMPLATES.npc).toMatch(/Friendly, Indifferent or Hostile/);
  });
  it('starts a new entry from its kind template', () => {
    expect(newNote([], { id: 'a', kind: 'quest', now: 1 }).body).toBe(NOTE_TEMPLATES.quest);
    expect(newNote([], { id: 'a', kind: 'npc', now: 1 }).body).toBe(NOTE_TEMPLATES.npc);
    expect(newNote([], { id: 'a', kind: 'note', now: 1 }).body).toBe('');
    expect(parseChecklist(NOTE_TEMPLATES.quest)).toHaveLength(1);
  });
});

describe('checklists', () => {
  const body = 'Goals\n- [ ] Find the key\n- [x] Meet Mira\nplain line\n* [ ] Star bullet';
  it('lists checklist lines with their line numbers', () => {
    expect(parseChecklist(body)).toEqual([
      { line: 1, checked: false, text: 'Find the key' },
      { line: 2, checked: true, text: 'Meet Mira' },
      { line: 4, checked: false, text: 'Star bullet' },
    ]);
  });
  it('toggles one line both ways and ignores other lines', () => {
    const on = toggleChecklistLine(body, 1);
    expect(on.split('\n')[1]).toBe('- [x] Find the key');
    expect(toggleChecklistLine(on, 1)).toBe(body);
    expect(toggleChecklistLine(body, 3)).toBe(body);
    expect(toggleChecklistLine(body, 99)).toBe(body);
    expect(toggleChecklistLine(body, 2).split('\n')[2]).toBe('- [ ] Meet Mira');
  });
  it('counts open quests and unchecked items in open quests and sessions only', () => {
    const journal = [
      note({ id: 'q1', kind: 'quest', status: 'open', body: '- [ ] a\n- [x] b\n- [ ] \n' }),
      note({ id: 'q2', kind: 'quest', status: 'done', body: '- [ ] ignored' }),
      note({ id: 's', kind: 'session', sessionNumber: 1, body: '- [ ] c' }),
      note({ id: 'n', kind: 'note', body: '- [ ] ignored too' }),
    ];
    expect(openThreads(journal)).toEqual({ openQuests: 1, uncheckedItems: 2 });
    expect(openThreads([])).toEqual({ openQuests: 0, uncheckedItems: 0 });
  });
});

describe('recap', () => {
  const session = note({
    id: 's2',
    kind: 'session',
    title: 'Session 2',
    sessionNumber: 2,
    body: 'Recap:\nThey fled the keep.\n\nWhat happened:\nA lot.\n\nloose ends\nWho sent the letter?\n\nNext time:\nReturn to the keep.\n',
  });
  it('picks the highest-numbered session', () => {
    const older = note({ id: 's1', kind: 'session', sessionNumber: 1 });
    expect(latestSession([older, session])?.id).toBe('s2');
    expect(latestSession([])).toBeUndefined();
  });
  it('extracts sections case-insensitively, with or without the colon, stopping at the next heading', () => {
    expect(extractSection(session.body, 'Recap')).toBe('They fled the keep.');
    expect(extractSection(session.body, 'Loose ends')).toBe('Who sent the letter?');
    expect(extractSection(session.body, 'Next time')).toBe('Return to the keep.');
    expect(extractSection('nothing here', 'Recap')).toBe('');
  });
  it('falls back to the start of the text when the headings were deleted', () => {
    const r = buildRecap({ journal: [note({ kind: 'session', sessionNumber: 1, body: 'We just wrote prose.' })], encounters: [] });
    expect(r).toMatchObject({ recap: 'We just wrote prose.', usedFallback: true, looseEnds: '', nextTime: '' });
    const long = buildRecap({ journal: [note({ kind: 'session', sessionNumber: 1, body: 'x'.repeat(2000) })], encounters: [] });
    expect(long.recap.length).toBeLessThan(700);
  });
  it('handles a campaign with no sessions', () => {
    const r = buildRecap({ journal: [], encounters: [] });
    expect(r).toMatchObject({ recap: '', openQuests: [], usedFallback: false });
    expect(r.session).toBeUndefined();
    expect(buildRecapText({ name: 'Camp', journal: [], encounters: [] })).toBe('Previously on Camp\n\nNothing recorded yet.');
  });
  it('writes the text with sections, open quests and the last encounter', () => {
    const text = buildRecapText({
      name: 'Camp',
      journal: [session, note({ id: 'q', kind: 'quest', title: 'Find Mira', status: 'open' }), note({ id: 'q2', kind: 'quest', title: 'Done one', status: 'done' })],
      encounters: [{ name: 'Ambush' }, { name: 'Boss fight' }] as never,
    });
    expect(text).toContain('Previously on Camp');
    expect(text).toContain('Session 2 (session 2)');
    expect(text).toContain('Recap:\nThey fled the keep.');
    expect(text).toContain('Loose ends:\nWho sent the letter?');
    expect(text).toContain('Next time:\nReturn to the keep.');
    expect(text).toContain('Open quests: Find Mira');
    expect(text).not.toContain('Done one');
    expect(text).toContain('Last encounter: Boss fight');
  });
});
