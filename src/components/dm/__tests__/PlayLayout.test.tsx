/**
 * The Play page layout: one type switcher, the medium side panel with its tabs, the scene as sections (in order, empty
 * ones left out), the clamped description, the one-line breadcrumb, and the card stack. jsdom has no layout, so these
 * tests check structure, attributes and the stylesheet text, not pixels.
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

const LONG_BODY = [
  'A low, smoke-stained common room with a long bar and a fire that is never allowed to die. ' + 'The regulars keep to the corners and watch the door. '.repeat(4),
  "Seline's room: DC 13 Investigation finds a loose floorboard with a ledger under it.",
  'The cellar door behind the bar is barred from the inside. THE-END-MARKER',
].join('\n\n');

const MENU_ITEMS = Array.from({ length: 12 }, (_, i) => ({ name: `Dish ${i + 1}`, kind: 'other' as const, priceText: `${i + 1} sp` }));

function seed(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNote(d, 'c', mk('realm', 'location', 'Aldmere', { placeKind: 'realm' }), 1);
  d = saveNote(d, 'c', mk('region', 'location', 'Hollowmoor', { parentId: 'realm', placeKind: 'region' }), 1);
  d = saveNote(d, 'c', mk('vale', 'location', 'The Vale', { parentId: 'region' }), 1);
  d = saveNote(d, 'c', mk('town', 'location', 'Thornwick', { parentId: 'vale', placeKind: 'town' }), 1);
  d = saveNote(
    d,
    'c',
    mk('inn', 'location', 'The Shorn Ram', {
      parentId: 'town',
      placeKind: 'inn',
      tags: ['food', 'rumours'],
      body: LONG_BODY,
      tableIds: ['rumours'],
      menu: { sections: [{ items: MENU_ITEMS }] },
      roomTemplate: { readAloud: 'Smoke and song.', dmReality: 'The cellar hides a smuggler.' },
    }),
    1,
  );
  d = saveNote(d, 'c', mk('cellar', 'location', 'The cellar', { parentId: 'inn' }), 1);
  d = saveNote(d, 'c', mk('smithy', 'location', 'The Smithy', { parentId: 'town', body: 'Short and sooty.' }), 1);
  d = saveNote(d, 'c', mk('mara', 'npc', 'Mara Quill', { role: 'Innkeeper', body: 'Runs the Ram.', memberships: [{ placeId: 'inn', role: 'owner' }] }), 1);
  d = saveNote(d, 'c', mk('tobin', 'npc', 'Tobin Gray', { role: 'Regular', memberships: [{ placeId: 'inn', role: 'regular' }] }), 1);
  d = saveNote(d, 'c', mk('quest', 'quest', 'Find the smuggler', { placeId: 'inn' }), 1);
  d = saveNote(d, 'c', mk('guild', 'faction', 'River Guild', { presence: [{ placeId: 'inn', kind: 'mole', note: 'Watches the door.' }] }), 1);
  d = saveRoute(d, 'c', { id: 'r1', fromId: 'inn', toId: 'smithy', name: 'The Lane', travelTime: '10 minutes', terrain: 'road' }, 1);
  d = saveThread(d, 'c', { ...newThread('ember', 'The ember'), kind: 'ember', description: 'A slow fuse.', states: ['Lit', 'Dead'], currentState: 'Lit', dmOnly: false }, 1);
  d = setThreadLink(d, 'c', { type: 'place', id: 'inn' }, { threadId: 'ember' }, 1);
  d = saveTable(d, 'c', { id: 'rumours', name: 'Ram rumours', mode: 'list', rows: [{ text: 'The smith owes money.', weight: 1 }] }, 1);
  d = saveEncounter(d, 'c', { ...createEncounter('e1', 'Cellar ambush', 1), placeId: 'inn' }, 1);
  return d;
}

const search = () => screen.getByRole('combobox', { name: 'Search the campaign' }) as HTMLInputElement;
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });
const makeScene = (title: string) => {
  type(title);
  fireEvent.click(screen.getAllByRole('option', { name: new RegExp(`^${title}\\.`) })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Make current scene' }));
};
const scene = () => within(screen.getByTestId('play-scene'));
const panes = () => screen.getByTestId('play-page').querySelector('[data-side]') as HTMLElement;
const css = readFileSync(join(process.cwd(), 'src/components/dm/play.module.css'), 'utf8');

beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});

describe('Play layout: the Find panel', () => {
  it('has one type switcher for search and browse, and a full-width search box that is not cut off', () => {
    render(<Routed initial="play" />);
    expect(within(screen.getByRole('tablist', { name: 'Type' })).getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'All',
      'Places',
      'NPCs',
      'Encounters',
      'Quests',
      'Factions',
      'Threads',
      'Tables',
      'Notes',
    ]);
    expect(screen.queryByRole('list', { name: 'Filter by type' })).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Browse the campaign' })).toBeNull();
    expect(search().placeholder).toBe('Search everything');
    expect(search().title).toMatch(/places, NPCs, quests/i);
  });

  it('narrows the search to the chosen type, with the same switcher', () => {
    render(<Routed initial="play" />);
    fireEvent.click(screen.getByRole('tab', { name: 'NPCs' }));
    type('r');
    const groups = within(screen.getByRole('listbox', { name: 'Results' })).getAllByRole('group');
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['NPCs']);
    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    expect(within(screen.getByRole('listbox', { name: 'Results' })).getAllByRole('group').length).toBeGreaterThan(1);
  });

  it('keeps Pins and Recents as collapsible sections with counts that stay open or closed per device', () => {
    render(<Routed initial="play" />);
    const pins = screen.getByRole('region', { name: 'Pins' });
    const details = pins.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(true);
    details.open = false;
    fireEvent(details, new Event('toggle'));
    expect(localStorage.getItem('dm-play-open:find-pins')).toBe('0');
    cleanup();
    render(<Routed initial="play" />);
    expect((screen.getByRole('region', { name: 'Pins' }).querySelector('details') as HTMLDetailsElement).open).toBe(false);
  });
});

describe('Play layout: the side panel and the panes', () => {
  it('has the three panels, the side tabs with a card count badge, and the narrow pane bar', () => {
    render(<Routed initial="play" />);
    expect(panes().getAttribute('data-side')).toBe('find');
    const tabs = within(screen.getByRole('tablist', { name: 'Side panel' })).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Find', 'Cards']);
    expect(screen.queryByTestId('play-cards-badge')).toBeNull();
    expect(within(screen.getByRole('group', { name: 'Play panes' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Find', 'Scene', 'Cards']);
    type('mara');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(screen.getByTestId('play-cards-badge').textContent).toBe('1');
  });

  it('switches the side panel to Cards when a result opens, and back to Find with the / key', () => {
    render(<Routed initial="play" />);
    type('mara');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(panes().getAttribute('data-side')).toBe('cards');
    expect(screen.getByRole('tab', { name: /Cards/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(document.body, { key: '/' });
    expect(panes().getAttribute('data-side')).toBe('find');
    expect(document.activeElement).toBe(search());
  });

  it('moves between the side tabs with the arrow keys (roving tab index)', () => {
    render(<Routed initial="play" />);
    const find = screen.getByRole('tab', { name: 'Find' });
    expect(find.tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: /Cards/ }).tabIndex).toBe(-1);
    fireEvent.keyDown(find, { key: 'ArrowRight' });
    expect(panes().getAttribute('data-side')).toBe('cards');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Cards/ }));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Home' });
    expect(panes().getAttribute('data-side')).toBe('find');
  });

  it('puts the scene first in the page order, then the Find panel, then the cards', () => {
    render(<Routed initial="play" />);
    const sceneEl = screen.getByTestId('play-scene');
    const findEl = screen.getByTestId('play-find-panel');
    const cardsEl = screen.getByTestId('play-cards');
    expect(sceneEl.compareDocumentPosition(findEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(findEl.compareDocumentPosition(cardsEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('Play layout: the scene', () => {
  it('shows the path on one line with every crumb a button, collapses a long chain and opens it on request', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const path = scene().getByRole('list', { name: 'Where this is' });
    expect(path.getAttribute('title')).toBe('Aldmere > Hollowmoor > The Vale > Thornwick > The Shorn Ram');
    // Five crumbs: the first, a "..." button for the middle, the last two.
    expect(within(path).getAllByRole('listitem')).toHaveLength(4);
    expect(within(path).queryByRole('button', { name: 'Go to Hollowmoor' })).toBeNull();
    fireEvent.click(within(path).getByRole('button', { name: /Show the full path: Hollowmoor, The Vale/ }));
    expect(within(path).getByRole('button', { name: 'Go to Hollowmoor' })).toBeTruthy();
    expect(within(path).getAllByRole('listitem')).toHaveLength(5);
    expect(within(path).getByText('The Shorn Ram').getAttribute('aria-current')).toBe('location');
  });

  it('has Back, Clear scene and Pin as icon buttons with names, and the title with kind and tags', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    for (const name of ['Back', 'Clear scene', 'Pin The Shorn Ram']) {
      const b = scene().getByRole('button', { name });
      expect(b.textContent?.trim()).toBe('');
    }
    expect(scene().getByRole('heading', { name: 'The Shorn Ram', level: 2 })).toBeTruthy();
    expect(scene().getByRole('button', { name: 'About Inn' })).toBeTruthy();
    expect(within(scene().getByRole('list', { name: 'Tags' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['food', 'rumours']);
    fireEvent.click(scene().getByRole('button', { name: 'Pin The Shorn Ram' }));
    expect(scene().getByRole('button', { name: 'Unpin The Shorn Ram' }).getAttribute('aria-pressed')).toBe('true');
    expect((JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData).campaigns[0].ext?.play?.pins).toEqual([{ type: 'note', id: 'inn' }]);
  });

  it('clamps a long description with Show more and keeps the full text in the page', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const description = scene().getByRole('region', { name: 'Description' });
    expect(description.textContent).toContain('THE-END-MARKER');
    const toggle = within(description).getByRole('button', { name: 'Show more' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(within(description).getByRole('button', { name: 'Show less' }).getAttribute('aria-expanded')).toBe('true');
    expect(description.textContent).toContain('THE-END-MARKER');
    fireEvent.click(within(description).getByRole('button', { name: 'Show less' }));
    expect(within(description).getByRole('button', { name: 'Show more' })).toBeTruthy();
  });

  it('has no Show more for a short description, keeps paragraphs and bolds a "Label:" line', () => {
    render(<Routed initial="play" />);
    makeScene('The Smithy');
    expect(scene().getByText('Short and sooty.')).toBeTruthy();
    expect(scene().queryByRole('button', { name: 'Show more' })).toBeNull();
    fireEvent.click(within(scene().getByRole('list', { name: 'Where this is' })).getByRole('button', { name: 'Go to Thornwick' }));
    fireEvent.click(scene().getByRole('button', { name: 'Go to The Shorn Ram' }));
    expect(scene().getAllByText(/^The cellar door behind the bar/)).toHaveLength(1);
    const label = scene().getByText("Seline's room:");
    expect(label.tagName).toBe('STRONG');
    const paragraphs = scene().getByRole('region', { name: 'Description' }).querySelectorAll('p');
    expect(paragraphs.length).toBeGreaterThanOrEqual(3);
  });

  it('draws the sections in order and leaves out the empty ones', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const order = [
      'People here',
      'Menu',
      'Rumours and tables',
      'Places around',
      'Routes',
      'Encounters here',
      'Quests here',
      'Factions here',
      'Story threads here',
    ];
    const names = scene()
      .getAllByRole('region')
      .map((r) => r.getAttribute('aria-label') ?? '');
    const positions = order.map((n) => names.indexOf(n));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(screen.getAllByTestId('play-secrets')[0]).toBeTruthy();
    // The Smithy has a parent, a neighbour and a route, and nothing else.
    fireEvent.click(within(scene().getByRole('region', { name: 'Nearby (same parent)' })).getByRole('button', { name: 'Go to The Smithy' }));
    const smithy = scene()
      .getAllByRole('region')
      .map((r) => r.getAttribute('aria-label') ?? '');
    expect(smithy).toContain('Places around');
    expect(smithy).toContain('Routes');
    for (const gone of ['People here', 'Menu', 'Rumours and tables', 'Encounters here', 'Quests here', 'Factions here', 'Story threads here']) {
      expect(smithy).not.toContain(gone);
    }
    expect(scene().queryByTestId('play-secrets')).toBeNull();
    expect(scene().queryByRole('navigation', { name: 'Scene sections' })).toBeNull();
  });

  it('has jump chips for a tall scene, and groups people by role with the role and "when" muted', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const nav = scene().getByRole('navigation', { name: 'Scene sections' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toContain('People here');
    const people = scene().getByRole('region', { name: 'People here' });
    expect(within(people).getAllByRole('heading', { level: 5 }).map((h) => h.textContent)).toEqual(['Owner', 'Regular']);
    expect(within(people).getByRole('button', { name: 'Open Mara Quill' }).title).toContain('Runs the Ram.');
  });

  it('shows the first 8 menu lines and Show all for the rest', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const menu = within(scene().getByTestId('place-menu'));
    expect(menu.getAllByRole('listitem')).toHaveLength(8);
    fireEvent.click(menu.getByRole('button', { name: 'Show all 12 items' }));
    expect(menu.getAllByRole('listitem')).toHaveLength(12);
    expect(menu.getByRole('button', { name: 'Show fewer' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('remembers a collapsed section on this device', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const details = scene().getByRole('region', { name: 'People here' }).querySelector('details') as HTMLDetailsElement;
    details.open = false;
    fireEvent(details, new Event('toggle'));
    expect(localStorage.getItem('dm-play-open:scene-people')).toBe('0');
    cleanup();
    render(<Routed initial="play" />);
    expect((scene().getByRole('region', { name: 'People here' }).querySelector('details') as HTMLDetailsElement).open).toBe(false);
  });
});

describe('Play layout: cards', () => {
  it('does not repeat the current scene as a full card', () => {
    render(<Routed initial="play" />);
    makeScene('The Shorn Ram');
    const card = screen.getByRole('article', { name: 'Place card: The Shorn Ram' });
    expect(within(card).getByText(/This is the current scene/)).toBeTruthy();
    expect(card.textContent).not.toContain('THE-END-MARKER');
    expect(within(card).queryByRole('button', { name: 'Make current scene' })).toBeNull();
    expect(document.body.textContent?.split('THE-END-MARKER').length).toBe(2);
    // Another place still gets its full card, with the one-line path and the action.
    type('Smithy');
    fireEvent.click(screen.getAllByRole('option', { name: /^The Smithy\./ })[0]);
    const smithy = screen.getByRole('article', { name: 'Place card: The Smithy' });
    expect(within(smithy).getByRole('button', { name: 'Make current scene' })).toBeTruthy();
    expect(within(smithy).getByRole('list', { name: 'Where it is' })).toBeTruthy();
  });

  it('keeps the newest card open and older cards as one-line headers that expand on click', () => {
    render(<Routed initial="play" />);
    type('mara');
    fireEvent.keyDown(search(), { key: 'Enter' });
    type('tobin');
    fireEvent.keyDown(search(), { key: 'Enter' });
    const [newest, older] = screen.getAllByTestId('play-card');
    expect(within(newest).queryByRole('button', { name: /^Collapse/ })).toBeNull();
    const toggle = within(older).getByRole('button', { name: /^Expand NPC card: Mara Quill/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(older.querySelector('[hidden]')).toBeTruthy();
    fireEvent.click(toggle);
    expect(within(older).getByRole('button', { name: /^Collapse NPC card: Mara Quill/ }).getAttribute('aria-expanded')).toBe('true');
    expect(older.querySelector('[hidden]')).toBeNull();
    // Pin and Close stay on the header of a collapsed card.
    fireEvent.click(toggle);
    expect(within(older).getByRole('button', { name: 'Close Mara Quill' })).toBeTruthy();
  });
});

describe('Play layout: stylesheet', () => {
  it('lays out by the container width, with the three breakpoints and the scene as its own container', () => {
    expect(css).toMatch(/container:\s*play\s*\/\s*inline-size/);
    expect(css).toMatch(/@container play \(max-width: 759px\)/);
    expect(css).toMatch(/@container play \(min-width: 760px\)/);
    expect(css).toMatch(/@container play \(min-width: 1180px\)/);
    expect(css).toMatch(/container:\s*scene\s*\/\s*inline-size/);
    expect(css).toMatch(/@container scene \(min-width: 700px\)/);
  });

  it('keeps 44px targets by default and shrinks them only for a fine pointer on a window of 768px or more', () => {
    expect(css).toMatch(/--hit:\s*2\.75rem/);
    expect(css).toMatch(/@media \(pointer: fine\) and \(hover: hover\) and \(min-width: 768px\)\s*\{\s*\.page\s*\{\s*--hit:\s*2\.125rem/);
    expect(css).not.toMatch(/@media \(pointer: coarse\)[^{]*\{[^}]*--hit:\s*2\.125rem/);
  });

  it('uses no fixed pixel widths or heights for the panels', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\.srOnly\s*\{[^}]*\}/, '').replace(/@container[^{]*\{|@media[^{]*\{/g, '');
    expect(rules).not.toMatch(/(?:^|[;{\s])(?:width|height):\s*\d+px/);
  });

  it('keeps a readable line length for prose', () => {
    expect(css).toMatch(/\.prose\s*\{[^}]*max-width:\s*75ch/);
  });
});
