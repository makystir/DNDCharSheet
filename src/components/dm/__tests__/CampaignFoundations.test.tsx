import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import { DM_SNAPSHOTS_KEY } from '../../../storage/dm-snapshots';
import type { DmPage } from '../../../logic/dm-mode';
import { addManualMember, createCampaign, DEFAULT_MANUAL_STATS, emptyDmData } from '../../../logic/dm-campaign';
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

const note = (over: Partial<DmNote>): DmNote => ({
  id: 'n',
  kind: 'note',
  title: 'T',
  body: '',
  status: 'open',
  sessionNumber: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

function seed(build: (d: DmData) => DmData = (d) => d): void {
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(build(createCampaign(emptyDmData(), { id: 'c', name: 'Ember Throne', now: 1 }))));
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('dnd-collapse-dm-campaign-setup', 'true');
  vi.useRealTimers();
});

describe('optional rules panel', () => {
  it('lists every rule off, with its book section', () => {
    seed();
    render(<Routed initial="campaign" />);
    const panel = screen.getByRole('heading', { name: 'Optional rules' }).closest('section, div') as HTMLElement;
    expect(panel).toBeTruthy();
    for (const label of ['Loyalty', 'Renown', 'Bastions', 'Initiative scores', 'Mob attacks', 'Sidekicks', 'Group patrons', 'Session Zero extras']) {
      expect(screen.getByRole('checkbox', { name: `${label} (optional rule)` })).not.toBeChecked();
    }
    expect(screen.getByText(/DMG 2024, "Renown"/)).toBeInTheDocument();
    expect(screen.getByText(/Tasha's Cauldron of Everything, ch. 2 "Group Patrons"/)).toBeInTheDocument();
  });
  it('saves a toggle for this campaign and shows its tools only while on', () => {
    seed();
    render(<Routed initial="campaign" />);
    expect(screen.queryByText('No Bastion turn recorded yet.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bastions (optional rule)' }));
    expect(stored().campaigns[0].ext?.rules).toEqual({ bastions: true });
    expect(screen.getByText('No Bastion turn recorded yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bastions (optional rule)' }));
    expect(stored().campaigns[0].ext?.rules).toEqual({ bastions: false });
    expect(screen.queryByText('No Bastion turn recorded yet.')).not.toBeInTheDocument();
  });
});

describe('campaign clock', () => {
  it('starts at Day 1, 00:00 with a breakdown, and advances and undoes', () => {
    seed();
    render(<Routed initial="campaign" />);
    const clock = within(screen.getByTestId('campaign-clock'));
    expect(clock.getByText('Day 1')).toBeInTheDocument();
    expect(clock.getByText('00:00')).toBeInTheDocument();
    fireEvent.click(clock.getByRole('button', { name: '+8 hours' }));
    expect(clock.getByText('08:00')).toBeInTheDocument();
    fireEvent.click(clock.getByRole('button', { name: '+1 day' }));
    expect(clock.getByText('Day 2')).toBeInTheDocument();
    expect(stored().campaigns[0].ext?.clock).toMatchObject({ day: 1, minutes: 480 });
    fireEvent.click(clock.getByRole('button', { name: 'Undo last advance' }));
    expect(clock.getByText('Day 1')).toBeInTheDocument();
    expect(stored().campaigns[0].ext?.clock?.log).toHaveLength(1);
  });
  it('advances by a typed number of days', () => {
    seed();
    render(<Routed initial="campaign" />);
    const clock = within(screen.getByTestId('campaign-clock'));
    expect(clock.getByRole('button', { name: 'Advance days' })).toBeDisabled();
    fireEvent.change(clock.getByLabelText('Custom number of days'), { target: { value: '3' } });
    fireEvent.click(clock.getByRole('button', { name: 'Advance days' }));
    expect(clock.getByText('Day 4')).toBeInTheDocument();
  });
});

describe('prep dashboard and recap', () => {
  const withSession = (d: DmData) =>
    saveNote(
      d,
      'c',
      note({ id: 's1', kind: 'session', title: 'Session 1', sessionNumber: 1, body: 'Recap:\nThey fled the keep.\n\nLoose ends:\nThe letter.\n\nNext time:\nGo back.\n' }),
      1,
    );
  it('shows the latest session sections, open quests and backup state', () => {
    seed((d) => saveNote(withSession(d), 'c', note({ id: 'q', kind: 'quest', title: 'Find Mira' }), 1));
    render(<Routed initial="campaign" />);
    const dash = within(screen.getByTestId('prep-dashboard'));
    expect(dash.getByText('They fled the keep.')).toBeInTheDocument();
    expect(dash.getByText('The letter.')).toBeInTheDocument();
    expect(dash.getByText('Go back.')).toBeInTheDocument();
    expect(dash.getByText('Find Mira')).toBeInTheDocument();
    expect(dash.getByText('Never exported')).toBeInTheDocument();
  });
  it('says there is nothing yet for a new campaign', () => {
    seed();
    render(<Routed initial="campaign" />);
    expect(screen.getByText(/No session notes yet/)).toBeInTheDocument();
  });
  it('copies the Previously on text', async () => {
    seed(withSession);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Routed initial="campaign" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy recap/ }));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String(writeText.mock.calls[0][0])).toContain('Previously on Ember Throne');
    expect(String(writeText.mock.calls[0][0])).toContain('They fled the keep.');
  });
});

describe('campaign copy, import and undo', () => {
  it('duplicates a campaign and opens the copy', () => {
    seed();
    render(<Routed initial="campaign" />);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate campaign Ember Throne' }));
    const data = stored();
    expect(data.campaigns.map((c) => c.name)).toEqual(['Ember Throne', 'Ember Throne (copy)']);
    expect(data.activeCampaignId).toBe(data.campaigns[1].id);
    expect(data.campaigns[0].id).not.toBe(data.campaigns[1].id);
  });
  it('imports a campaign file as a new campaign without replacing anything', async () => {
    seed();
    render(<Routed initial="campaign" />);
    const file = new File([JSON.stringify({ v: 1, campaigns: [{ id: 'x', name: 'Imported', notes: '', party: [], encounters: [], journal: [], createdAt: 1, updatedAt: 1 }], customMonsters: [] })], 'c.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Campaign file to import'), { target: { files: [file] } });
    });
    await waitFor(() => expect(stored().campaigns).toHaveLength(2));
    expect(stored().campaigns.map((c) => c.name)).toEqual(['Ember Throne', 'Imported']);
    expect(stored().campaigns[1].id).not.toBe('x');
  });
  it('rejects a file that is not DM data', async () => {
    seed();
    render(<Routed initial="campaign" />);
    const file = new File(['{"nope":true}'], 'bad.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Campaign file to import'), { target: { files: [file] } });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not look like/);
    expect(stored().campaigns).toHaveLength(1);
  });
  it('deletes a campaign with an Undo that brings it back', async () => {
    seed();
    render(<Routed initial="campaign" />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete campaign Ember Throne' }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    });
    await waitFor(() => expect(stored().campaigns).toHaveLength(0));
    // A snapshot was kept first.
    await waitFor(() => expect(JSON.parse(localStorage.getItem(DM_SNAPSHOTS_KEY) ?? '[]')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(stored().campaigns.map((c) => c.name)).toEqual(['Ember Throne']);
  });
  it('removes a party member with an Undo that puts them back', async () => {
    seed((d) => addManualMember(d, 'c', { id: 'm1', name: 'Ann', stats: DEFAULT_MANUAL_STATS, now: 1 }));
    render(<Routed initial="party" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ann from the party' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(stored().campaigns[0].party).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(stored().campaigns[0].party.map((m) => m.name)).toEqual(['Ann']);
  });
});

describe('journal checklists and templates', () => {
  it('ticks a checklist line from the entry view and saves it', () => {
    seed((d) => saveNote(d, 'c', note({ id: 'q', kind: 'quest', title: 'Find Mira', body: 'Goal\n- [ ] Find the key\n- [x] Meet her\n' }), 1));
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Journal entries' })).getByText('Find Mira'));
    const box = screen.getByRole('checkbox', { name: 'Find the key' });
    expect(box).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Meet her' })).toBeChecked();
    fireEvent.click(box);
    const body = stored().campaigns[0].journal[0].body;
    expect(body).toBe('Goal\n- [x] Find the key\n- [x] Meet her\n');
    expect(screen.getByTestId('open-threads')).toHaveTextContent('Open threads: 1 (1 open quest, 0 unchecked items)'.replace('1 (1', '1 (1'));
  });
  it('starts a new NPC entry from the NPC outline', () => {
    seed();
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByRole('group', { name: 'New entry' })).getByRole('button', { name: /New npc/i }));
    const body = stored().campaigns[0].journal[0].body;
    expect(body).toContain('Secret:');
    expect(body).toContain('Wants:');
  });
});

describe('storage meter and snapshots', () => {
  it('shows the meter with a breakdown and keeps a manual snapshot', async () => {
    seed();
    render(<Routed initial="settings" />);
    const meter = within(screen.getByTestId('storage-meter'));
    expect(meter.getByRole('meter', { name: 'Storage used' })).toBeInTheDocument();
    expect(screen.getByText('No snapshots yet.')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Take snapshot now' }));
    });
    await waitFor(() => expect(localStorage.getItem(DM_SNAPSHOTS_KEY)).not.toBeNull(), { timeout: 5000 });
    expect(await screen.findByRole('button', { name: 'Restore snapshot Manual snapshot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download snapshot Manual snapshot' })).toBeInTheDocument();
  });
  it('restores a snapshot after confirming', async () => {
    seed();
    render(<Routed initial="settings" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Take snapshot now' }));
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Restore snapshot Manual snapshot' }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Restore' }));
    });
    await waitFor(() => expect(screen.getByText('Snapshot restored.')).toBeInTheDocument());
    expect(stored().campaigns.map((c) => c.name)).toEqual(['Ember Throne']);
  });
});
