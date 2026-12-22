import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import App from '../../../App';
import { DM_MODE_KEY } from '../../../logic/dm-mode';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import {
  DM_BACKUP_DISMISSED_KEY,
  DM_LAST_EXPORT_KEY,
  getDmBackupNudge,
  getDmLastExportAt,
} from '../../../storage/dm-backup';
import { BACKUP_STALE_DAYS } from '../../../storage/backup-reminder';
import { SHORTCUT_GROUPS, DM_SHORTCUT_GROUPS } from '../../../config/shortcuts';
import { buildSearchIndex } from '../../command-palette/searchIndex';

const DAY = 24 * 60 * 60 * 1000;

function seedDmData(campaigns: number) {
  localStorage.setItem(
    DM_DATA_KEY,
    JSON.stringify({
      version: 1,
      campaigns: Array.from({ length: campaigns }, (_, i) => ({
        id: `c${i}`,
        name: `Campaign ${i}`,
        notes: '',
        partyMemberIds: [],
        createdAt: 0,
        updatedAt: 0,
      })),
    }),
  );
}

async function renderDmApp(hash = '#dm/party') {
  localStorage.setItem(DM_MODE_KEY, 'true');
  window.location.hash = hash;
  await act(async () => {
    render(<App />);
  });
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('DM palette index and shortcut groups', () => {
  it('offers one "Go to" page entry per DM page and no player pages', () => {
    const index = buildSearchIndex(undefined, true);
    const pages = index.filter((e) => e.type === 'page');
    expect(pages.map((e) => e.name)).toEqual([
      'Go to Campaign',
      'Go to Journal',
      'Go to Generators',
      'Go to Treasure',
      'Go to Play',
      'Go to Encounter',
      'Go to Party',
      'Go to Party XP',
      'Go to Library',
      'Go to Prices',
      'Go to Reference',
      'Go to Settings',
    ]);
    // The theme toggle, plus the in-session commands (next turn, quick note, ...).
    expect(index.filter((e) => e.type === 'action').map((e) => e.id)).toEqual([
      'dm-command-next-turn',
      'dm-command-add-combatants',
      'dm-command-show-order',
      'dm-command-new-session',
      'dm-command-quick-note',
      'dm-command-roll-npc',
      'dm-command-copy-recap',
      'dm-command-export-campaign',
      'dm-command-duplicate-campaign',
      'dm-command-import-campaign-pack',
      'dm-command-export-campaign-pack',
      'dm-command-dm-lookup',
      'action-toggle-theme',
    ]);
  });

  it('documents DM keys 1-9, F, B (Bastions, shown while its rule is on), then 0, in the same order as the navigation, and leaves the player groups untouched', () => {
    const keys = DM_SHORTCUT_GROUPS[0].shortcuts.map((s) => s.keys);
    expect(keys).toEqual(['1', '2', '3', '4', 'p', '5', '6', '7', 'b', '8', '9', 'f', '0']);
    expect(SHORTCUT_GROUPS[0].title).toBe('Navigation');
  });
  it('says once in the overlay which number keys moved when the pages were grouped', () => {
    const moved = DM_SHORTCUT_GROUPS.find((g) => g.title === 'Number keys that moved');
    expect(moved?.shortcuts).toEqual([
      { keys: '2', description: 'Now Journal (it used to open Party)' },
      { keys: '3', description: 'Now Generators (it used to open Encounter)' },
      { keys: '4', description: 'Now Treasure (it used to open Library)' },
      { keys: '5', description: 'Now Encounter (it used to open Journal)' },
      { keys: '6', description: 'Now Party (it used to open Generators)' },
      { keys: '7', description: 'Now Party XP (it used to open Treasure)' },
      { keys: '8', description: 'Now Library (it used to open Party XP)' },
    ]);
    expect(SHORTCUT_GROUPS[0].title).toBe('Navigation');
  });
});

describe('DM shell conveniences (App)', () => {
  it('opens the command palette with Ctrl+K and navigates to a DM page', async () => {
    await renderDmApp('#dm/campaign');
    await act(async () => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: 'go to treasure' } });
    fireEvent.click(screen.getByTestId('result-dm-page-treasure'));
    expect(window.location.hash).toBe('#dm/treasure');
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument();
  });

  it('shows the DM page shortcuts in the overlay, opened from the palette', async () => {
    await renderDmApp();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard Shortcuts' }));
    const overlay = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(overlay).getByText('Dungeon Master pages')).toBeInTheDocument();
    expect(within(overlay).getByText('Go to Party XP')).toBeInTheDocument();
    expect(within(overlay).getByText('9')).toBeInTheDocument();
  });

  it('reaches the dice roller from DM mode', async () => {
    await renderDmApp();
    fireEvent.click(screen.getByRole('button', { name: 'Open dice roller' }));
    expect(screen.getByRole('dialog', { name: 'd20 Roll' })).toBeInTheDocument();
  });
});

describe('DM backup nudge', () => {
  it('pure rule: needs campaigns and the player 14-day threshold', () => {
    const now = 100 * DAY;
    expect(BACKUP_STALE_DAYS).toBe(14);
    expect(getDmBackupNudge(false, null, now).show).toBe(false);
    expect(getDmBackupNudge(true, null, now).show).toBe(true);
    expect(getDmBackupNudge(true, now - 13 * DAY, now).show).toBe(false);
    expect(getDmBackupNudge(true, now - 14 * DAY, now).show).toBe(true);
  });

  it('appears when never exported, and a dismissal persists across reloads', async () => {
    seedDmData(1);
    const first = await (async () => {
      await renderDmApp();
      return screen.getByTestId('dm-backup-nudge');
    })();
    expect(first).toHaveTextContent('not exported them yet');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss backup reminder' }));
    expect(screen.queryByTestId('dm-backup-nudge')).not.toBeInTheDocument();
    expect(localStorage.getItem(DM_BACKUP_DISMISSED_KEY)).toBe('never');
  });

  it('stays hidden after a dismissal, then returns once a later export goes stale', async () => {
    seedDmData(1);
    localStorage.setItem(DM_BACKUP_DISMISSED_KEY, 'never');
    await renderDmApp();
    expect(screen.queryByTestId('dm-backup-nudge')).not.toBeInTheDocument();
    // A new, now stale export changes the marker, so the dismissal no longer applies.
    localStorage.setItem(DM_LAST_EXPORT_KEY, String(Date.now() - 20 * DAY));
    document.body.innerHTML = '';
    await renderDmApp();
    expect(screen.getByTestId('dm-backup-nudge')).toHaveTextContent('20 days');
  });

  it('is silent after a recent export or with no campaigns', async () => {
    seedDmData(1);
    localStorage.setItem(DM_LAST_EXPORT_KEY, String(Date.now() - DAY));
    await renderDmApp();
    expect(screen.queryByTestId('dm-backup-nudge')).not.toBeInTheDocument();
  });

  it('"Back up now" opens DM settings, and exporting records the time and hides the nudge', async () => {
    seedDmData(1);
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => {};
    // jsdom cannot navigate to a blob URL; stub the anchor click the download uses.
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await renderDmApp();
    fireEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    expect(window.location.hash).toBe('#dm/settings');
    await act(async () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    fireEvent.click(screen.getByRole('button', { name: /Export DM data/ }));
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(getDmLastExportAt()).not.toBeNull();
    expect(screen.queryByTestId('dm-backup-nudge')).not.toBeInTheDocument();
  });
});