import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmData, DmNote } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { createEncounter, openEncounter, saveEncounter } from '../../../logic/dm-encounter';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY)!) as DmData;
const journal = () => stored().campaigns[0].journal as DmNote[];

function seed(notes: DmNote[] = []) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = { ...d, campaigns: d.campaigns.map((c) => ({ ...c, journal: notes })) };
  d = openEncounter(saveEncounter(d, 'c', createEncounter('e', 'Ambush', 1), 1), 'c', 'e');
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}

const generate = (role: string) => {
  fireEvent.change(screen.getByLabelText('Role, in your words (optional)'), { target: { value: role } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
  return screen.getByRole('region', { name: 'Stat block' });
};

beforeEach(() => localStorage.clear());

describe('stat block on a generated NPC', () => {
  it('shows the suggested Monster Manual block with its printed numbers', () => {
    seed();
    render(<Routed initial="generators" />);
    const row = generate('Town guard');
    expect(row).toHaveTextContent('Guard');
    expect(row).toHaveTextContent('Monster Manual 2024, p.');
    expect(row).toHaveTextContent('CR 1/8');
    expect(row).toHaveTextContent('AC 16');
    expect(row).toHaveTextContent('Suggested from the role (matched "guard")');
    expect((within(row).getByLabelText('Use as a stat block') as HTMLSelectElement).value).toBe('guard');
    fireEvent.click(within(row).getByRole('button', { name: 'Full stat block' }));
    expect(within(row).getByRole('article', { name: 'Guard stat block' })).toBeInTheDocument();
  });

  it('opens the Library on the suggested block from the NPC card', () => {
    seed();
    render(<Routed initial="generators" />);
    const row = generate('Town guard');
    fireEvent.click(within(row).getByRole('button', { name: 'Open in Library' }));
    expect(screen.getByRole('heading', { name: 'Creature library' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Guard stat block' })).toBeInTheDocument();
  });
  it('flags the Commoner default when nothing fits', () => {
    seed();
    render(<Routed initial="generators" />);
    const row = generate('');
    expect(row).toHaveTextContent('Commoner');
    expect(row).toHaveTextContent('No stat block fits this role, so Commoner is suggested.');
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(journal()[0].statBlockKey).toBe('npc:commoner');
    expect(journal()[0].body).toContain('Default pick: no stat block fits this role.');
  });

  it('saves the DM override, keeps it when one part is rolled again, and clears it on a new NPC', () => {
    seed();
    render(<Routed initial="generators" />);
    const row = generate('guard');
    fireEvent.change(within(row).getByLabelText('Use as a stat block'), { target: { value: 'knight' } });
    expect(screen.getByRole('region', { name: 'Stat block' })).toHaveTextContent('Picked by you instead of the suggestion.');
    fireEvent.click(screen.getByRole('button', { name: 'Roll the flaw again' }));
    expect((screen.getByLabelText('Use as a stat block') as HTMLSelectElement).value).toBe('knight');
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(journal()[0].statBlockKey).toBe('npc:knight');
    expect(journal()[0].body).toContain('Stat block: Knight (Monster Manual 2024, p.');
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    expect((screen.getByLabelText('Use as a stat block') as HTMLSelectElement).value).toBe('guard');
  });

  it('saves no stat block when the DM picks No stat block', () => {
    seed();
    render(<Routed initial="generators" />);
    const row = generate('guard');
    fireEvent.change(within(row).getByLabelText('Use as a stat block'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(journal()[0].statBlockKey).toBeUndefined();
    expect(journal()[0].body).not.toContain('Stat block:');
  });

  it('gives a shop owner a stat block and saves it on the owner entry', () => {
    seed();
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shop' }));
    fireEvent.change(screen.getByLabelText('Kind of shop'), { target: { value: 'temple' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate shop' }));
    const row = screen.getByRole('region', { name: 'Stat block' });
    expect(row).toHaveTextContent('Priest Acolyte');
    expect(row).toHaveTextContent('Suggested from the trade');
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    const owner = journal().find((n) => n.kind === 'npc')!;
    expect(owner.statBlockKey).toBe('npc:priest-acolyte');
  });

  it('gives a tavern owner (innkeeper) a Commoner stat block on the saved owner entry', () => {
    seed();
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tavern' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate tavern' }));
    expect(screen.getByRole('region', { name: 'Stat block' })).toHaveTextContent('Commoner');
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(journal().find((n) => n.kind === 'npc')!.statBlockKey).toBe('npc:commoner');
  });
  it('gives a DMG Random Shops owner a stat block on the saved owner entry', () => {
    seed();
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shop' }));
    fireEvent.change(screen.getByLabelText('Name source'), { target: { value: 'dmg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate shop' }));
    expect(screen.getByRole('region', { name: 'Stat block' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(journal().find((n) => n.kind === 'npc')!.statBlockKey).toMatch(/^npc:/);
  });
  it('carries the generated stat block into an encounter, counting its XP', () => {
    seed();
    render(<Routed initial="generators" />);
    fireEvent.change(screen.getByLabelText('Role, in your words (optional)'), { target: { value: 'guard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    const name = journal()[0].title;
    cleanup();
    render(<Routed initial="encounter" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add combatants' }));
    fireEvent.click(screen.getByRole('tab', { name: 'NPCs' }));
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(name) }));
    expect((screen.getByLabelText('Stat block') as HTMLSelectElement).value).toBe('npc:guard');
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    const enc = stored().campaigns[0].encounters.find((e) => e.id === 'e')!;
    expect(enc.combatants[0]).toMatchObject({ name, cr: '1/8', xp: 25, npcNoteId: journal()[0].id });
    expect(screen.queryByText(/not counted/)).toBeNull();
  });
});

describe('old saved NPC entries in the journal', () => {
  const old: DmNote = {
    id: 'o1',
    kind: 'npc',
    title: 'Old Brann',
    body: 'Dwarf (Hill), male, age 140. Pirate.\nAlignment: Neutral.',
    status: 'open',
    sessionNumber: null,
    createdAt: 1,
    updatedAt: 1,
  };

  it('loads unchanged, shows the suggestion, and Attach stores only the key', () => {
    seed([old]);
    render(<Routed initial="journal" />);
    fireEvent.click(screen.getByRole('button', { name: /Old Brann/ }));
    expect(screen.getByText('No stat block yet.')).toBeInTheDocument();
    const row = screen.getByRole('region', { name: 'Stat block' });
    expect(row).toHaveTextContent('Pirate');
    expect(journal()[0]).toEqual(old);
    fireEvent.click(screen.getByRole('button', { name: 'Attach stat block' }));
    expect(journal()[0].statBlockKey).toBe('npc:pirate');
    expect(journal()[0].body).toBe(old.body);
    expect(screen.queryByText('No stat block yet.')).toBeNull();
    expect((screen.getByLabelText('Change stat block') as HTMLSelectElement).value).toBe('pirate');
    fireEvent.change(screen.getByLabelText('Change stat block'), { target: { value: '' } });
    expect(journal()[0].statBlockKey).toBeUndefined();
  });

  it('drops the stale generated Stat block line when the DM changes the block', () => {
    seed([{ ...old, body: 'Dwarf (Hill), male, age 140. Guard.\nStat block: Guard (Monster Manual 2024, p.1), in the Library.\nAlignment: Neutral.', statBlockKey: 'npc:guard' }]);
    render(<Routed initial="journal" />);
    fireEvent.click(screen.getByRole('button', { name: /Old Brann/ }));
    fireEvent.change(screen.getByLabelText('Change stat block'), { target: { value: 'knight' } });
    expect(journal()[0].statBlockKey).toBe('npc:knight');
    expect(journal()[0].body).not.toContain('Stat block:');
    expect(journal()[0].body).toContain('Alignment: Neutral.');
  });
  it('treats a key the Library does not have as no stat block', () => {
    seed([{ ...old, statBlockKey: 'npc:no-such-block' }]);
    render(<Routed initial="journal" />);
    fireEvent.click(screen.getByRole('button', { name: /Old Brann/ }));
    expect(screen.getByText('No stat block yet.')).toBeInTheDocument();
  });
});
