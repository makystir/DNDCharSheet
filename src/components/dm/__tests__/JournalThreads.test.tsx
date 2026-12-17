/**
 * Story threads, routes, faction presence, several places and timing in the Journal and on the Encounter page
 * (campaign pack format 1.1, group 4).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { createEncounter, saveEncounter } from '../../../logic/dm-encounter';
import { newThread, saveRoute, saveThread, setThreadLink } from '../../../logic/dm-threads';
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
  ...over,
});
function seed(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNote(d, 'c', mk('lighthouse', 'location', 'The lighthouse', { placeKind: 'pointOfInterest' }), 1);
  d = saveNote(d, 'c', mk('chapel', 'location', 'The Chapel', { placeKind: 'temple' }), 1);
  d = saveNote(d, 'c', mk('cara', 'npc', 'Cara Voss', { role: 'Priest' }), 1);
  d = saveNote(
    d,
    'c',
    mk('guild', 'faction', 'Harbour Watch', { presence: [{ placeId: 'chapel', kind: 'mole', npcId: 'cara', note: 'Listens to confessions.' }] }),
    1,
  );
  d = saveNote(d, 'c', mk('quest', 'quest', 'Find Tomas', { placeId: 'lighthouse', placeIds: ['chapel'], timing: 'within nine days' }), 1);
  d = saveThread(d, 'c', { ...newThread('ember', 'The lighthouse ember'), kind: 'ember', description: 'The old light keeps the sea asleep.', states: ['Lit', 'Failing', 'Dead'], currentState: 'Lit' }, 1);
  d = setThreadLink(d, 'c', { type: 'place', id: 'chapel' }, { threadId: 'ember', note: 'The window faces the lighthouse.', effect: 'the chapel window cracks when this reaches Dead' }, 1);
  d = setThreadLink(d, 'c', { type: 'npc', id: 'cara' }, { threadId: 'ember' }, 1);
  d = saveRoute(d, 'c', { id: 'r1', fromId: 'lighthouse', toId: 'chapel', name: 'The Causeway', travelTime: '2 hours on foot', terrain: 'tidal' }, 1);
  d = setThreadLink(d, 'c', { type: 'route', id: 'r1' }, { threadId: 'ember', effect: 'floods at Dead' }, 1);
  const enc = { ...createEncounter('e1', 'Raid', 1), placeId: 'lighthouse', placeIds: ['chapel'], timing: 'night 2', threadLinks: [{ threadId: 'ember', effect: 'Failing' }] };
  d = saveEncounter(d, 'c', enc, 1);
  return d;
}
const list = () => within(screen.getByRole('list', { name: 'Journal entries' }));
const open = (title: string) => fireEvent.click(list().getByRole('button', { name: new RegExp(title) }));
const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});

describe('Story threads panel', () => {
  it('lists the threads and shows the states, description and linked entries with their effect', () => {
    render(<Routed initial="journal" />);
    const panel = screen.getByTestId('threads-panel');
    fireEvent.click(within(panel).getByRole('button', { name: /The lighthouse ember · Lit/ }));
    const detail = screen.getByTestId('thread-detail');
    expect(within(detail).getByText('The old light keeps the sea asleep.')).toBeTruthy();
    const states = within(detail).getByRole('group', { name: 'State of The lighthouse ember' });
    expect(within(states).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lit', 'Failing', 'Dead', 'Undo last change']);
    expect(within(states).getByRole('button', { name: 'Lit' }).getAttribute('aria-pressed')).toBe('true');
    const linked = screen.getByTestId('thread-linked');
    expect(within(linked).getByText('The Chapel')).toBeTruthy();
    expect(within(linked).getByText('the chapel window cracks when this reaches Dead')).toBeTruthy();
    expect(within(linked).getByText('Cara Voss')).toBeTruthy();
    expect(within(linked).getByText('Encounter')).toBeTruthy();
    expect(within(linked).getByText('Raid')).toBeTruthy();
    expect(within(linked).getByText('Route')).toBeTruthy();
  });
  it('changes the state, logs it with a time and undoes it', () => {
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByTestId('threads-panel')).getByRole('button', { name: /The lighthouse ember · Lit/ }));
    const detail = screen.getByTestId('thread-detail');
    expect(within(detail).getByRole('button', { name: 'Undo last change' })).toHaveProperty('disabled', true);
    fireEvent.click(within(detail).getByRole('button', { name: 'Failing' }));
    expect(within(detail).getByRole('button', { name: 'Failing' }).getAttribute('aria-pressed')).toBe('true');
    const history = within(detail).getByTestId('thread-history');
    expect(within(history).getAllByRole('listitem')).toHaveLength(1);
    expect(history.textContent).toContain('Lit to Failing');
    expect(stored().campaigns[0].ext?.threads?.[0].currentState).toBe('Failing');
    fireEvent.click(within(detail).getByRole('button', { name: 'Undo last change' }));
    expect(within(detail).getByRole('button', { name: 'Lit' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(detail).queryByTestId('thread-history')).toBeNull();
    expect(stored().campaigns[0].ext?.threads?.[0].currentState).toBe('Lit');
  });
  it('creates a thread with the default states and edits its name and states', () => {
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByTestId('threads-panel')).getByRole('button', { name: 'New thread' }));
    const detail = screen.getByTestId('thread-detail');
    expect(within(detail).getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(within(detail).getByRole('button', { name: 'Resolved' })).toBeTruthy();
    fireEvent.click(within(detail).getByRole('button', { name: 'Edit' }));
    fireEvent.change(within(detail).getByLabelText('Name'), { target: { value: 'The clock' } });
    fireEvent.change(within(detail).getByLabelText(/States in order/), { target: { value: 'One, Two, Three' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Save thread' }));
    expect(stored().campaigns[0].ext?.threads?.[1]).toMatchObject({ name: 'The clock', states: ['One', 'Two', 'Three'], currentState: 'One' });
  });
  it('links an entry with a note and an effect, and removes the link', () => {
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByTestId('threads-panel')).getByRole('button', { name: /The lighthouse ember · Lit/ }));
    const form = screen.getByRole('form', { name: 'Link an entry to this thread' });
    fireEvent.change(within(form).getByLabelText('Link an entry'), { target: { value: 'quest:quest' } });
    fireEvent.change(within(form).getByLabelText(/^Effect/), { target: { value: 'the quest ends' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Link entry' }));
    const quest = stored().campaigns[0].journal.find((n) => n.id === 'quest');
    expect(quest?.threadLinks).toEqual([{ threadId: 'ember', effect: 'the quest ends' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove the link from Find Tomas' }));
    expect(stored().campaigns[0].journal.find((n) => n.id === 'quest')?.threadLinks).toBeUndefined();
  });
  it('deletes a thread after a confirmation and removes the links to it', () => {
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByTestId('threads-panel')).getByRole('button', { name: /The lighthouse ember · Lit/ }));
    fireEvent.click(within(screen.getByTestId('thread-detail')).getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('alert').textContent).toContain('links are removed too');
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(stored().campaigns[0].ext?.threads).toHaveLength(1);
    fireEvent.click(within(screen.getByTestId('thread-detail')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(screen.queryByTestId('thread-detail')).toBeNull();
    expect(stored().campaigns[0].ext?.threads).toBeUndefined();
    expect(stored().campaigns[0].journal.find((n) => n.id === 'chapel')?.threadLinks).toBeUndefined();
  });
  it('filters the journal list by story thread', () => {
    render(<Routed initial="journal" />);
    fireEvent.change(screen.getByLabelText('Story thread'), { target: { value: 'ember' } });
    expect(list().getByRole('button', { name: /The Chapel/ })).toBeTruthy();
    expect(list().getByRole('button', { name: /Cara Voss/ })).toBeTruthy();
    expect(list().queryByRole('button', { name: /The lighthouse/ })).toBeNull();
  });
});

describe('entries show their threads, routes, presence, places and timing', () => {
  it('shows a place its linked threads with state and effect, its routes and the factions present', () => {
    render(<Routed initial="journal" />);
    open('The Chapel');
    const links = screen.getByTestId('thread-links');
    expect(within(links).getByText('The lighthouse ember')).toBeTruthy();
    expect(within(links).getByText('Lit')).toBeTruthy();
    expect(within(links).getByText('The window faces the lighthouse.')).toBeTruthy();
    expect(within(links).getByText('the chapel window cracks when this reaches Dead')).toBeTruthy();
    const routes = screen.getByTestId('place-routes');
    expect(within(routes).getByText('The Causeway')).toBeTruthy();
    expect(within(routes).getByRole('button', { name: 'Open The lighthouse' })).toBeTruthy();
    expect(within(routes).getByText('2 hours on foot')).toBeTruthy();
    const here = screen.getByTestId('factions-here');
    expect(within(here).getByRole('button', { name: 'Open Harbour Watch' })).toBeTruthy();
    expect(within(here).getByRole('button', { name: 'Open Cara Voss' })).toBeTruthy();
    expect(within(here).getByText('Mole')).toBeTruthy();
    expect(within(here).getByText('Listens to confessions.')).toBeTruthy();
  });
  it('shows the route on both places', () => {
    render(<Routed initial="journal" />);
    open('The lighthouse');
    const routes = screen.getByTestId('place-routes');
    expect(within(routes).getByRole('button', { name: 'Open The Chapel' })).toBeTruthy();
  });
  it('shows a faction its presence and an NPC its thread', () => {
    render(<Routed initial="journal" />);
    open('Harbour Watch');
    const presence = screen.getByTestId('faction-presence');
    expect(within(presence).getByRole('button', { name: 'Open The Chapel' })).toBeTruthy();
    expect(within(presence).getByRole('button', { name: 'Open Cara Voss' })).toBeTruthy();
    open('Cara Voss');
    expect(within(screen.getByTestId('thread-links')).getByText('The lighthouse ember')).toBeTruthy();
  });
  it('shows a quest its further places and its timing', () => {
    render(<Routed initial="journal" />);
    open('Find Tomas');
    const details = screen.getByTestId('note-details');
    const where = within(details).getByTestId('places-timing');
    expect(within(where).getByText('Also at')).toBeTruthy();
    expect(within(where).getByRole('button', { name: 'Open The Chapel' })).toBeTruthy();
    expect(within(where).getByTestId('timing').textContent).toBe('within nine days');
  });
  it('opens a thread from a link on an entry', () => {
    render(<Routed initial="journal" />);
    open('The Chapel');
    fireEvent.click(within(screen.getByTestId('thread-links')).getByRole('button', { name: 'Open thread The lighthouse ember' }));
    expect(screen.getByTestId('thread-detail')).toBeTruthy();
  });
  it('finds an entry by its timing text', () => {
    render(<Routed initial="journal" />);
    fireEvent.change(screen.getByLabelText('Search titles and text'), { target: { value: 'nine days' } });
    expect(list().getByRole('button', { name: /Find Tomas/ })).toBeTruthy();
    expect(list().queryByRole('button', { name: /The Chapel/ })).toBeNull();
  });
  it('shows the places, timing and threads of an encounter in the encounter list and when it is open', () => {
    render(<Routed initial="encounter" />);
    const where = screen.getByTestId('encounter-where');
    expect(where.textContent).toContain('at The lighthouse, The Chapel');
    expect(where.textContent).toContain('night 2');
    fireEvent.click(screen.getByRole('button', { name: 'Open encounter Raid' }));
    const ctx = screen.getByTestId('encounter-context');
    expect(within(ctx).getByTestId('timing').textContent).toBe('night 2');
    expect(within(ctx).getByText('Places')).toBeTruthy();
    expect(within(ctx).getByText('The lighthouse ember')).toBeTruthy();
    expect(within(ctx).getByText('Failing')).toBeTruthy();
  });
});
