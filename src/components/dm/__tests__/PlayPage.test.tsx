/**
 * The Play page: search, scene panel, card stack, Back and breadcrumb, keys, hide DM-only and scene memory.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { createEncounter, saveEncounter } from '../../../logic/dm-encounter';
import { newThread, saveRoute, saveThread, setThreadLink } from '../../../logic/dm-threads';
import { saveTable } from '../../../logic/dm-tables';
import { PLAY_HIDE_DM_ONLY_KEY } from '../../../logic/dm-play';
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
  d = saveNote(d, 'c', mk('town', 'location', 'Millbrook', { placeKind: 'town', body: 'A river town.' }), 1);
  d = saveNote(d, 'c', mk('inn', 'location', 'The Gilded Goose', { parentId: 'town', placeKind: 'inn', aliases: ['Goose'], body: 'A warm inn.', tableIds: ['rumours'], roomTemplate: { readAloud: 'Smoke and song.', dmReality: 'The cellar hides a smuggler.' } }), 1);
  d = saveNote(d, 'c', mk('cellar', 'location', 'The Goose cellar', { parentId: 'inn' }), 1);
  d = saveNote(d, 'c', mk('smithy', 'location', 'The Smithy', { parentId: 'town' }), 1);
  d = saveNote(d, 'c', mk('mara', 'npc', 'Mara Quill', { role: 'Innkeeper', memberships: [{ placeId: 'inn', role: 'owner' }] }), 1);
  d = saveNote(d, 'c', mk('tobin', 'npc', 'Tobin Gray', { role: 'Regular', memberships: [{ placeId: 'inn', role: 'regular' }] }), 1);
  d = saveNote(d, 'c', mk('spy', 'npc', 'The Gaunt Spy', { role: 'Informant', visibility: 'dm', memberships: [{ placeId: 'inn', role: 'lodger' }] }), 1);
  d = saveNote(d, 'c', mk('quest', 'quest', 'Find the smuggler', { placeId: 'inn' }), 1);
  d = saveNote(d, 'c', mk('guild', 'faction', 'River Guild', { presence: [{ placeId: 'inn', kind: 'mole', note: 'Watches the door.' }] }), 1);
  d = saveRoute(d, 'c', { id: 'r1', fromId: 'inn', toId: 'smithy', name: 'The Lane', travelTime: '10 minutes', terrain: 'road' }, 1);
  d = saveThread(d, 'c', { ...newThread('ember', 'The goose ember'), kind: 'ember', description: 'A slow fuse.', states: ['Lit', 'Failing', 'Dead'], currentState: 'Lit', dmOnly: false }, 1);
  d = setThreadLink(d, 'c', { type: 'place', id: 'inn' }, { threadId: 'ember' }, 1);
  d = saveTable(d, 'c', { id: 'rumours', name: 'Inn rumours', mode: 'list', rows: [{ text: 'The smith owes money.', weight: 1 }] }, 1);
  d = saveEncounter(d, 'c', { ...createEncounter('e1', 'Cellar ambush', 1), placeId: 'inn' }, 1);
  return d;
}

const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const search = () => screen.getByRole('combobox', { name: 'Search the campaign' }) as HTMLInputElement;
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });
const options = () => within(screen.getByRole('listbox', { name: 'Results' })).getAllByRole('option');
const openByName = (title: string) => fireEvent.click(screen.getAllByRole('option', { name: new RegExp(`^${title}\\.`) })[0]);
const makeScene = (title: string) => {
  type(title);
  openByName(title);
  fireEvent.click(screen.getByRole('button', { name: 'Make current scene' }));
};
const scene = () => within(screen.getByTestId('play-scene'));

beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});

describe('Play page', () => {
  it('opens from the navigation as the first item under Run, with the p key, and focuses the search', () => {
    render(<Routed initial="party" />);
    const nav = screen.getByRole('navigation', { name: 'Dungeon Master navigation' });
    expect(within(within(nav).getByRole('group', { name: 'Run' })).getAllByRole('button')[0].textContent).toContain('Play');
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByTestId('play-page')).toBeTruthy();
    expect(document.activeElement).toBe(search());
  });

  it('links from the scene to the Encounter page, and Back to Play returns', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    fireEvent.click(within(screen.getByTestId('play-scene')).getByTestId('open-encounter'));
    expect(screen.getByRole('heading', { name: 'Cellar ambush' })).toBeTruthy();
    expect(stored().campaigns[0].activeEncounterId).toBe('e1');
    fireEvent.click(screen.getByTestId('back-to-play'));
    expect(screen.getByTestId('play-page')).toBeTruthy();
  });
  it('offers no Open Encounter link on a scene without an encounter', () => {
    render(<Routed initial="play" />);
    makeScene('The Smithy');
    expect(screen.queryByTestId('open-encounter')).toBeNull();
  });
  it('shows empty states with no campaign and with no places', () => {
    localStorage.clear();
    render(<Routed initial="play" />);
    expect(screen.getByText(/Create a campaign first/)).toBeTruthy();
    cleanup();
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Empty', now: 1 })));
    render(<Routed initial="play" />);
    expect(screen.getByTestId('play-no-places')).toBeTruthy();
  });

  it('finds an entry by alias, groups and marks the match, and announces the count', () => {
    render(<Routed initial="play" />);
    type('goose');
    expect(screen.getByTestId('play-result-count').textContent).toMatch(/\d+ results?/);
    expect(screen.getByRole('group', { name: 'Places' })).toBeTruthy();
    const marks = document.querySelectorAll('mark');
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent?.toLowerCase()).toBe('goose');
  });

  it('opens the active result with Enter and moves with the arrow keys', () => {
    render(<Routed initial="play" />);
    type('mara');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(screen.getByRole('article', { name: /NPC card: Mara Quill/ })).toBeTruthy();
    type('t');
    const before = options();
    expect(before.length).toBeGreaterThan(1);
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
  });

  it('makes a place the scene and shows parent, siblings, children, routes, people by role and linked items', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    const s = scene();
    expect(s.getByRole('heading', { name: 'The Gilded Goose' })).toBeTruthy();
    expect(s.getByRole('region', { name: 'Parent' }).textContent).toContain('Millbrook');
    expect(s.getByRole('region', { name: 'Inside' }).textContent).toContain('The Goose cellar');
    expect(s.getByRole('region', { name: 'Nearby (same parent)' }).textContent).toContain('The Smithy');
    expect(s.getByRole('region', { name: 'Routes' }).textContent).toContain('10 minutes');
    const people = s.getByRole('region', { name: 'People here' });
    expect(people.textContent).toContain('Mara Quill');
    expect(people.textContent?.indexOf('Mara Quill')).toBeLessThan(people.textContent?.indexOf('Tobin Gray') ?? 0);
    expect(s.getByRole('region', { name: 'Quests here' }).textContent).toContain('Find the smuggler');
    expect(s.getByRole('region', { name: 'Factions here' }).textContent).toContain('River Guild');
    expect(s.getByRole('region', { name: 'Encounters here' }).textContent).toContain('Cellar ambush');
    fireEvent.click(s.getByRole('button', { name: 'Roll Inn rumours' }));
    expect(s.getByTestId('table-result-rumours').textContent).toContain('The smith owes money.');
  });

  it('keeps secrets collapsed and renders imported text as text', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    const secrets = screen.getAllByTestId('play-secrets')[0] as HTMLDetailsElement;
    expect(secrets.open).toBe(false);
    expect(secrets.textContent).toContain('The cellar hides a smuggler.');
  });

  it('opens an NPC card and changes a thread state, which is saved', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    fireEvent.change(scene().getByRole('combobox', { name: 'State of The goose ember' }), { target: { value: 'Failing' } });
    expect(stored().campaigns[0].ext?.threads?.[0].currentState).toBe('Failing');
    fireEvent.click(scene().getByRole('button', { name: 'Open Mara Quill' }));
    expect(screen.getByRole('article', { name: /NPC card: Mara Quill/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to encounter' })).toBeTruthy();
  });

  it('navigates with the breadcrumb, Back and Alt+Left, and closes the top card with Escape', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    fireEvent.click(scene().getByRole('button', { name: 'Go to The Goose cellar' }));
    expect(scene().getByRole('heading', { name: 'The Goose cellar' })).toBeTruthy();
    fireEvent.click(scene().getByRole('button', { name: 'Back' }));
    expect(scene().getByRole('heading', { name: 'The Gilded Goose' })).toBeTruthy();
    fireEvent.click(within(scene().getByRole('list', { name: 'Where this is' })).getByRole('button', { name: 'Go to Millbrook' }));
    expect(scene().getByRole('heading', { name: 'Millbrook' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
    expect(scene().getByRole('heading', { name: 'The Gilded Goose' })).toBeTruthy();
    type('mara');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(screen.getAllByTestId('play-card')).toHaveLength(2);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getAllByTestId('play-card')).toHaveLength(1);
    expect(screen.queryByRole('article', { name: /NPC card: Mara Quill/ })).toBeNull();
  });

  it('clears the scene but keeps recents', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    fireEvent.click(scene().getByRole('button', { name: 'Clear scene' }));
    expect(screen.getByText(/No scene yet/)).toBeTruthy();
    const play = stored().campaigns[0].ext?.play;
    expect(play?.sceneId).toBeUndefined();
    expect(play?.recents?.length).toBe(1);
  });

  it('remembers the scene, history, pins and recents after a remount', () => {
    const first = render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    fireEvent.click(within(scene().getByRole('region', { name: 'Nearby (same parent)' })).getByRole('button', { name: 'Go to The Smithy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pin The Gilded Goose' }));
    first.unmount();
    render(<Routed initial="play" />);
    expect(scene().getByRole('heading', { name: 'The Smithy' })).toBeTruthy();
    expect(within(screen.getByTestId('play-scene')).getByRole('button', { name: 'Back' })).toHaveProperty('disabled', false);
    const play = stored().campaigns[0].ext?.play;
    expect(play?.pins).toEqual([{ type: 'note', id: 'inn' }]);
    expect(within(screen.getByRole('region', { name: 'Recents' })).getByRole('button', { name: 'Open The Gilded Goose' })).toBeTruthy();
  });

  it('hides DM-only people, threads and secrets, and remembers the choice on this device', () => {
    render(<Routed initial="play" />);
    makeScene('The Gilded Goose');
    expect(scene().getByRole('region', { name: 'People here' }).textContent).toContain('The Gaunt Spy');
    fireEvent.click(screen.getByRole('button', { name: /Hide DM-only/ }));
    expect(screen.getByRole('button', { name: /Hide DM-only/ }).getAttribute('aria-pressed')).toBe('true');
    expect(scene().getByRole('region', { name: 'People here' }).textContent).not.toContain('The Gaunt Spy');
    expect(screen.queryByTestId('play-secrets')).toBeNull();
    type('gaunt');
    expect(within(screen.getByRole('listbox', { name: 'Results' })).queryAllByRole('option')).toHaveLength(0);
    expect(localStorage.getItem(PLAY_HIDE_DM_ONLY_KEY)).toBe('true');
  });

  it('does not render journal text as HTML', () => {
    const d = seed();
    d.campaigns[0].journal[0].body = '<img src=x onerror=alert(1)> <b>bold</b>';
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
    render(<Routed initial="play" />);
    makeScene('Millbrook');
    expect(document.querySelector('img')).toBeNull();
    expect(scene().getByText(/<b>bold<\/b>/)).toBeTruthy();
  });

  it('uses no dangerouslySetInnerHTML in the Play sources', () => {
    for (const f of ['PlayPage', 'PlaySearch', 'PlayScene', 'PlayCards']) {
      expect(readFileSync(join(process.cwd(), 'src/components/dm', f + '.tsx'), 'utf8')).not.toContain('dangerouslySetInnerHTML');
    }
  });
});
