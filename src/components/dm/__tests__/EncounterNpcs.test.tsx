import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { AddCombatantsDialog } from '../AddCombatantsDialog';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmNote } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { addCombatants, createEncounter, openEncounter, saveEncounter } from '../../../logic/dm-encounter';
import { combatantFromNpc, libraryMonsters } from '../../../logic/dm-library';
import { generateNpc, saveNpcToJournal } from '../../../logic/dm-generators';
import { createSeededRng } from '../../../logic/random';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

function seed(withNpcs: boolean) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  if (withNpcs) {
    const npc = generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human', role: 'ferryman' });
    d = saveNpcToJournal(d, 'c', npc, { npc: 'n1' }, 5, { name: 'Guard', source: 'Monster Manual 2024, p.250', key: 'npc:guard' }).data;
    d = saveNpcToJournal(d, 'c', generateNpc(createSeededRng(4), { name: 'Tomas Reed', species: 'dwarf' }), { npc: 'n2' }, 6).data;
  }
  const enc = createEncounter('e', 'Ambush', 1);
  d = openEncounter(saveEncounter(d, 'c', enc, 1), 'c', 'e');
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
  render(<Routed initial="encounter" />);
}

const openNpcTab = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add combatants' }));
  fireEvent.click(screen.getByRole('tab', { name: 'NPCs' }));
};

beforeEach(() => localStorage.clear());

describe('NPCs tab of the encounter builder', () => {
  it('explains where to get NPCs when the campaign has none', () => {
    seed(false);
    openNpcTab();
    expect(screen.getByText(/no saved NPCs/)).toBeInTheDocument();
  });

  it('searches the saved NPCs', () => {
    seed(true);
    openNpcTab();
    const list = screen.getByRole('list', { name: 'NPCs' });
    expect(within(list).getAllByRole('radio')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Search NPCs'), { target: { value: 'tomas' } });
    expect(within(list).getAllByRole('radio')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Search NPCs'), { target: { value: 'zzz' } });
    expect(screen.getByText('No NPC matches that search.')).toBeInTheDocument();
  });

  it('adds an NPC with the stat block saved with it, and opens its notes', () => {
    seed(true);
    openNpcTab();
    fireEvent.click(screen.getByRole('radio', { name: /Mira Vance/ }));
    expect((screen.getByLabelText('Stat block') as HTMLSelectElement).value).toBe('npc:guard');
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(screen.getByText('Mira Vance')).toBeInTheDocument();
    expect(screen.getByText(/Mira Vance \(Guard, /)).toBeInTheDocument();
    expect(screen.queryByText(/not counted/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Open NPC notes for Mira Vance' })).toBeInTheDocument();
  });

  it('asks for DM-entered stats without a stat block and flags the missing XP', () => {
    seed(true);
    openNpcTab();
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick an NPC from the list.');
    fireEvent.click(screen.getByRole('radio', { name: /Tomas Reed/ }));
    // Tomas has no saved block, so the suggestion is preselected; choose No stat block to enter stats by hand.
    fireEvent.change(screen.getByLabelText('Stat block'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Armor Class must be a whole number from 0 to 40.');
    fireEvent.change(screen.getByLabelText('Armor Class (DM-entered)'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Hit Points (DM-entered)'), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText('Initiative modifier (DM-entered)'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(screen.getByText('Tomas Reed (DM-entered stats)')).toBeInTheDocument();
    expect(screen.getByText(/No XP value for Tomas Reed/)).toBeInTheDocument();
  });
});

/** Seed an encounter that already holds Mira Vance (Guard stats), optionally with her journal note deleted afterwards. */
function seedWithAddedNpc(deleteNote: boolean) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  const npc = generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human', role: 'ferryman' });
  d = saveNpcToJournal(d, 'c', npc, { npc: 'n1' }, 5, { name: 'Guard', source: 'Monster Manual 2024, p.250', key: 'npc:guard' }).data;
  const note = d.campaigns[0].journal[0];
  const guard = libraryMonsters({ customMonsters: [] }).find((m) => m.key === 'npc:guard')!;
  const enc = addCombatants(createEncounter('e', 'Ambush', 1), [combatantFromNpc(note, guard, 'x1')!]);
  d = openEncounter(saveEncounter(d, 'c', enc, 1), 'c', 'e');
  if (deleteNote) d = { ...d, campaigns: d.campaigns.map((c) => ({ ...c, journal: c.journal.filter((n) => n.id !== 'n1') })) };
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
  render(<Routed initial="encounter" />);
}

describe('link from a combatant to its NPC note', () => {
  it('opens the journal on the NPC note', () => {
    seedWithAddedNpc(false);
    fireEvent.click(screen.getByRole('button', { name: 'Open NPC notes for Mira Vance' }));
    expect(screen.queryByRole('button', { name: 'Add combatants' })).toBeNull();
    expect(screen.getAllByText(/Mira Vance/).length).toBeGreaterThan(0);
  });
  it('keeps the combatant and hides the link when the NPC note was deleted', () => {
    seedWithAddedNpc(true);
    expect(screen.getByText('Mira Vance')).toBeInTheDocument();
    expect(screen.getByText(/Mira Vance \(Guard, /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open NPC notes/ })).toBeNull();
  });
});
describe('AddCombatantsDialog with an NPC saved before stat blocks', () => {
  it('preselects the block the role suggests and says it is not saved', () => {
    const onAdd = vi.fn();
    const npcs: DmNote[] = [
      { id: 'n1', kind: 'npc', title: 'Old Guard', body: 'Human, male, age 40. Guard.\nAlignment: Neutral.', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 },
    ];
    render(<AddCombatantsDialog party={[]} customMonsters={[]} presentMemberIds={[]} npcs={npcs} onAdd={onAdd} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'NPCs' }));
    fireEvent.click(screen.getByRole('radio', { name: /Old Guard/ }));
    expect((screen.getByLabelText('Stat block') as HTMLSelectElement).value).toBe('npc:guard');
    expect(screen.getByText(/suggested from the role, not saved on the note/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0][0][0]).toMatchObject({ name: 'Old Guard', npcNoteId: 'n1', xp: 25 });
  });
});
describe('AddCombatantsDialog NPC notice', () => {
  it('marks an NPC that is already in the encounter', () => {
    const npcs: DmNote[] = [
      { id: 'n1', kind: 'npc', title: 'Mira', body: 'Human ferryman', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 },
    ];
    render(<AddCombatantsDialog party={[]} customMonsters={[]} presentMemberIds={[]} npcs={npcs} presentNpcIds={['n1']} onAdd={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'NPCs' }));
    expect(screen.getByText('(already in this encounter)')).toBeInTheDocument();
  });
});