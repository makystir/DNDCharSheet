import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import App from '../../../App';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_MODE_KEY } from '../../../logic/dm-mode';
import type { DmPage } from '../../../logic/dm-mode';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { addCombatants, createEncounter, customCombatant, openEncounter, saveEncounter, startEncounter } from '../../../logic/dm-encounter';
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

const base = () => createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
const store = (d: DmData) => localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY)!) as DmData;
const journal = () => stored().campaigns[0].journal;
const encounters = () => stored().campaigns[0].encounters;

/** A campaign with one encounter holding two combatants that is running (set up when `running` is false). */
function withEncounter(running: boolean): DmData {
  let enc = createEncounter('e', 'Ambush', 1);
  const a = { ...customCombatant('a', { name: 'Alpha', ac: 12, hpMax: 10, initiativeMod: 0 }), initiative: 15 };
  const b = { ...customCombatant('b', { name: 'Bravo', ac: 12, hpMax: 10, initiativeMod: 0 }), initiative: 10 };
  enc = addCombatants(enc, [a, b]);
  if (running) {
    const r = startEncounter(enc);
    if (!r.ok) throw new Error(r.error);
    enc = r.encounter;
  }
  return openEncounter(saveEncounter(base(), 'c', enc, 1), 'c', 'e');
}

const pressKey = (key: string, target: Element | Document = document) => fireEvent.keyDown(target, { key });

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('per-page keys (S1)', () => {
  it('N moves to the next turn on a running encounter', () => {
    store(withEncounter(true));
    render(<Routed initial="encounter" />);
    expect(screen.getByTestId('active-turn')).toHaveTextContent('Turn: Alpha');
    pressKey('n');
    expect(screen.getByTestId('active-turn')).toHaveTextContent('Turn: Bravo');
  });

  it('ignores the letter keys while typing in a field', () => {
    store(withEncounter(true));
    render(<Routed initial="encounter" />);
    const field = document.createElement('input');
    document.body.appendChild(field);
    pressKey('n', field);
    pressKey('a', field);
    expect(screen.getByTestId('active-turn')).toHaveTextContent('Turn: Alpha');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    field.remove();
  });

  it('ignores the letter keys with a modifier held and while a dialog is open', () => {
    store(withEncounter(true));
    render(<Routed initial="encounter" />);
    fireEvent.keyDown(document, { key: 'n', ctrlKey: true });
    expect(screen.getByTestId('active-turn')).toHaveTextContent('Turn: Alpha');
    pressKey('a');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    pressKey('n');
    expect(screen.getByTestId('active-turn')).toHaveTextContent('Turn: Alpha');
  });

  it('A opens Add combatants on the Encounter page only', () => {
    store(withEncounter(false));
    render(<Routed initial="journal" />);
    pressKey('a');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    pressKey('3');
    pressKey('a');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('N starts a new session note on the Journal page, and Q focuses the quick note', async () => {
    store(base());
    render(<Routed initial="journal" />);
    pressKey('q');
    await waitFor(() => expect(screen.getByLabelText('Quick note')).toHaveFocus());
    (document.activeElement as HTMLElement).blur();
    pressKey('n');
    expect(journal().filter((n) => n.kind === 'session')).toHaveLength(1);
  });

  it('says so when there is no running fight for N', () => {
    store(withEncounter(false));
    render(<Routed initial="encounter" />);
    pressKey('n');
    expect(screen.getByText('Start combat in an open encounter first.')).toBeInTheDocument();
  });
});

describe('palette commands (S1)', () => {
  async function renderApp(hash: string) {
    localStorage.setItem(DM_MODE_KEY, 'true');
    window.location.hash = hash;
    await act(async () => {
      render(<App />);
    });
  }
  async function runFromPalette(query: string, id: string) {
    await act(async () => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: query } });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`result-dm-command-${id}`));
    });
  }

  it('goes to the Journal and focuses the quick note', async () => {
    store(base());
    await renderApp('#dm/campaign');
    await runFromPalette('quick note', 'quick-note');
    expect(window.location.hash).toBe('#dm/journal');
    await waitFor(() => expect(screen.getByLabelText('Quick note')).toHaveFocus());
  });

  it('advances the turn from another page', async () => {
    store(withEncounter(true));
    await renderApp('#dm/campaign');
    await runFromPalette('next turn', 'next-turn');
    expect(window.location.hash).toBe('#dm/encounter');
    const e = encounters()[0];
    expect(e.combatants.find((c) => c.id === e.activeId)?.name).toBe('Bravo');
  });

  it('rolls a quick NPC on the Generators page', async () => {
    store(base());
    await renderApp('#dm/campaign');
    await runFromPalette('roll a quick npc', 'roll-npc');
    expect(window.location.hash).toBe('#dm/generators');
    await waitFor(() => expect(screen.getByLabelText('Generated NPC')).toBeInTheDocument());
  });

  it('lists the per-page keys in the shortcuts overlay', async () => {
    store(base());
    await renderApp('#dm/campaign');
    await act(async () => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard Shortcuts' }));
    const overlay = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(overlay).getByText('Encounter: next turn')).toBeInTheDocument();
    expect(within(overlay).getByText('Journal: quick note')).toBeInTheDocument();
  });
});

describe('quick note and session note (S4, I4)', () => {
  it('appends a quick note to the latest session note, and creates one when there is none', () => {
    store(base());
    render(<Routed initial="journal" />);
    const input = screen.getByLabelText('Quick note');
    fireEvent.change(input, { target: { value: 'Party met the ferryman' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to session note' }));
    expect(journal()).toHaveLength(1);
    expect(journal()[0].kind).toBe('session');
    expect(journal()[0].body).toContain('Party met the ferryman');
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: 'They paid 5 gp' } });
    fireEvent.submit(input.closest('form')!);
    expect(journal()).toHaveLength(1);
    expect(journal()[0].body).toContain('Party met the ferryman');
    expect(journal()[0].body).toContain('They paid 5 gp');
  });

  it('keeps the add button off until there is text', () => {
    store(base());
    render(<Routed initial="journal" />);
    expect(screen.getByRole('button', { name: 'Add to session note' })).toBeDisabled();
  });

  it('adds a generated NPC to the session note without saving a journal entry', () => {
    const session: DmNote = { id: 's', kind: 'session', title: 'Session 1', body: 'Recap', status: 'open', sessionNumber: 1, createdAt: 1, updatedAt: 1 };
    store(saveNote(base(), 'c', session, 1));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to session note' }));
    expect(journal()).toHaveLength(1);
    expect(journal()[0].body.length).toBeGreaterThan('Recap'.length + 20);
    expect(screen.getByRole('button', { name: 'Added to session note' })).toBeDisabled();
  });
});

describe('Add to encounter from Generators (I1)', () => {
  it('saves the NPC and adds it to the open encounter with its stat block', () => {
    store(withEncounter(false));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    const npcNotes = journal().filter((n) => n.kind === 'npc');
    expect(npcNotes).toHaveLength(1);
    const e = encounters()[0];
    expect(e.combatants).toHaveLength(3);
    const added = e.combatants[2];
    expect(added.npcNoteId).toBe(npcNotes[0].id);
    expect(added.libraryKey).toBe(npcNotes[0].statBlockKey);
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
  });

  it('adds an NPC that is already saved without saving it again', () => {
    store(withEncounter(false));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(journal().filter((n) => n.kind === 'npc')).toHaveLength(1);
    expect(encounters()[0].combatants).toHaveLength(3);
  });

  it('does not add the same NPC twice', () => {
    store(withEncounter(false));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(encounters()[0].combatants).toHaveLength(3);
    expect(screen.getByText(/is already in Ambush\./)).toBeInTheDocument();
  });

  it('offers to create an encounter when none is open, and saves nothing if declined', () => {
    store(base());
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    const dialog = screen.getByRole('dialog', { name: 'No open encounter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(journal()).toHaveLength(0);
    expect(encounters()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'No open encounter' })).getByRole('button', { name: 'Create and add' }));
    expect(encounters()).toHaveLength(1);
    expect(encounters()[0].combatants).toHaveLength(1);
    expect(stored().campaigns[0].activeEncounterId).toBe(encounters()[0].id);
    expect(journal().filter((n) => n.kind === 'npc')).toHaveLength(1);
  });

  it('disables the button and explains why when no stat block is chosen', () => {
    store(withEncounter(false));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate NPC' }));
    fireEvent.change(screen.getByLabelText('Use as a stat block'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Add to encounter' })).toBeDisabled();
    expect(screen.getByText('Pick a stat block to add this NPC to an encounter.')).toBeInTheDocument();
  });

  it('adds a tavern owner to the encounter, saving the tavern and its owner', () => {
    store(withEncounter(false));
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tavern' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate tavern' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add owner to encounter' }));
    expect(journal().map((n) => n.kind).sort()).toEqual(['location', 'npc']);
    const e = encounters()[0];
    expect(e.combatants).toHaveLength(3);
    expect(e.combatants[2].npcNoteId).toBe(journal().find((n) => n.kind === 'npc')!.id);
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
  });
});

describe('Prices links and copy (I2, S5)', () => {
  it('opens Prices searching for a shop menu item', () => {
    store(base());
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shop' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate shop' }));
    const menu = screen.getByRole('region', { name: 'Shop menu' });
    const link = within(menu).getAllByRole('button', { name: /^Look up .* on the Prices page$/ })[0];
    const name = /^Look up (.*) on the Prices page$/.exec(link.getAttribute('aria-label')!)![1];
    fireEvent.click(link);
    expect(screen.getByRole('heading', { name: 'Prices' })).toBeInTheDocument();
    expect(screen.getByLabelText('Search items')).toHaveValue(name);
  });

  it('copies a price row as printed with the third-party label', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    store(base());
    render(<Routed initial="prices" />);
    fireEvent.change(screen.getByLabelText('Search items'), { target: { value: 'chain mail' } });
    const btn = screen.getAllByRole('button', { name: /^Copy price of Chain Mail/ })[0];
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toMatch(/^Chain Mail \(/);
    expect(text).toContain('Normal 75 gp');
    expect(text).toContain('Third-party price list, not official rules.');
  });
});

describe('running encounter toolbar (S2)', () => {
  it('offers Add whole party while combat is running', () => {
    store(withEncounter(true));
    render(<Routed initial="encounter" />);
    const toolbar = screen.getByTestId('encounter-toolbar');
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Add whole party' }));
    expect(screen.getByText('Everyone in the party is already in this encounter.')).toBeInTheDocument();
  });
});
