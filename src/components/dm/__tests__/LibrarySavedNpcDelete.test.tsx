import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmData } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { addCombatants, createEncounter, openEncounter, saveEncounter } from '../../../logic/dm-encounter';
import { combatantFromNpc, libraryMonsters } from '../../../logic/dm-library';
import { generateNpc, saveNpcToJournal } from '../../../logic/dm-generators';
import { newNote, saveNote } from '../../../logic/dm-journal';
import { getDmSearchSource } from '../../../logic/dm-search-source';
import { createSeededRng } from '../../../logic/random';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

function seed() {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNpcToJournal(d, 'c', generateNpc(createSeededRng(3), { name: 'Mira Vance', species: 'human' }), { npc: 'n1' }, 5, {
    name: 'Guard',
    source: 'Monster Manual 2024, p.250',
    key: 'npc:guard',
  }).data;
  d = saveNpcToJournal(d, 'c', generateNpc(createSeededRng(4), { name: 'Tomas Reed', species: 'dwarf' }), { npc: 'n2' }, 6).data;
  d = saveNote(d, 'c', { ...newNote([], { id: 'q1', kind: 'quest', now: 7 }), title: 'Find Mira', body: 'Ask [[Mira Vance]] about the ferry.' }, 7);
  const guard = libraryMonsters(d).find((m) => m.key === 'npc:guard')!;
  const enc = addCombatants(createEncounter('e', 'Ambush', 1), [combatantFromNpc({ id: 'n1', title: 'Mira Vance' }, guard, 'x1')!]);
  d = openEncounter(saveEncounter(d, 'c', enc, 1), 'c', 'e');
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}
const saved = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY)!);
const rows = () => screen.queryAllByTestId('saved-npc-row');
const confirm = () => {
  const dialog = screen.getByRole('dialog', { name: 'Delete saved NPC' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
};
beforeEach(() => localStorage.clear());

describe('Library: deleting a saved NPC', () => {
  it('gives each row a Delete button named for the NPC, after the other buttons', () => {
    seed();
    render(<Routed initial="library" />);
    expect(rows()).toHaveLength(2);
    const first = rows()[0];
    const buttons = within(first).getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName(/^Delete /);
    for (const row of rows()) {
      const title = row.querySelector('span span')!.textContent!;
      expect(within(row).getByRole('button', { name: `Delete ${title}` })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Delete Mira Vance' })).toHaveAttribute('type', 'button');
  });

  it('asks first, naming the NPC, its links and what happens to encounters; Cancel keeps it', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete saved NPC' });
    expect(dialog).toHaveTextContent('Delete "Mira Vance"?');
    expect(dialog).toHaveTextContent('1 other entry links to it; those links will show as missing.');
    expect(dialog).toHaveTextContent('removed from the journal');
    expect(dialog).toHaveTextContent('keep their name and stat block but lose the link');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()).toHaveLength(2);
    expect(saved().campaigns[0].journal.some((n) => n.id === 'n1')).toBe(true);
  });

  it('Escape cancels the confirmation', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Delete saved NPC' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it('deletes on confirm, updates the count, keeps the encounter combatant, moves focus, and offers Undo', () => {
    seed();
    render(<Routed initial="library" />);
    expect(screen.getByRole('heading', { name: 'Saved NPCs (2)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    confirm();
    expect(screen.getByRole('heading', { name: 'Saved NPCs (1)' })).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('"Mira Vance" deleted')).toBeInTheDocument();
    const data = saved();
    expect(data.campaigns[0].journal.some((n) => n.id === 'n1')).toBe(false);
    expect(data.campaigns[0].journal.find((n) => n.id === 'q1')?.body).toContain('[[Mira Vance]]');
    expect(data.campaigns[0].encounters[0].combatants[0]).toMatchObject({ name: 'Mira Vance', npcNoteId: 'n1' });
    expect(getDmSearchSource()?.campaigns[0].journal.some((n) => n.id === 'n1')).toBe(false);
    expect(screen.getByRole('button', { name: 'Delete Tomas Reed' })).toHaveFocus();
  });

  it('Undo restores the NPC exactly, in the list and in storage', () => {
    seed();
    const original = saved().campaigns[0].journal;
    render(<Routed initial="library" />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    confirm();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(rows()).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Saved NPCs (2)' })).toBeInTheDocument();
    expect(saved().campaigns[0].journal.map((n) => n.id)).toEqual(original.map((n) => n.id));
    expect(saved().campaigns[0].journal.find((n) => n.id === 'n1')).toEqual(original.find((n) => n.id === 'n1'));
  });

  it('removes the card after the last NPC and shows the empty state when Saved NPCs is the chosen source', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'npc-note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    confirm();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Tomas Reed' }));
    confirm();
    expect(rows()).toHaveLength(0);
    expect(screen.queryByRole('list', { name: 'Saved NPCs' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Saved NPCs (0)' })).toBeInTheDocument();
    expect(screen.getByText(/No saved NPCs match/)).toBeInTheDocument();
    expect(screen.getByText(/No saved NPCs match/).parentElement).toHaveFocus();
  });

  it('with the All source, focus falls back to the Source filter after the last NPC goes', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Tomas Reed' }));
    confirm();
    expect(screen.getByRole('button', { name: 'Delete Mira Vance' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Mira Vance' }));
    confirm();
    expect(screen.queryByRole('list', { name: 'Saved NPCs' })).toBeNull();
    expect(screen.getByLabelText('Source')).toHaveFocus();
  });
});
