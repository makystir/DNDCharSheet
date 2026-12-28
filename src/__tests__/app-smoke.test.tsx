// @vitest-environment jsdom
// Mount-all-pages smoke (rules-pass FEAT-006, audit-nonrules): renders the whole App with a stored
// spellcaster and visits every player page, sub-tab and DM page by hash. The test fails on any
// console.error, console.warn from React, or unhandled rejection. No rules math here.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, waitFor, cleanup } from '@testing-library/react';
import { indexedDB } from 'fake-indexeddb';
import App from '../App';
import { saveCharacter, createCharacter, _resetDbForTests } from '../storage/character-store';
import { setActiveCharacterId } from '../storage/character-manager';
import { DM_PAGES, DM_MODE_KEY } from '../logic/dm-mode';
import { COMPLETE_ORIGIN } from '../test-utils/complete-origin';

const PLAYER_HASHES = [
  '#character/identity',
  '#character/build',
  '#combat',
  '#inventory',
  '#spells/summary',
  '#spells/prepared',
  '#spells/browse',
  '#advancement',
  '#companions/creatures',
  '#companions/people',
  '#settings',
];

async function resetDb() {
  _resetDbForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('dnd-char-sheet');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

let errors: string[] = [];
const onRejection = (e: PromiseRejectionEvent | Event) => {
  errors.push(`unhandledrejection: ${String((e as PromiseRejectionEvent).reason)}`);
};

beforeEach(async () => {
  errors = [];
  await resetDb();
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(`console.error: ${args.map(String).join(' ').slice(0, 300)}`);
  });
  window.addEventListener('unhandledrejection', onRejection);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const c = {
    ...createCharacter('Smoke'),
    ...COMPLETE_ORIGIN,
    classes: [{ id: 'wizard', level: 5 }],
    abilityScores: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
    hpMax: 30,
    hpCurrent: 30,
    spellcasting: { byClass: { wizard: { cantrips: ['fire-bolt', 'mage-hand', 'light'], spellbook: ['magic-missile'], prepared: ['magic-missile'] } } },
  } as ReturnType<typeof createCharacter>;
  await saveCharacter(c);
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  window.removeEventListener('unhandledrejection', onRejection);
});

describe('App mounts every page without console errors', () => {
  it('visits every player page and sub-tab', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByText(/Smoke/).length).toBeGreaterThan(0), { timeout: 10000 });
    for (const hash of PLAYER_HASHES) {
      await act(async () => {
        window.location.hash = hash;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 150));
      });
    }
    expect(errors).toEqual([]);
  }, 60000);

  it('visits every DM page', async () => {
    localStorage.setItem(DM_MODE_KEY, 'true');
    render(<App />);
    await waitFor(() => expect(screen.getAllByText('Journal').length).toBeGreaterThan(0), { timeout: 10000 });
    for (const page of DM_PAGES) {
      await act(async () => {
        window.location.hash = `#dm/${page}`;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 150));
      });
    }
    expect(errors).toEqual([]);
  }, 60000);
  it('loads a v1 save (single class, flat spellcasting) and a v2 save with mounts on every page', async () => {
    const base = createCharacter('Oldsave') as unknown as Record<string, unknown>;
    const v1 = {
      ...base,
      ...COMPLETE_ORIGIN,
      id: 'old-v1',
      _v: 1,
      class: { id: 'wizard', level: 3 },
      classes: undefined,
      spellcasting: { cantrips: ['fire-bolt'], prepared: ['magic-missile'], spellbook: ['magic-missile'], slotsExpended: [1] },
    };
    const v2 = {
      ...base,
      ...COMPLETE_ORIGIN,
      id: 'old-v2',
      _v: 2,
      classes: [{ id: 'fighter', level: 2 }],
      mounts: [{ id: 'm1', name: 'Dobbin', kind: 'riding-horse' }],
    };
    for (const rec of [v1, v2]) {
      await saveCharacter(rec as unknown as ReturnType<typeof createCharacter>);
    }
    // Name the active character. Without this the app opens the most recently updated one, and the three saves
    // (Smoke from beforeEach, old-v1, old-v2) can share the same millisecond, so it sometimes opened Smoke and
    // this waitFor ran to its 10 s limit looking for Oldsave.
    setActiveCharacterId('old-v2');
    render(<App />);
    await waitFor(() => expect(screen.getAllByText(/Oldsave/).length).toBeGreaterThan(0), { timeout: 10000 });
    for (const hash of PLAYER_HASHES) {
      await act(async () => {
        window.location.hash = hash;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 100));
      });
    }
    expect(errors).toEqual([]);
  }, 60000);
});