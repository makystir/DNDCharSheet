import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { DEFAULT_MANUAL_STATS, addManualMember, createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { createEncounter, openEncounter, saveEncounter } from '../../../logic/dm-encounter';
import { newNote, saveNote } from '../../../logic/dm-journal';
import { saveTable } from '../../../logic/dm-tables';
import { DM_OPEN_EVENT, getDmSearchSource } from '../../../logic/dm-search-source';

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
  d = addManualMember(d, 'c', { id: 'm1', name: 'Ann', stats: { ...DEFAULT_MANUAL_STATS, level: 1 }, now: 1 });
  d = saveEncounter(d, 'c', createEncounter('e1', 'Ambush', 1), 1);
  d = openEncounter(d, 'c', 'e1');
  d = saveNote(d, 'c', { ...newNote([], { id: 'npc1', kind: 'npc', now: 1 }), title: 'Old Brenna', body: 'Keeps the inn.', statBlockKey: 'npc:guard' }, 2);
  d = saveTable(d, 'c', { id: 't1', name: 'Road events', mode: 'list', rows: [{ text: 'Rain' }, { text: 'Bandits' }] }, 3);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}

// Counting with getAllByRole('button') walks the accessibility tree of hundreds of rows and times out under load.
const creatureCount = () => screen.getByRole('list', { name: 'Creatures' }).querySelectorAll('button').length;
beforeEach(() => localStorage.clear());

describe('Library: habitat and budget filters', () => {
  it('narrows the list with a habitat toggle and clears it again', () => {
    seed();
    render(<Routed initial="library" />);
    const before = creatureCount();
    const group = screen.getByRole('group', { name: 'Habitat' });
    expect(within(group).getByRole('button', { name: 'Planar' })).toBeInTheDocument();
    expect(within(group).queryByRole('button', { name: /Plannar|Feywild/ })).toBeNull();
    const arctic = within(group).getByRole('button', { name: 'Arctic' });
    fireEvent.click(arctic);
    expect(arctic).toHaveAttribute('aria-pressed', 'true');
    const after = creatureCount();
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
    fireEvent.click(arctic);
    expect(creatureCount()).toBe(before);
  });

  it('keeps only creatures that fit the XP left in the open encounter, with a tooltip breakdown', () => {
    seed();
    render(<Routed initial="library" />);
    const before = creatureCount();
    fireEvent.change(screen.getByLabelText('Fits remaining budget'), { target: { value: 'low' } });
    const line = screen.getByTestId('library-remaining-budget');
    expect(line).toHaveTextContent('Ambush');
    expect(line).toHaveTextContent('XP left');
    const after = creatureCount();
    expect(after).toBeLessThan(before);
    expect(within(line).getByRole('button', { name: /Low budget/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Fits remaining budget'), { target: { value: '' } });
    expect(creatureCount()).toBe(before);
  });

  it('disables the budget filter and says why when there is no open encounter', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 })));
    render(<Routed initial="library" />);
    expect(screen.getByLabelText('Fits remaining budget')).toBeDisabled();
    expect(screen.getByText(/Open an encounter to filter creatures/)).toBeInTheDocument();
  });
});

describe('Library: saved NPCs', () => {
  it('lists the campaign NPCs and shows their stat block', () => {
    seed();
    render(<Routed initial="library" />);
    const list = within(screen.getByRole('list', { name: 'Saved NPCs' }));
    expect(list.getByText('Old Brenna')).toBeInTheDocument();
    expect(list.getByText(/Stat block: Guard/)).toBeInTheDocument();
    fireEvent.click(list.getByRole('button', { name: 'View stat block' }));
    expect(screen.getByRole('article', { name: /Guard stat block/ })).toBeInTheDocument();
  });

  // jsdom has no layout, so this guards the structure and classes that stopped rows overlapping:
  // buttons live inside their own row, and rows carry no fixed height or absolute positioning.
  it('renders each saved NPC as a self-contained row that owns its buttons', () => {
    seed();
    let d = JSON.parse(localStorage.getItem(DM_DATA_KEY)!);
    for (const [id, title, key] of [['npc2', 'Jory Talbot', ''], ['npc3', 'Narie Reed', 'npc:guard'], ['npc4', 'Odle Fenn', '']] as const) {
      d = saveNote(d, 'c', { ...newNote([], { id, kind: 'npc', now: 1 }), title, body: '', statBlockKey: key || undefined }, 3);
    }
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
    render(<Routed initial="library" />);
    const list = screen.getByRole('list', { name: 'Saved NPCs' });
    const rows = within(list).getAllByTestId('saved-npc-row');
    expect(rows).toHaveLength(4);
    const buttons = Array.from(list.querySelectorAll('button'));
    for (const b of buttons) expect(b.closest('[data-testid="saved-npc-row"]')).not.toBeNull();
    expect(rows.reduce((n, r) => n + r.querySelectorAll('button').length, 0)).toBe(buttons.length);
    for (const row of rows) {
      expect(row.parentElement).toBe(list);
      expect(row.getAttribute('style')).toBeNull();
      expect(row.className).not.toMatch(/absolute|fixed|height/i);
      const hasBlock = /Stat block:/.test(row.textContent ?? '');
      expect(within(row).queryAllByRole('button', { name: 'View stat block' })).toHaveLength(hasBlock ? 1 : 0);
      expect(within(row).getAllByRole('button', { name: 'Open journal' })).toHaveLength(1);
      expect(row.textContent).toMatch(hasBlock ? /Stat block: / : /No stat block attached/);
    }
  });

  it('opens the journal note from a saved NPC', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Saved NPCs' })).getByRole('button', { name: 'Open journal' }));
    expect(screen.getByRole('heading', { name: 'Journal' })).toBeInTheDocument();
  });

  it('shows only saved NPCs when that source is chosen, and filters them by the search box', () => {
    seed();
    render(<Routed initial="library" />);
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'npc-note' } });
    expect(within(screen.getByRole('list', { name: 'Creatures' })).queryAllByRole('button')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Search by name'), { target: { value: 'zzz' } });
    expect(screen.queryByRole('list', { name: 'Saved NPCs' })).toBeNull();
  });
});

describe('Global DM search wiring', () => {
  it('publishes the DM data for the palette and opens a journal result', () => {
    seed();
    render(<Routed initial="campaign" />);
    expect(getDmSearchSource()?.campaigns[0].journal.some((n) => n.id === 'npc1')).toBe(true);
    act(() => {
      window.dispatchEvent(new CustomEvent(DM_OPEN_EVENT, { detail: { kind: 'journal', id: 'npc1' } }));
    });
    expect(screen.getByRole('heading', { name: 'Journal' })).toBeInTheDocument();
  });

  it('opens a creature result in the Library and a table result in My tables', () => {
    seed();
    render(<Routed initial="campaign" />);
    act(() => {
      window.dispatchEvent(new CustomEvent(DM_OPEN_EVENT, { detail: { kind: 'creature', id: 'npc:guard' } }));
    });
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: /Guard stat block/ })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new CustomEvent(DM_OPEN_EVENT, { detail: { kind: 'table', id: 't1' } }));
    });
    expect(screen.getByRole('heading', { name: 'Generators' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Road events')).toBeInTheDocument();
  });

  it('stops publishing when the DM workspace closes', () => {
    seed();
    const { unmount } = render(<Routed initial="campaign" />);
    unmount();
    expect(getDmSearchSource()).toBeNull();
  });
});

describe('Generators: My tables', () => {
  const saved = () => JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].ext?.tables;

  it('creates a die table, flags bad ranges, rolls once valid and adds the result to the session note', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 })));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'New die table' }));
    const editor = screen.getByTestId('custom-table-editor');
    expect(within(editor).getByRole('button', { name: 'Roll' })).toBeDisabled();
    expect(within(editor).getByRole('list', { name: 'Problems with this table' })).toBeInTheDocument();
    fireEvent.change(within(editor).getByLabelText('Row 1'), { target: { value: 'Wolves' } });
    fireEvent.change(within(editor).getByLabelText('Row 2'), { target: { value: 'Rain' } });
    fireEvent.click(within(editor).getByRole('button', { name: /Number rows/ }));
    expect(within(editor).queryByRole('list', { name: 'Problems with this table' })).toBeNull();
    expect(saved()[0].sides).toBe(2);
    fireEvent.click(within(editor).getByRole('button', { name: 'Roll' }));
    const result = screen.getByTestId('custom-table-result');
    expect(result).toHaveTextContent(/New table: (Wolves|Rain)/);
    fireEvent.click(within(result).getByRole('button', { name: 'Add to session note' }));
    const journal = JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].journal;
    expect(journal.some((n: { body: string }) => /New table \(d2 roll \d\): (Wolves|Rain)/.test(n.body))).toBe(true);
  });

  it('edits a list table, shows the weight total tooltip, and deletes with undo', () => {
    seed();
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Road events' }));
    const editor = screen.getByTestId('custom-table-editor');
    fireEvent.change(within(editor).getAllByLabelText('Weight')[1], { target: { value: '3' } });
    expect(saved()[0].rows[1].weight).toBe(3);
    expect(within(editor).getByRole('button', { name: /Total weight/ })).toBeInTheDocument();
    fireEvent.click(within(editor).getByRole('button', { name: 'Delete table' }));
    expect(saved()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(saved()[0].name).toBe('Road events');
  });
});