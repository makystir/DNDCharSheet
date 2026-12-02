import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { useEffect } from 'react';
import { CommandPaletteProvider } from '../CommandPaletteContext';
import { useCommandPaletteContext } from '../commandPaletteContextValue';
import { CommandPalette } from '../CommandPalette';
import { DM_OPEN_EVENT, publishDmSearchSource, type DmOpenDetail } from '../../../logic/dm-search-source';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { newNote, saveNote } from '../../../logic/dm-journal';

afterEach(() => {
  cleanup();
  publishDmSearchSource(null);
});

function AutoOpen() {
  const { open } = useCommandPaletteContext();
  useEffect(() => {
    open();
  }, [open]);
  return null;
}

function renderDmPalette() {
  render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()} dmNavigate={vi.fn()}>
      <AutoOpen />
      <CommandPalette />
    </CommandPaletteProvider>,
  );
}

describe('CommandPalette: Dungeon Master search', () => {
  it('finds a journal entry and raises the open event for it', () => {
    let d = createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
    d = saveNote(d, 'c', { ...newNote([], { id: 'n1', kind: 'npc', now: 1 }), title: 'Mirela the smith', body: 'Owes the Zhentarim.' }, 2);
    act(() => publishDmSearchSource(d));
    const seen: DmOpenDetail[] = [];
    const listener = (e: Event) => seen.push((e as CustomEvent<DmOpenDetail>).detail);
    window.addEventListener(DM_OPEN_EVENT, listener);
    renderDmPalette();
    expect(screen.getByText(/your journal, tables and creatures/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: 'zhentarim' } });
    expect(screen.getAllByText('Journal').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Mirela the smith'));
    window.removeEventListener(DM_OPEN_EVENT, listener);
    expect(seen).toEqual([{ kind: 'journal', id: 'n1' }]);
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument();
  });

  it('finds a Library creature by name', () => {
    act(() => publishDmSearchSource(createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 })));
    renderDmPalette();
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: 'aboleth' } });
    expect(screen.getByText('Aboleth')).toBeInTheDocument();
    expect(screen.getAllByText('Creature').length).toBeGreaterThan(0);
  });

  it('does not search DM data in the player palette', () => {
    act(() => publishDmSearchSource(createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 })));
    render(
      <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
        <AutoOpen />
        <CommandPalette />
      </CommandPaletteProvider>,
    );
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: 'aboleth' } });
    expect(screen.queryByText('Aboleth')).toBeNull();
  });
});