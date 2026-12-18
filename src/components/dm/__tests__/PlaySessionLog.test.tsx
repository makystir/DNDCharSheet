/**
 * The optional Play session log: off by default, records scene changes, card opens and table rolls when on,
 * capped at 300, clearable, and added to the latest session note without replacing its text.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { saveTable } from '../../../logic/dm-tables';
import { PLAY_LIMITS } from '../../../logic/dm-play';
import type { DmData, DmNote, DmPlayLogEntry } from '../../../types/dm';
function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const mk = (id: string, kind: DmNote['kind'], title: string, over: Partial<DmNote> = {}): DmNote => ({
  id,
  kind,
  title,
  body: '',
  status: 'open',
  sessionNumber: null,
  createdAt: 1,
  updatedAt: 1,
  visibility: 'players',
  ...over,
});
function seed(withSession = false): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNote(d, 'c', mk('town', 'location', 'Millbrook', { placeKind: 'town' }), 1);
  d = saveNote(d, 'c', mk('inn', 'location', 'The Gilded Goose', { parentId: 'town', placeKind: 'inn', tableIds: ['rumours'] }), 1);
  d = saveNote(d, 'c', mk('mara', 'npc', 'Mara Quill', { role: 'Innkeeper' }), 1);
  d = saveTable(d, 'c', { id: 'rumours', name: 'Inn rumours', mode: 'list', rows: [{ text: 'The smith owes money.', weight: 1 }] }, 1);
  if (withSession) d = saveNote(d, 'c', mk('s1', 'session', 'Session 1', { sessionNumber: 1, body: 'Existing text.' }), 1);
  return d;
}
const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const log = (): DmPlayLogEntry[] => stored().campaigns[0].ext?.play?.log ?? [];
const search = () => screen.getByRole('combobox', { name: 'Search the campaign' });
const openByName = (title: string) => {
  fireEvent.change(search(), { target: { value: title } });
  fireEvent.click(screen.getAllByRole('option', { name: new RegExp(`^${title}\\.`) })[0]);
};
const makeScene = (title: string) => {
  openByName(title);
  fireEvent.click(screen.getAllByRole('button', { name: 'Make current scene' })[0]);
};
const logToggle = () => screen.getByRole('button', { name: 'Session log' });
beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});
describe('Play session log', () => {
  it('is off by default and records nothing', () => {
    render(<Routed initial="play" />);
    expect(logToggle().getAttribute('aria-pressed')).toBe('false');
    makeScene('The Gilded Goose');
    fireEvent.click(screen.getByRole('button', { name: 'Roll Inn rumours' }));
    expect(log()).toEqual([]);
    expect(stored().campaigns[0].ext?.play?.logOn).toBeUndefined();
    expect(screen.queryByTestId('play-log')).toBeNull();
  });
  it('records scene changes, card opens and table rolls with the result when on', () => {
    render(<Routed initial="play" />);
    fireEvent.click(logToggle());
    expect(logToggle().getAttribute('aria-pressed')).toBe('true');
    expect(stored().campaigns[0].ext?.play?.logOn).toBe(true);
    makeScene('The Gilded Goose');
    openByName('Mara Quill');
    fireEvent.click(within(screen.getByTestId('play-scene')).getByRole('button', { name: 'Roll Inn rumours' }));
    const entries = log();
    expect(entries.map((e) => e.kind)).toContain('scene');
    expect(entries.map((e) => e.kind)).toContain('card');
    const roll = entries.find((e) => e.kind === 'roll');
    expect(roll?.text).toContain('The smith owes money.');
    expect(entries.find((e) => e.kind === 'scene')?.text).toBe('Scene: The Gilded Goose');
    expect(entries.find((e) => e.text === 'Opened Mara Quill')?.kind).toBe('card');
    const panel = within(screen.getByTestId('play-log'));
    expect(panel.getAllByRole('listitem').length).toBe(entries.length);
  });
  it('logs a table rolled on a card', () => {
    render(<Routed initial="play" />);
    fireEvent.click(logToggle());
    openByName('Inn rumours');
    fireEvent.click(within(screen.getByRole('article', { name: 'Table card: Inn rumours' })).getByRole('button', { name: 'Roll Inn rumours' }));
    expect(log().some((e) => e.kind === 'roll' && e.text.includes('The smith owes money.'))).toBe(true);
  });
  it('keeps at most 300 entries', () => {
    const d = seed();
    const entries = Array.from({ length: PLAY_LIMITS.log }, (_, i) => ({ at: i + 1, kind: 'card' as const, text: `Opened ${i}` }));
    d.campaigns[0].ext = { play: { logOn: true, log: entries } };
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
    render(<Routed initial="play" />);
    expect(PLAY_LIMITS.log).toBe(300);
    makeScene('Millbrook');
    const after = log();
    expect(after).toHaveLength(300);
    expect(after[after.length - 1].text).toBe('Scene: Millbrook');
    expect(after[0].text).toBe('Opened 2');
  });
  it('clears the log', () => {
    render(<Routed initial="play" />);
    fireEvent.click(logToggle());
    makeScene('Millbrook');
    expect(log().length).toBeGreaterThan(0);
    fireEvent.click(within(screen.getByTestId('play-log')).getByRole('button', { name: 'Clear' }));
    expect(log()).toEqual([]);
    expect(within(screen.getByTestId('play-log')).getByText('Nothing logged yet.')).toBeTruthy();
  });
  it('adds the log to the latest session note without replacing its text', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed(true)));
    render(<Routed initial="play" />);
    fireEvent.click(logToggle());
    makeScene('The Gilded Goose');
    fireEvent.click(within(screen.getByTestId('play-log')).getByRole('button', { name: 'Add log to session note' }));
    const session = stored().campaigns[0].journal.find((n) => n.id === 's1');
    expect(session?.body.startsWith('Existing text.')).toBe(true);
    expect(session?.body).toContain('Scene: The Gilded Goose');
    expect(log().length).toBeGreaterThan(0);
  });
  it('turns recording off again but keeps the entries until they are cleared', () => {
    render(<Routed initial="play" />);
    fireEvent.click(logToggle());
    makeScene('Millbrook');
    const before = log().length;
    fireEvent.click(logToggle());
    makeScene('The Gilded Goose');
    expect(log()).toHaveLength(before);
    expect(screen.getByTestId('play-log')).toBeTruthy();
  });
});
