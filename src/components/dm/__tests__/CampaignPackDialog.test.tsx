import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { useDmData } from '../../../hooks/useDmData';
import { CampaignPackDialog } from '../CampaignPackDialog';
import { NoteView } from '../JournalNote';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { PACK_CLAUDE_PROMPT, PACK_FORMAT_GUIDE, PACK_SAMPLE_JSON } from '../../../data/dm-pack-texts';
import type { DmData, DmNote } from '../../../types/dm';

// The write result can be forced to fail for the storage test; everything else is the real module.
const writeState = vi.hoisted(() => ({ fail: false }));
vi.mock('../../../storage/dm-store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../storage/dm-store')>();
  return {
    ...real,
    saveDmData: (data: DmData) => (writeState.fail ? { ok: false as const, reason: 'quota-exceeded' as const } : real.saveDmData(data)),
  };
});

const PACK = {
  format: 'dnd-campaign-pack',
  version: 1,
  title: 'Oakhaven pack',
  campaign: 'Ember Throne',
  places: [
    { id: 'town', name: 'Oakhaven', kind: 'town', description: 'A market town. Stay at [[id:inn]].' },
    { id: 'inn', name: 'The Gilded Pony', kind: 'building', parentId: 'town' },
  ],
  npcs: [{ id: 'bob', name: 'Bob Ironpot', role: 'Innkeeper', placeId: 'inn' }],
};
const PACK_TEXT = JSON.stringify(PACK);

const seed = (build: (d: DmData) => DmData = (d) => d) =>
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(build(createCampaign(emptyDmData(), { id: 'c', name: 'Ember Throne', now: 1 }))));
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const journalTitles = () => stored().campaigns.flatMap((c) => c.journal.map((n) => n.title));

function Harness({ onClose = () => {}, onNotify = () => {} }: { onClose?: () => void; onNotify?: (t: string) => void }) {
  const dm = useDmData();
  return (
    <>
      <CampaignPackDialog dm={dm} onClose={onClose} onNotify={onNotify} />
      <output data-testid="journal-count">{dm.data.campaigns.flatMap((c) => c.journal).length}</output>
    </>
  );
}

const paste = (text: string) => {
  fireEvent.change(screen.getByLabelText('Or paste the pack text'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check pack' }));
};

beforeEach(() => {
  localStorage.clear();
  writeState.fail = false;
});
afterEach(() => vi.restoreAllMocks());

describe('CampaignPackDialog report', () => {
  it('shows counts for pasted text and writes nothing before Import', () => {
    seed();
    const before = localStorage.getItem(DM_DATA_KEY);
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
    paste(PACK_TEXT);
    const report = within(screen.getByTestId('pack-report'));
    expect(report.getByText('Places: 2')).toBeInTheDocument();
    expect(report.getByText('NPCs: 1')).toBeInTheDocument();
    expect(report.getByRole('button', { name: /^Entries that will be written: 3/ }).getAttribute('aria-description')).toMatch(/3 \(New\)/);
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled();
    expect(localStorage.getItem(DM_DATA_KEY)).toBe(before);
    expect(screen.getByTestId('journal-count')).toHaveTextContent('0');
  });

  it('reads a pack inside a code fence and from a chosen file', async () => {
    seed();
    render(<Harness />);
    paste(`Here is your pack:\n\`\`\`json\n${PACK_TEXT}\n\`\`\`\nEnjoy.`);
    expect(within(screen.getByTestId('pack-report')).getByText('Places: 2')).toBeInTheDocument();
    const file = new File([PACK_TEXT.replace('Oakhaven', 'Fileton')], 'p.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Campaign pack file'), { target: { files: [file] } });
    });
    await waitFor(() => expect(within(screen.getByTestId('pack-report')).getByText('NPCs: 1')).toBeInTheDocument());
  });

  it('explains invalid JSON with a position and does not enable Import', () => {
    seed();
    render(<Harness />);
    paste('{ "format": "dnd-campaign-pack", ');
    expect(screen.getByRole('alert')).toHaveTextContent(/line \d+, column \d+/);
    expect(screen.queryByTestId('pack-report')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
  });

  it('lists the stat block suggested for an NPC without one', () => {
    seed();
    render(<Harness />);
    paste(PACK_TEXT);
    expect(within(screen.getByTestId('pack-report')).getByText(/Bob Ironpot: suggested/)).toBeInTheDocument();
  });
});

describe('CampaignPackDialog duplicates', () => {
  const withTown = (d: DmData) =>
    saveNote(d, 'c', { id: 'old', kind: 'location', title: 'Oakhaven', body: 'Old text', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 5);

  it('offers skip all, overwrite all and a choice per row', () => {
    seed(withTown);
    render(<Harness />);
    paste(PACK_TEXT);
    const dups = within(screen.getByRole('region', { name: 'Duplicates' }));
    const row = within(dups.getByRole('group', { name: 'Oakhaven already exists' }));
    expect(row.getByRole('radio', { name: 'Skip' })).toBeChecked();
    fireEvent.click(dups.getByRole('button', { name: 'Overwrite all duplicates' }));
    expect(row.getByRole('radio', { name: 'Overwrite' })).toBeChecked();
    fireEvent.click(dups.getByRole('button', { name: 'Skip all duplicates' }));
    expect(row.getByRole('radio', { name: 'Skip' })).toBeChecked();
    fireEvent.click(row.getByRole('radio', { name: 'Keep both' }));
    expect(row.getByRole('radio', { name: 'Keep both' })).toBeChecked();
    // New entries 2 (inn, Bob) plus the second copy of the town.
    expect(screen.getByRole('button', { name: /Entries that will be written/ })).toHaveTextContent('3');
  });

  it('says when an entry matches an existing one through an alias', () => {
    seed((d) =>
      saveNote(d, 'c', { id: 'old', kind: 'location', title: 'Oakhaven', body: '', status: 'open', sessionNumber: null, aliases: ['Old Oak'], createdAt: 1, updatedAt: 1 }, 5),
    );
    render(<Harness />);
    paste(JSON.stringify({ ...PACK, places: [{ id: 'oak', name: 'Old Oak', kind: 'town' }], npcs: [] }));
    const dups = within(screen.getByRole('region', { name: 'Duplicates' }));
    expect(dups.getByText(/Old Oak \(matches Oakhaven through the name "Old Oak"\)/)).toBeInTheDocument();
    expect(dups.getByRole('radio', { name: 'Skip' })).toBeChecked();
  });

  it('imports version 1.1 fields and Undo removes them', async () => {
    seed();
    render(<Harness />);
    paste(
      JSON.stringify({
        format: 'dnd-campaign-pack',
        version: 1.1,
        title: 'Inn pack',
        places: [{ id: 'inn', name: 'The Anchor Inn', kind: 'inn', tags: ['Alehouse'], mobile: true, availability: 'from day 2' }],
        npcs: [{ id: 'bob', name: 'Bob', memberships: [{ placeId: 'inn', role: 'owner', when: 'from day 3' }] }],
      }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    });
    await screen.findByTestId('pack-summary');
    const journal = stored().campaigns[0].journal;
    const inn = journal.find((n) => n.title === 'The Anchor Inn');
    expect(inn).toMatchObject({ placeKind: 'inn', tags: ['alehouse'], mobile: true, availability: 'from day 2' });
    expect(journal.find((n) => n.title === 'Bob')?.memberships).toEqual([{ placeId: inn?.id, role: 'owner', when: 'from day 3' }]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Undo import/ }));
    });
    expect(journalTitles()).toEqual([]);
  });

  it('overwrites the existing entry when asked, keeping its id', async () => {
    seed(withTown);
    render(<Harness />);
    paste(PACK_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Overwrite all duplicates' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    });
    await screen.findByTestId('pack-summary');
    const town = stored().campaigns[0].journal.find((n) => n.title === 'Oakhaven');
    expect(town?.id).toBe('old');
    expect(town?.body).toContain('A market town.');
  });
});

describe('CampaignPackDialog import, undo and storage', () => {
  it('imports on Import, shows the summary and Undo restores the data', async () => {
    seed();
    const onNotify = vi.fn();
    render(<Harness onNotify={onNotify} />);
    paste(PACK_TEXT);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    });
    const summary = await screen.findByTestId('pack-summary');
    expect(summary).toHaveTextContent('Places: 2 created');
    expect(journalTitles()).toEqual(expect.arrayContaining(['Oakhaven', 'The Gilded Pony', 'Bob Ironpot']));
    // [[id:inn]] was turned into a journal link.
    expect(stored().campaigns[0].journal.find((n) => n.title === 'Oakhaven')?.body).toContain('[[The Gilded Pony]]');
    expect(onNotify).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Undo import' }));
    expect(screen.getByTestId('pack-summary-status')).toHaveTextContent('Import undone');
    await waitFor(() => expect(journalTitles()).toEqual([]));
    expect(screen.getByRole('button', { name: 'Undo import' })).toBeDisabled();
  });

  it('creates a new campaign when asked', async () => {
    seed();
    render(<Harness />);
    paste(PACK_TEXT);
    fireEvent.click(screen.getByRole('radio', { name: 'Create a new campaign from the pack' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    });
    await screen.findByTestId('pack-summary');
    expect(stored().campaigns).toHaveLength(2);
    expect(stored().campaigns[0].journal).toHaveLength(0);
    expect(stored().campaigns[1].journal).toHaveLength(3);
  });

  it('leaves the data unchanged and says so when the browser cannot store it', async () => {
    seed();
    const before = localStorage.getItem(DM_DATA_KEY);
    render(<Harness />);
    paste(PACK_TEXT);
    writeState.fail = true;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('There is not enough browser storage left. Nothing was imported.');
    expect(localStorage.getItem(DM_DATA_KEY)).toBe(before);
    expect(screen.getByTestId('journal-count')).toHaveTextContent('0');
    expect(screen.queryByTestId('pack-summary')).not.toBeInTheDocument();
  });
});

describe('CampaignPackDialog closing', () => {
  it('closes at once with Escape when no pack is loaded', () => {
    seed();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding a loaded pack', () => {
    seed();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    paste(PACK_TEXT);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Discard pack' })).toBeInTheDocument();
  });

  it('closes after the discard is confirmed', () => {
    seed();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    paste(PACK_TEXT);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('CampaignPackDialog guide buttons', () => {
  it('copies exactly the Claude instructions', async () => {
    seed();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy instructions for Claude/ }));
    });
    expect(writeText).toHaveBeenCalledWith(PACK_CLAUDE_PROMPT);
    expect(PACK_CLAUDE_PROMPT).toContain('# Campaign pack instructions for Claude');
  });

  it('downloads the format guide and the example pack', () => {
    seed();
    const blobs: Blob[] = [];
    const names: string[] = [];
    URL.createObjectURL = (b: Blob | MediaSource) => {
      blobs.push(b as Blob);
      return 'blob:test';
    };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /Download format guide/ }));
    fireEvent.click(screen.getByRole('button', { name: /Download example pack/ }));
    expect(names).toEqual(['DM-IMPORT-FORMAT.md', 'dm-campaign-pack-example.campaign-pack.json']);
    expect(blobs[0].type).toBe('text/markdown');
    expect(blobs[0].size).toBe(new Blob([PACK_FORMAT_GUIDE]).size);
    expect(blobs[1].size).toBe(new Blob([PACK_SAMPLE_JSON]).size);
  });

  it('exports the open campaign as a pack from the dialog footer and notifies', () => {
    seed();
    const names: string[] = [];
    const notes: string[] = [];
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<Harness onNotify={(m) => notes.push(m)} />);
    const button = screen.getByRole('button', { name: 'Export campaign pack for Ember Throne' });
    expect(button.getAttribute('title')).toContain('Claude');
    fireEvent.click(button);
    expect(names).toEqual(['ember-throne.campaign-pack.json']);
    expect(notes).toEqual(['"Ember Throne" exported as a campaign pack.']);
  });

  it('has a full description on every guide button', () => {
    seed();
    render(<Harness />);
    for (const name of [/Copy instructions/, /Download format guide/, /Download example pack/]) {
      expect(screen.getByRole('button', { name }).getAttribute('title')?.length).toBeGreaterThan(30);
    }
  });
});

describe('entry points and details', () => {
  function Routed({ initial }: { initial: DmPage }) {
    const [page, setPage] = useState<DmPage>(initial);
    return (
      <SWUpdateProvider>
        <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
      </SWUpdateProvider>
    );
  }

  it('opens from the Campaign page', () => {
    seed();
    render(<Routed initial="campaign" />);
    fireEvent.click(screen.getByRole('button', { name: /Import campaign pack/ }));
    expect(screen.getByRole('dialog', { name: 'Import campaign pack' })).toBeInTheDocument();
  });

  it('opens from DM Settings, and offers only a new campaign when there is none', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(emptyDmData()));
    render(<Routed initial="settings" />);
    fireEvent.click(screen.getByRole('button', { name: /Import campaign pack/ }));
    paste(PACK_TEXT);
    expect(screen.queryByRole('radio', { name: /Import into this campaign/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Create a new campaign from the pack' })).toBeChecked();
  });

  it('shows a read-only Details row with links on an imported entry', () => {
    const base = { status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, body: '' } as const;
    const town: DmNote = { ...base, id: 't', kind: 'location', title: 'Oakhaven', placeKind: 'town' };
    const npc: DmNote = {
      ...base,
      id: 'n',
      kind: 'npc',
      title: 'Bob',
      role: 'Innkeeper',
      placeId: 't',
      imported: { packId: 'x', entityId: 'bob', packTitle: 'Oakhaven pack', importedAt: 1 },
    };
    const onOpen = vi.fn();
    render(
      <NoteView note={npc} journal={[town, npc]} onOpen={onOpen} onCreateLinked={() => {}} onEdit={() => {}} onDelete={() => {}} onStatus={() => {}} />,
    );
    const details = within(screen.getByTestId('note-details'));
    expect(details.getByText('Innkeeper')).toBeInTheDocument();
    expect(details.getByText('Imported from Oakhaven pack')).toBeInTheDocument();
    fireEvent.click(details.getByRole('button', { name: 'Open Oakhaven' }));
    expect(onOpen).toHaveBeenCalledWith('t');
  });

  it('shows no Details row on an ordinary entry', () => {
    const note: DmNote = { id: 'n', kind: 'note', title: 'Plain', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 };
    render(<NoteView note={note} journal={[note]} onOpen={() => {}} onCreateLinked={() => {}} onEdit={() => {}} onDelete={() => {}} onStatus={() => {}} />);
    expect(screen.queryByTestId('note-details')).not.toBeInTheDocument();
  });
});
