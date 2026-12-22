import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import { createCampaign as seedCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { setRule } from '../../../logic/dm-rules';
import type { DmPage } from '../../../logic/dm-mode';
import { generateRandomCharacter } from '../../../logic/personal-details-generation';
import { createSeededRng } from '../../../logic/random';
import { exportToJSON } from '../../../storage/export-import';
import { encodeSharePayload } from '../../../logic/share-codec';

function Harness({ initial = 'campaign' as DmPage, onOpenPlayer = () => {}, onTurnOff = () => {} }) {
  // Tiny stand-in for App's routing: the shell is told which page to show.
  return <Routed initial={initial} onOpenPlayer={onOpenPlayer} onTurnOff={onTurnOff} />;
}

import { useState } from 'react';
function Routed({
  initial,
  onOpenPlayer,
  onTurnOff,
}: {
  initial: DmPage;
  onOpenPlayer: () => void;
  onTurnOff: () => void;
}) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell
        page={page}
        onNavigate={setPage}
        onOpenPlayer={onOpenPlayer}
        onTurnOff={onTurnOff}
        theme="dark"
        onThemeToggle={() => {}}
      />
    </SWUpdateProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
});

function createCampaign(name: string) {
  fireEvent.change(screen.getByLabelText('New campaign name'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Create campaign' }));
}

describe('DmShell', () => {
  it('labels the area as the Dungeon Master workspace and links to the player sheet', () => {
    const onOpenPlayer = vi.fn();
    render(<Harness onOpenPlayer={onOpenPlayer} />);
    expect(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).toBeInTheDocument();
    expect(screen.getByText('DM')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /My characters/ }));
    expect(onOpenPlayer).toHaveBeenCalled();
  });

  it('creates a campaign, saves it, and shows the empty party', () => {
    render(<Harness />);
    createCampaign('Ember Throne');
    expect(screen.getByDisplayValue('Ember Throne')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].name).toBe('Ember Throne');
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    expect(screen.getByRole('heading', { name: 'Party' })).toBeInTheDocument();
    expect(screen.getByText(/No party members yet/)).toBeInTheDocument();
  });

  it('asks for a campaign before showing a party', () => {
    render(<Harness initial="party" />);
    expect(screen.getByText(/Create a campaign first/)).toBeInTheDocument();
  });

  it('adds a party member by hand and shows their numbers with tooltips', () => {
    render(<Harness />);
    createCampaign('Test');
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Enter by hand' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Borin' } });
    fireEvent.change(screen.getByLabelText('Armor Class'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Passive Perception'), { target: { value: '14' } });
    fireEvent.change(screen.getByLabelText('Languages (separate with commas)'), { target: { value: 'Common, Dwarvish' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));

    const card = screen.getByTestId('party-member-card');
    expect(within(card).getByText('Borin')).toBeInTheDocument();
    expect(within(card).getByText('Dwarvish')).toBeInTheDocument();
    // AC renders through CalculatedValue, so it is a button with a breakdown.
    expect(within(card).getByRole('button', { name: /18/ })).toBeInTheDocument();
    expect(screen.getByText('Party at a glance')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].party[0].name).toBe('Borin');
  });

  it('requires a name for a hand-entered member', () => {
    render(<Harness />);
    createCampaign('Test');
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Enter by hand' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give the member a name.');
  });

  it('adds a player from a share link, and reports a bad link', async () => {
    const c = generateRandomCharacter(createSeededRng(11), {});
    const code = await encodeSharePayload(exportToJSON(c));
    render(<Harness />);
    createCampaign('Test');
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));

    const box = screen.getByLabelText(/Share link, code/);
    fireEvent.change(box, { target: { value: 'not a link!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not look like a share link/);

    fireEvent.change(box, { target: { value: `https://example.com/#view/${code}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));
    await waitFor(() => expect(screen.getByTestId('party-member-card')).toBeInTheDocument());
    expect(within(screen.getByTestId('party-member-card')).getByText(c.name)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update from link' })).toBeInTheDocument();
  });

  it('removes a member only after confirming', () => {
    render(<Harness />);
    createCampaign('Test');
    fireEvent.click(screen.getByRole('button', { name: 'Open party' }));
    fireEvent.click(screen.getByRole('button', { name: /Add member/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Enter by hand' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to party' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove Pip from the party' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Remove party member' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('party-member-card')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Pip from the party' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Remove party member' })).getByRole('button', { name: 'Remove' }));
    expect(screen.queryByTestId('party-member-card')).not.toBeInTheDocument();
  });

  it('restores campaigns saved earlier', () => {
    const first = render(<Harness />);
    createCampaign('Saved one');
    first.unmount();
    render(<Harness />);
    expect(screen.getByDisplayValue('Saved one')).toBeInTheDocument();
  });

  it('opens Party XP with key 7, Library with 8, Prices with key 9 and Settings with key 0', () => {
    render(<Harness />);
    fireEvent.keyDown(window, { key: '7' });
    expect(screen.getByRole('heading', { name: 'Party XP' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '8' });
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '9' });
    expect(screen.getByRole('heading', { name: 'Prices' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '0' });
    expect(screen.getByRole('button', { name: 'Turn off DM mode' })).toBeInTheDocument();
    const labels = within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' }))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(labels.indexOf('Prices')).toBe(labels.indexOf('Library') + 1);
    expect(labels.indexOf('Reference')).toBe(labels.indexOf('Prices') + 1);
    expect(labels.indexOf('Settings')).toBe(labels.indexOf('Reference') + 1);
  });
  it('groups the pages under Prep, Run, Look up and Manage in the same routes', () => {
    render(<Harness />);
    const nav = screen.getByRole('navigation', { name: 'Dungeon Master navigation' });
    const names = (group: string) =>
      within(within(nav).getByRole('group', { name: group })).getAllByRole('button').map((b) => b.textContent);
    expect(names('Prep')).toEqual(['Campaign', 'Journal', 'Generators', 'Treasure']);
    expect(names('Run')).toEqual(['Play', 'Encounter', 'Party', 'Party XP']);
    expect(names('Look up')).toEqual(['Library', 'Prices', 'Reference']);
    expect(names('Manage')).toEqual(['Settings', 'My characters']);
    expect(document.querySelector('[data-section="xp"]')).not.toBeNull();
  });
  it('lists Bastions under Run only while its rule is on', () => {
    const d = seedCampaign(emptyDmData(), { id: 'c', name: 'Rules', now: 1 });
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(setRule(d, 'c', 'bastions', true, 2)));
    render(<Harness />);
    const run = within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).getByRole('group', { name: 'Run' });
    expect(within(run).getByRole('button', { name: 'Bastions' })).toBeInTheDocument();
  });
  it('shows the open campaign name in the chrome and opens the Campaign page from it', () => {
    const d = seedCampaign(emptyDmData(), { id: 'c', name: 'Curse of the Ember Throne', now: 1 });
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
    render(<Harness initial="journal" />);
    const chip = screen.getByTestId('dm-campaign-name');
    expect(chip).toHaveTextContent('Curse of the Ember Throne');
    fireEvent.click(chip);
    expect(screen.getByRole('heading', { name: 'Campaign' })).toBeInTheDocument();
  });
  it('says None open in the chrome when there is no campaign', () => {
    render(<Harness />);
    expect(screen.getByTestId('dm-campaign-name')).toHaveTextContent('None open');
  });  it('turns DM mode off from its settings page', () => {
    const onTurnOff = vi.fn();
    render(<Harness initial="settings" onTurnOff={onTurnOff} />);
    fireEvent.click(screen.getByRole('button', { name: 'Turn off DM mode' }));
    expect(onTurnOff).toHaveBeenCalled();
  });

  it('asks before replacing data with an imported file, and rejects a bad file', async () => {
    render(<Harness initial="settings" />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const bad = new File(['{oops'], 'dm.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [bad] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/not valid JSON/);

    const good = new File([JSON.stringify({ v: 1, campaigns: [{ id: 'z', name: 'From file', party: [] }] })], 'dm.json');
    fireEvent.change(input, { target: { files: [good] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].name).toBe('From file'));
  });
  it('downloads a backup of the current data before an import replaces it', async () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify({ v: 1, campaigns: [{ id: 'old', name: 'Old campaign', party: [] }] }));
    const created: Blob[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = (b: Blob | MediaSource) => {
      created.push(b as Blob);
      return 'blob:backup';
    };
    URL.revokeObjectURL = () => {};
    render(<Harness initial="settings" />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const good = new File([JSON.stringify({ v: 1, campaigns: [{ id: 'z', name: 'From file', party: [] }] })], 'dm.json');
    fireEvent.change(input, { target: { files: [good] } });
    const dialog = await screen.findByRole('dialog', { name: 'Replace Dungeon Master data' });
    expect(dialog).toHaveTextContent('A backup file of your current campaigns is downloaded first.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].name).toBe('From file'));
    expect(click).toHaveBeenCalledTimes(1);
    expect(await created[0].text()).toContain('Old campaign');
    click.mockRestore();
  });
  it('does not replace the data when the backup cannot be made', async () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify({ v: 1, campaigns: [{ id: 'old', name: 'Old campaign', party: [] }] }));
    URL.createObjectURL = () => {
      throw new Error('no blob');
    };
    render(<Harness initial="settings" />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const good = new File([JSON.stringify({ v: 1, campaigns: [{ id: 'z', name: 'From file', party: [] }] })], 'dm.json');
    fireEvent.change(input, { target: { files: [good] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Replace' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('nothing was replaced');
    expect(JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].name).toBe('Old campaign');
  });
});

describe('DM navigation shortcuts', () => {
  it('shows the number key of each page on its nav button', () => {
    render(<Harness />);
    const encounter = document.querySelector('[data-section="encounter"]')!;
    expect(encounter).toHaveAttribute('aria-keyshortcuts', '5');
    expect(encounter).toHaveAttribute('title', 'Encounter (press 5)');
  });
});
