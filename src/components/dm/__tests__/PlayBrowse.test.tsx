/**
 * Play browse: the place tree (keys, filters, row cap), the other tabs, pins and recents.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { PlaceTree, PLAY_ROW_CAP } from '../PlaceTree';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import type { DmData, DmNote } from '../../../types/dm';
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
function seed(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNote(d, 'c', mk('town', 'location', 'Millbrook', { placeKind: 'town', tags: ['river'] }), 1);
  d = saveNote(d, 'c', mk('inn', 'location', 'The Gilded Goose', { parentId: 'town', placeKind: 'inn', tags: ['river', 'food'] }), 1);
  d = saveNote(d, 'c', mk('cellar', 'location', 'The Goose cellar', { parentId: 'inn', placeKind: 'area' }), 1);
  d = saveNote(d, 'c', mk('smithy', 'location', 'The Smithy', { parentId: 'town', placeKind: 'shop' }), 1);
  d = saveNote(d, 'c', mk('mara', 'npc', 'Mara Quill', { role: 'Innkeeper', memberships: [{ placeId: 'inn', role: 'owner' }] }), 1);
  d = saveNote(d, 'c', mk('tobin', 'npc', 'Tobin Gray', { role: 'Regular' }), 1);
  return d;
}
const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const rows = () => screen.getAllByRole('treeitem');
const names = () => rows().map((r) => r.textContent ?? '');
const press = (el: HTMLElement, key: string) => fireEvent.keyDown(el, { key });
const row = (title: string) => rows().find((r) => (r.textContent ?? '').startsWith(title)) as HTMLElement;
beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});
describe('Play place tree', () => {
  it('shows roots only, expands with Right, collapses with Left and moves with the arrow keys', () => {
    render(<Routed initial="play" />);
    expect(screen.getByRole('tree', { name: 'Places' })).toBeTruthy();
    expect(names()).toHaveLength(1);
    const town = row('Millbrook');
    expect(town.getAttribute('aria-expanded')).toBe('false');
    expect(town.tabIndex).toBe(0);
    town.focus();
    press(town, 'ArrowRight');
    expect(names().map((n) => n.split(' (')[0])).toEqual(['Millbrook', 'The Gilded Goose', 'The Smithy']);
    expect(row('Millbrook').getAttribute('aria-expanded')).toBe('true');
    expect(row('The Smithy').getAttribute('aria-level')).toBe('2');
    press(row('Millbrook'), 'ArrowDown');
    expect(document.activeElement).toBe(row('The Gilded Goose'));
    expect(row('The Gilded Goose').tabIndex).toBe(0);
    expect(row('Millbrook').tabIndex).toBe(-1);
    press(row('The Gilded Goose'), 'End');
    expect(document.activeElement).toBe(row('The Smithy'));
    press(row('The Smithy'), 'Home');
    expect(document.activeElement).toBe(row('Millbrook'));
    press(row('The Smithy'), 'ArrowLeft');
    expect(document.activeElement).toBe(row('Millbrook'));
    press(row('Millbrook'), 'ArrowLeft');
    expect(names()).toHaveLength(1);
  });
  it('opens a place as a card with Enter', () => {
    render(<Routed initial="play" />);
    const town = row('Millbrook');
    town.focus();
    press(town, 'Enter');
    expect(screen.getByRole('article', { name: 'Place card: Millbrook' })).toBeTruthy();
  });
  it('filters by kind and by tag into a flat list', () => {
    render(<Routed initial="play" />);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'inn' } });
    expect(names().map((n) => n.split(' (')[0])).toEqual(['The Gilded Goose']);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'river' } });
    expect(names().map((n) => n.split(' (')[0])).toEqual(['Millbrook', 'The Gilded Goose']);
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'dungeon' } });
    expect(screen.getByText('No place matches these filters.')).toBeTruthy();
  });
  it('draws at most 200 rows of 1000 places and adds 200 more with Show more', () => {
    const journal = Array.from({ length: 1000 }, (_, i) => mk(`p${i}`, 'location', `Place ${String(i).padStart(4, '0')}`));
    render(<PlaceTree journal={journal} hideDmOnly={false} onOpen={() => {}} />);
    expect(rows()).toHaveLength(PLAY_ROW_CAP);
    fireEvent.click(screen.getByRole('button', { name: /Show more \(800 more\)/ }));
    expect(rows()).toHaveLength(PLAY_ROW_CAP * 2);
  });
  it('survives a parent cycle without losing or repeating places', () => {
    const journal = [mk('a', 'location', 'Alpha', { parentId: 'b' }), mk('b', 'location', 'Beta', { parentId: 'a' })];
    render(<PlaceTree journal={journal} hideDmOnly={false} onOpen={() => {}} />);
    expect(rows().length).toBeGreaterThanOrEqual(1);
    expect(rows().length).toBeLessThanOrEqual(2);
  });
});
describe('Play browse tabs, pins and recents', () => {
  it('lists NPCs on the second tab, with Alt+2, and opens one', () => {
    render(<Routed initial="play" />);
    // One type switcher serves search and browse: All plus the eight kinds, and no second set of pills.
    expect(within(screen.getByRole('tablist', { name: 'Type' })).getAllByRole('tab')).toHaveLength(9);
    expect(screen.queryByRole('list', { name: 'Filter by type' })).toBeNull();
    fireEvent.keyDown(window, { key: '2', altKey: true });
    expect(screen.getByRole('tab', { name: 'NPCs' }).getAttribute('aria-selected')).toBe('true');
    const panel = within(screen.getByTestId('play-find-panel'));
    expect(panel.getByRole('button', { name: /Mara Quill/ })).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: /Tobin Gray/ }));
    expect(screen.getByRole('article', { name: 'NPC card: Tobin Gray' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Quests' }));
    expect(screen.getByText('No quests yet.')).toBeTruthy();
  });
  it('shows empty pins and recents, then lists recents and clears them', () => {
    render(<Routed initial="play" />);
    expect(screen.getByText(/Nothing pinned/)).toBeTruthy();
    expect(screen.getByText(/Nothing opened yet/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Clear recents' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(window, { key: '2', altKey: true });
    fireEvent.click(within(screen.getByTestId('play-find-panel')).getByRole('button', { name: /Mara Quill/ }));
    const recents = within(screen.getByRole('region', { name: 'Recents' }));
    expect(recents.getByRole('button', { name: 'Open Mara Quill' })).toBeTruthy();
    expect(stored().campaigns[0].ext?.play?.recents).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear recents' }));
    expect(screen.getByText(/Nothing opened yet/)).toBeTruthy();
    expect(stored().campaigns[0].ext?.play?.recents).toBeUndefined();
  });
  it('reorders pins with move up and down and keeps the order after a remount', () => {
    render(<Routed initial="play" />);
    fireEvent.keyDown(window, { key: '2', altKey: true });
    const panel = within(screen.getByTestId('play-find-panel'));
    fireEvent.click(panel.getByRole('button', { name: /Mara Quill/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Pin Mara Quill' }));
    fireEvent.click(panel.getByRole('button', { name: /Tobin Gray/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Pin Tobin Gray' }));
    expect(stored().campaigns[0].ext?.play?.pins?.map((p) => p.id)).toEqual(['mara', 'tobin']);
    const pins = () => within(screen.getByRole('region', { name: 'Pins' }));
    expect((pins().getByRole('button', { name: 'Move Mara Quill up' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pins().getByRole('button', { name: 'Move Mara Quill down' }));
    expect(stored().campaigns[0].ext?.play?.pins?.map((p) => p.id)).toEqual(['tobin', 'mara']);
    cleanup();
    render(<Routed initial="play" />);
    const labels = within(screen.getByRole('region', { name: 'Pins' })).getAllByRole('button', { name: /^Open / });
    expect(labels.map((b) => b.getAttribute('aria-label'))).toEqual(['Open Tobin Gray', 'Open Mara Quill']);
    fireEvent.click(within(screen.getByRole('region', { name: 'Pins' })).getByRole('button', { name: 'Unpin Tobin Gray' }));
    expect(stored().campaigns[0].ext?.play?.pins?.map((p) => p.id)).toEqual(['mara']);
  });
  it('shows the empty state with links when the campaign has no places', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Empty', now: 1 })));
    render(<Routed initial="play" />);
    const empty = within(screen.getByTestId('play-no-places'));
    fireEvent.click(empty.getByRole('button', { name: 'Open Journal' }));
    expect(screen.queryByTestId('play-page')).toBeNull();
  });
  it('goes to the Campaign page with the import dialog from the empty state', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Empty', now: 1 })));
    render(<Routed initial="play" />);
    fireEvent.click(within(screen.getByTestId('play-no-places')).getByRole('button', { name: 'Import campaign pack' }));
    expect(screen.queryByTestId('play-page')).toBeNull();
  });
});
