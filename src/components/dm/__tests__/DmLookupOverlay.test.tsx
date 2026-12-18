/**
 * The DM lookup overlay: opens on every DM page with Ctrl+Shift+K or the palette command, traps focus, closes with
 * Escape and returns focus, and Open in Play sets the scene and goes to the Play page.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup, act } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import { DM_PAGE_INFO } from '../../../logic/dm-mode';
import type { DmPage } from '../../../logic/dm-mode';
import { DM_COMMAND_EVENT } from '../../../logic/dm-actions';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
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
const mk = (id: string, kind: DmNote['kind'], title: string, over: Partial<DmNote> = {}): DmNote => ({
  id,
  kind,
  title,
  body: '',
  status: 'open',
  sessionNumber: null,
  createdAt: 1,
  updatedAt: 1,
  visibility: 'players',
  ...over,
});
function seed(): DmData {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = saveNote(d, 'c', mk('town', 'location', 'Millbrook', { placeKind: 'town', body: 'A river town.' }), 1);
  d = saveNote(d, 'c', mk('inn', 'location', 'The Gilded Goose', { parentId: 'town', placeKind: 'inn' }), 1);
  d = saveNote(d, 'c', mk('mara', 'npc', 'Mara Quill', { role: 'Innkeeper', memberships: [{ placeId: 'inn', role: 'owner' }] }), 1);
  return d;
}
const stored = () => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const openOverlay = () => fireEvent.keyDown(window, { key: 'K', ctrlKey: true, shiftKey: true });
const dialog = () => screen.getByRole('dialog', { name: 'DM lookup' });
const searchBox = () => within(dialog()).getByRole('combobox', { name: 'Search the campaign' });
beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(seed()));
});
describe('DM lookup overlay', () => {
  it('opens with Ctrl+Shift+K on every DM page that is visible', () => {
    const pages = DM_PAGE_INFO.map((p) => p.id).filter((p) => p !== 'bastion');
    for (const page of pages) {
      cleanup();
      render(<Routed initial={page} />);
      expect(screen.queryByRole('dialog', { name: 'DM lookup' })).toBeNull();
      openOverlay();
      expect(dialog().getAttribute('aria-modal')).toBe('true');
      expect(document.activeElement).toBe(searchBox());
    }
  });
  it('opens from the palette command and not from Ctrl+K alone', () => {
    render(<Routed initial="journal" />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'DM lookup' })).toBeNull();
    act(() => {
      window.dispatchEvent(new CustomEvent(DM_COMMAND_EVENT, { detail: 'dm-lookup' }));
    });
    expect(dialog()).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).toBeTruthy();
  });
  it('closes with Escape and returns the focus to where it was', () => {
    render(<Routed initial="party" />);
    const nav = within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).getAllByRole('button')[0];
    nav.focus();
    openOverlay();
    fireEvent.keyDown(searchBox(), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'DM lookup' })).toBeNull();
    expect(document.activeElement).toBe(nav);
  });
  it('clears typed text with the first Escape and closes with the second', () => {
    render(<Routed initial="party" />);
    openOverlay();
    fireEvent.change(searchBox(), { target: { value: 'mara' } });
    fireEvent.keyDown(searchBox(), { key: 'Escape' });
    expect((searchBox() as HTMLInputElement).value).toBe('');
    expect(dialog()).toBeTruthy();
    fireEvent.keyDown(searchBox(), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'DM lookup' })).toBeNull();
  });
  it('keeps Tab inside the dialog', () => {
    render(<Routed initial="party" />);
    openOverlay();
    const items = [...dialog().querySelectorAll<HTMLElement>('button:not([disabled]), input')].filter((el) => el.tabIndex >= 0);
    items[items.length - 1].focus();
    fireEvent.keyDown(items[items.length - 1], { key: 'Tab' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0], { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(items[items.length - 1]);
  });
  it('does not switch DM pages when digits are typed while it is open', () => {
    render(<Routed initial="party" />);
    openOverlay();
    fireEvent.keyDown(dialog(), { key: '3' });
    expect(screen.getByRole('dialog', { name: 'DM lookup' })).toBeTruthy();
    expect(screen.queryByTestId('play-page')).toBeNull();
  });
  it('finds an NPC and opens its card, which is remembered as a recent', () => {
    render(<Routed initial="party" />);
    openOverlay();
    fireEvent.change(searchBox(), { target: { value: 'innkeeper' } });
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    expect(within(dialog()).getByRole('article', { name: 'NPC card: Mara Quill' })).toBeTruthy();
    expect(stored().campaigns[0].ext?.play?.recents?.[0]).toEqual({ type: 'note', id: 'mara' });
  });
  it('Open in Play sets the scene from a place card and goes to the Play page', () => {
    render(<Routed initial="journal" />);
    openOverlay();
    fireEvent.change(searchBox(), { target: { value: 'goose' } });
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Open in Play' }));
    expect(screen.queryByRole('dialog', { name: 'DM lookup' })).toBeNull();
    expect(screen.getByTestId('play-page')).toBeTruthy();
    expect(stored().campaigns[0].ext?.play?.sceneId).toBe('inn');
    expect(within(screen.getByTestId('play-scene')).getByRole('heading', { name: 'The Gilded Goose' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Place card: The Gilded Goose' })).toBeTruthy();
  });
  it('Open in Play with an NPC card opens the card on the Play page without changing the scene', () => {
    render(<Routed initial="journal" />);
    openOverlay();
    fireEvent.change(searchBox(), { target: { value: 'mara' } });
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Open in Play' }));
    expect(screen.getByRole('article', { name: 'NPC card: Mara Quill' })).toBeTruthy();
    expect(stored().campaigns[0].ext?.play?.sceneId).toBeUndefined();
  });
  it('shows a message when there is no campaign', () => {
    localStorage.clear();
    render(<Routed initial="party" />);
    openOverlay();
    expect(within(dialog()).getByText(/Create a campaign first/)).toBeTruthy();
  });
});
