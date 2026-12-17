import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import type { DmNote } from '../../../types/dm';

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
  ...over,
});

function seed(...notes: DmNote[]) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  for (const n of notes) d = saveNote(d, 'c', n, 1);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}

const list = () => within(screen.getByRole('list', { name: 'Journal entries' }));
const open = (title: string) => fireEvent.click(list().getByRole('button', { name: new RegExp(title) }));

const INN = mk('inn', 'location', 'The Rusty Anchor', {
  placeKind: 'inn',
  tags: ['alehouse', 'waystation'],
  aliases: ['The Anchor'],
  parentId: 'town',
});
const CELLAR = mk('cellar', 'location', 'The cellar', {
  placeKind: 'area',
  parentId: 'inn',
  roomTemplate: { readAloud: 'Barrels line the walls.', dmReality: 'A smugglers tunnel.', interactables: 'A ring.', threats: 'Two smugglers.' },
});
const WAGON = mk('wagon', 'location', "Pedlar's wagon", { placeKind: 'camp', mobile: true, availability: 'appears from day 2' });
const TOWN = mk('town', 'location', 'Marches', { placeKind: 'kingdom', tags: ['government'] });
const MARTA = mk('marta', 'npc', 'Marta Voss', {
  role: 'Innkeeper',
  aliases: ['Old Marta'],
  memberships: [
    { placeId: 'inn', role: 'owner' },
    { placeId: 'cellar', role: 'tender', roleLabel: 'Keeps the key', when: 'from day 3' },
  ],
});
const BOB = mk('bob', 'npc', 'Bob', { role: 'Guard', placeId: 'inn' });

beforeEach(() => localStorage.clear());

describe('Journal: place facts and memberships', () => {
  it('shows kind, aliases, tags and People here on a place', () => {
    seed(INN, CELLAR, TOWN, MARTA, BOB);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    const details = screen.getByTestId('note-details');
    expect(within(details).getByRole('button', { name: 'About Inn' })).toBeInTheDocument();
    expect(within(details).getByTestId('note-aliases')).toHaveTextContent('The Anchor');
    const tags = within(screen.getByTestId('note-tags'));
    expect(tags.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['alehouse', 'waystation']);
    const people = within(screen.getByTestId('people-here'));
    const rows = people.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    // Bob has only a placeId: shown with role "other", described by his own role.
    expect(rows[0]).toHaveTextContent('Bob');
    expect(rows[0]).toHaveTextContent('Guard');
    expect(rows[1]).toHaveTextContent('Marta Voss');
    expect(rows[1]).toHaveTextContent('Owner');
    expect(people.getByRole('button', { name: 'Open Marta Voss' })).toBeInTheDocument();
    fireEvent.click(people.getByRole('button', { name: 'Open Bob' }));
    expect(screen.getByRole('article', { name: 'Bob entry' })).toBeInTheDocument();
  });

  it('gives the kind, role, tag and mobile tooltip triggers a 44px touch target', () => {
    seed(INN, CELLAR, WAGON, TOWN, MARTA);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    const details = within(screen.getByTestId('note-details'));
    expect(details.getByRole('button', { name: 'About Inn' }).className).toMatch(/factTrigger/);
    for (const t of ['alehouse', 'waystation']) {
      expect(details.getByRole('button', { name: `About the tag ${t}` }).className).toMatch(/tagTrigger/);
    }
    expect(within(screen.getByTestId('people-here')).getByRole('button', { name: 'About the role Owner' }).className).toMatch(/factTrigger/);
    open("Pedlar's wagon");
    expect(within(screen.getByTestId('note-mobile')).getByRole('button', { name: 'About mobile places' }).className).toMatch(/factTrigger/);
    // The classes carry the 44px minimum.
    const css = readFileSync(resolve(__dirname, '../journal.module.css'), 'utf8');
    expect(css).toMatch(/button\.factTrigger\s*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/button\.tagTrigger\s*\{[^}]*min-height:\s*44px[^}]*min-width:\s*44px/);
  });
  it('shows the room template sections, the mobile note and Realm for an old kingdom', () => {
    seed(INN, CELLAR, WAGON, TOWN);
    render(<Routed initial="journal" />);
    open('The cellar');
    expect(within(screen.getByTestId('room-readAloud')).getByText('Barrels line the walls.')).toBeInTheDocument();
    expect(within(screen.getByTestId('room-dmReality')).getByText('A smugglers tunnel.')).toBeInTheDocument();
    expect(within(screen.getByTestId('room-interactables')).getByText('A ring.')).toBeInTheDocument();
    expect(within(screen.getByTestId('room-threats')).getByText('Two smugglers.')).toBeInTheDocument();
    open("Pedlar's wagon");
    expect(screen.getByTestId('note-mobile')).toHaveTextContent('appears from day 2');
    expect(screen.queryByTestId('room-readAloud')).toBeNull();
    open('Marches');
    expect(within(screen.getByTestId('note-details')).getByRole('button', { name: 'About Realm' })).toBeInTheDocument();
    expect(screen.queryByTestId('people-here')).toBeNull();
  });

  it('shows Places with the role and the when text on an NPC', () => {
    seed(INN, CELLAR, MARTA);
    render(<Routed initial="journal" />);
    open('Marta Voss');
    const places = within(screen.getByTestId('npc-places'));
    const rows = places.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('The Rusty Anchor');
    expect(rows[0]).toHaveTextContent('Owner');
    expect(rows[1]).toHaveTextContent('The cellar');
    expect(rows[1]).toHaveTextContent('Keeps the key');
    expect(rows[1]).toHaveTextContent('from day 3');
    expect(screen.getByTestId('note-aliases')).toHaveTextContent('Old Marta');
    fireEvent.click(places.getByRole('button', { name: 'Open The cellar' }));
    expect(screen.getByRole('article', { name: 'The cellar entry' })).toBeInTheDocument();
    expect(within(screen.getByTestId('people-here')).getByRole('button', { name: 'Open Marta Voss' })).toBeInTheDocument();
  });

  it('shows nothing extra on an old note without the new fields', () => {
    seed(mk('t', 'location', 'Old town'), mk('n', 'npc', 'Plain'));
    render(<Routed initial="journal" />);
    open('Old town');
    expect(screen.queryByTestId('note-details')).toBeNull();
    expect(screen.queryByTestId('people-here')).toBeNull();
    open('Plain');
    expect(screen.queryByTestId('npc-places')).toBeNull();
  });

  it('finds a place through a tag or an alias in the Journal search', () => {
    seed(INN, TOWN, MARTA);
    render(<Routed initial="journal" />);
    fireEvent.change(screen.getByLabelText('Search titles and text'), { target: { value: 'waystation' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    expect(list().getByRole('button', { name: /The Rusty Anchor/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search titles and text'), { target: { value: 'old marta' } });
    expect(list().getByRole('button', { name: /Marta Voss/ })).toBeInTheDocument();
  });

  it('filters places by kind (an old kingdom counts as realm) and by tag', () => {
    seed(INN, TOWN, WAGON, MARTA);
    render(<Routed initial="journal" />);
    expect(screen.queryByLabelText('Kind of place')).toBeNull();
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'location' } });
    const kind = screen.getByLabelText('Kind of place') as HTMLSelectElement;
    const labels = [...kind.options].map((o) => o.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Any', 'Realm', 'Inn', 'Shop', 'Area', 'Body of water', 'Burial ground']));
    expect(labels).not.toContain('Kingdom');
    fireEvent.change(kind, { target: { value: 'realm' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    expect(list().getByRole('button', { name: /Marches/ })).toBeInTheDocument();
    fireEvent.change(kind, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'alehouse' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    expect(list().getByRole('button', { name: /The Rusty Anchor/ })).toBeInTheDocument();
  });

  it('removes the person from People here when the NPC is deleted, and Undo puts them back', () => {
    seed(INN, MARTA, BOB);
    render(<Routed initial="journal" />);
    open('Marta Voss');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    open('The Rusty Anchor');
    const people = within(screen.getByTestId('people-here'));
    expect(people.queryByRole('button', { name: 'Open Marta Voss' })).toBeNull();
    expect(people.getByRole('button', { name: 'Open Bob' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    open('The Rusty Anchor');
    expect(within(screen.getByTestId('people-here')).getByRole('button', { name: 'Open Marta Voss' })).toBeInTheDocument();
  });

  it('names how many NPCs a deleted place leaves without it', () => {
    seed(INN, MARTA, BOB);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(within(screen.getByRole('dialog')).getByText(/2 NPCs are listed as belonging here/)).toBeInTheDocument();
  });
});
