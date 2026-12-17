import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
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
const SECRET = 'The cook poisons the stew.';
function seed(notes: DmNote[]) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  for (const n of notes) d = saveNote(d, 'c', n, 1);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}
const list = () => within(screen.getByRole('list', { name: 'Journal entries' }));
const open = (title: string) => fireEvent.click(list().getByRole('button', { name: new RegExp(title) }));
beforeEach(() => localStorage.clear());

describe('Journal: visibility and the player version', () => {
  it('marks DM-only and player entries in the list, but not sessions', () => {
    seed([
      mk('a', 'npc', 'Alpha'),
      mk('b', 'npc', 'Beta', { visibility: 'players' }),
      mk('s', 'session', 'Session 1', { sessionNumber: 1 }),
    ]);
    render(<Routed initial="journal" />);
    const alpha = list().getByRole('button', { name: /Alpha/ });
    const beta = list().getByRole('button', { name: /Beta/ });
    const session = list().getByRole('button', { name: /Session 1/ });
    expect(within(alpha).getByText('DM only')).toBeTruthy();
    expect(within(beta).getByText('Players')).toBeTruthy();
    expect(within(session).queryByText('DM only')).toBeNull();
    expect(within(session).queryByText('Players')).toBeNull();
  });

  it('filters the list by who can see it', () => {
    seed([mk('a', 'npc', 'Alpha'), mk('b', 'npc', 'Beta', { visibility: 'players' })]);
    render(<Routed initial="journal" />);
    fireEvent.change(screen.getByLabelText('Who can see it'), { target: { value: 'players' } });
    expect(list().queryByRole('button', { name: /Alpha/ })).toBeNull();
    expect(list().getByRole('button', { name: /Beta/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Who can see it'), { target: { value: 'dm' } });
    expect(list().getByRole('button', { name: /Alpha/ })).toBeTruthy();
    expect(list().queryByRole('button', { name: /Beta/ })).toBeNull();
  });

  it('shows the DM text and a Player version section with a Copy player version button that copies no DM text', async () => {
    seed([mk('inn', 'location', 'The Rusty Anchor', { placeKind: 'inn', body: SECRET, playerText: 'A warm inn by the quay.', visibility: 'players', roomTemplate: { dmReality: 'Hidden cellar' } })]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    expect(screen.getByTestId('note-body').textContent).toContain(SECRET);
    const section = screen.getByTestId('player-version');
    expect(within(section).getByTestId('player-text').textContent).toBe('A warm inn by the quay.');
    expect(section.textContent).not.toContain(SECRET);
    const copy = within(section).getByRole('button', { name: /Copy the player version of The Rusty Anchor/ });
    expect(copy.textContent).toContain('Copy player version');
    fireEvent.click(copy);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).toBe('The Rusty Anchor (Inn)\n\nA warm inn by the quay.');
    expect(copied).not.toContain(SECRET);
    expect(copied).not.toContain('Hidden cellar');
    await waitFor(() => expect(within(section).getByRole('status').textContent).toBe('Copied.'));
  });

  it('shows no Player version section for a DM-only entry without player text', () => {
    seed([mk('a', 'npc', 'Alpha', { body: SECRET })]);
    render(<Routed initial="journal" />);
    open('Alpha');
    expect(screen.queryByTestId('player-version')).toBeNull();
  });

  it('explains the badge in a tooltip button with a 44px touch target class', () => {
    seed([mk('a', 'npc', 'Alpha')]);
    render(<Routed initial="journal" />);
    open('Alpha');
    const badge = screen.getByRole('button', { name: 'About visibility: DM only' });
    expect(badge.className).toMatch(/factTrigger/);
    fireEvent.focus(badge);
    expect(screen.getAllByText(/Only you see this/).length).toBeGreaterThan(0);
  });

  it('edits visibility and player text, saved as you type', () => {
    seed([mk('a', 'npc', 'Alpha', { body: SECRET })]);
    render(<Routed initial="journal" />);
    open('Alpha');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const group = screen.getByRole('group', { name: /Editing Alpha/ });
    fireEvent.change(within(group).getByLabelText('Who can see it'), { target: { value: 'players' } });
    fireEvent.change(within(group).getByLabelText(/Player text/), { target: { value: 'A tall stranger.' } });
    const stored = JSON.parse(localStorage.getItem(DM_DATA_KEY) as string) as { campaigns: { journal: DmNote[] }[] };
    const note = stored.campaigns[0]?.journal.find((n) => n.id === 'a');
    expect(note).toMatchObject({ visibility: 'players', playerText: 'A tall stranger.', body: SECRET });
  });

  it('offers no player text field on a session or a plain note', () => {
    seed([mk('s', 'session', 'Session 1', { sessionNumber: 1 }), mk('n', 'note', 'A note')]);
    render(<Routed initial="journal" />);
    open('Session 1');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const group = screen.getByRole('group', { name: /Editing Session 1/ });
    expect(within(group).queryByLabelText('Who can see it')).toBeNull();
    expect(within(group).queryByLabelText(/Player text/)).toBeNull();
  });
});
