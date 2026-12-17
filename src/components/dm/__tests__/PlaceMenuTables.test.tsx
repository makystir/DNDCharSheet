import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useState } from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { saveTable } from '../../../logic/dm-tables';
import { ATTRIBUTION, SHOP_ITEMS } from '../../../data/shop-catalog';
import type { DmMenu, DmNote, DmTable } from '../../../types/dm';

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
  ...over,
});
const DAGGER = 'blacksmith-armory-weapons-simple-melee-weapons-dagger';
const dagger = SHOP_ITEMS.find((i) => i.id === DAGGER);
const MENU: DmMenu = {
  title: 'Tonight',
  tier: 'cheap',
  sections: [
    {
      name: 'Food',
      items: [
        { name: 'Ale', kind: 'meal', priceText: '4 cp' },
        { name: 'Stew', kind: 'meal', priceText: '1 sp', description: 'Caught this morning.', limitedStock: true },
        { name: 'House dagger', kind: 'good', priceText: '9 gp', catalogRef: { id: DAGGER } },
        { name: 'Spare dagger', kind: 'good', catalogRef: { id: DAGGER } },
        { name: 'Ask the keeper', kind: 'other' },
      ],
    },
  ],
};
const TABLE = (id: string, name: string, extra: Partial<DmTable> = {}): DmTable => ({ id, name, mode: 'list', rows: [{ text: 'The lighthouse is haunted.' }], ...extra });

function seed(notes: DmNote[], tables: DmTable[] = []) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  for (const n of notes) d = saveNote(d, 'c', n, 1);
  for (const t of tables) d = saveTable(d, 'c', t, 1);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}
const list = () => within(screen.getByRole('list', { name: 'Journal entries' }));
const open = (title: string) => fireEvent.click(list().getByRole('button', { name: new RegExp(title) }));

beforeEach(() => localStorage.clear());

describe('Journal: the menu of a place', () => {
  it('shows the menu in the Generators layout with prices, kinds, stock, descriptions and the catalog attribution', () => {
    seed([mk('inn', 'location', 'The Rusty Anchor', { placeKind: 'inn', menu: MENU })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    const menu = screen.getByTestId('place-menu');
    expect(within(menu).getByRole('heading', { name: 'Tonight' })).toBeInTheDocument();
    expect(within(menu).getByText(/5 items, Cheap catalog prices/)).toBeInTheDocument();
    const food = within(menu).getByRole('list', { name: 'Food' });
    const items = within(food).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(within(items[0] as HTMLElement).getByText('Ale')).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).getByText('4 cp')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Caught this morning.')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByRole('button', { name: 'About limited stock' })).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByRole('button', { name: 'About Meal lines' })).toBeInTheDocument();
    // Own price wins and the catalog price is shown beside it; a bare catalog line shows the catalog price of the tier.
    expect(within(items[2] as HTMLElement).getByText('9 gp')).toBeInTheDocument();
    expect(within(items[2] as HTMLElement).getByText(`Catalog: ${dagger?.cheap?.text}`)).toBeInTheDocument();
    expect(within(items[3] as HTMLElement).getByText(dagger?.cheap?.text ?? '')).toBeInTheDocument();
    expect(within(items[4] as HTMLElement).getByText('No price listed')).toBeInTheDocument();
    expect(within(menu).getByText(/DM's own and are not checked against a rulebook/)).toBeInTheDocument();
    expect(within(menu).getByTestId('menu-attribution')).toHaveTextContent(ATTRIBUTION);
  });

  it('shows no attribution when no line uses the catalog, and no menu when the place has none', () => {
    seed([
      mk('a', 'location', 'Own Prices', { menu: { sections: [{ items: [{ name: 'Ale', kind: 'meal', priceText: '4 cp' }] }] } }),
      mk('b', 'location', 'Bare Place'),
    ]);
    render(<Routed initial="journal" />);
    open('Own Prices');
    expect(screen.getByRole('heading', { name: 'Menu' })).toBeInTheDocument();
    expect(screen.queryByTestId('menu-attribution')).toBeNull();
    open('Bare Place');
    expect(screen.queryByTestId('place-menu')).toBeNull();
  });

  it('shows the menu only on places', () => {
    seed([mk('n', 'npc', 'Someone', { menu: MENU })]);
    render(<Routed initial="journal" />);
    open('Someone');
    expect(screen.queryByTestId('place-menu')).toBeNull();
  });

  it('copies the menu as text, ending with the attribution', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    seed([mk('inn', 'location', 'The Rusty Anchor', { placeKind: 'inn', menu: MENU })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    fireEvent.click(screen.getByRole('button', { name: 'Copy the menu of The Rusty Anchor as text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = writeText.mock.calls[0]?.[0] as string;
    expect(text).toContain('Tonight: The Rusty Anchor');
    expect(text).toContain('- Ale: 4 cp (meal)');
    expect(text.endsWith(ATTRIBUTION)).toBe(true);
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
  });

  it('keeps the tooltip triggers and the copy button at 44px', () => {
    const css = readFileSync(resolve(__dirname, '..', 'journal.module.css'), 'utf8');
    seed([mk('inn', 'location', 'The Rusty Anchor', { menu: MENU })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    expect(screen.getByRole('button', { name: 'About limited stock' }).className).toMatch(/factTrigger/);
    expect(css).toMatch(/button\.factTrigger\s*\{[^}]*min-height:\s*44px/);
    expect(screen.getByRole('button', { name: /Copy the menu of/ }).className).toMatch(/btn/);
  });

  it('explains a kind of menu line in a tooltip', () => {
    seed([mk('inn', 'location', 'The Rusty Anchor', { menu: MENU })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    fireEvent.focus(screen.getAllByRole('button', { name: 'About Meal lines' })[0] as HTMLElement);
    expect(screen.getByText(/Food or drink served at the place/)).toBeInTheDocument();
  });
});

describe('Journal: tables listed on a place', () => {
  it('lists the tables named by the place and the tables that name the place, each with a Roll button', () => {
    seed(
      [mk('inn', 'location', 'The Rusty Anchor', { placeKind: 'inn', tableIds: ['t1'] }), mk('other', 'location', 'Elsewhere')],
      [TABLE('t1', 'Tavern rumours'), TABLE('t2', 'Cellar noises', { placeId: 'inn' }), TABLE('t3', 'Elsewhere events', { placeId: 'other' })],
    );
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    const box = screen.getByTestId('place-tables');
    expect(within(box).getByText('Tavern rumours')).toBeInTheDocument();
    expect(within(box).getByText('Cellar noises')).toBeInTheDocument();
    expect(within(box).queryByText('Elsewhere events')).toBeNull();
    expect(within(box).getByRole('button', { name: 'Roll Tavern rumours' })).toBeInTheDocument();
    open('Elsewhere');
    expect(within(screen.getByTestId('place-tables')).getByText('Elsewhere events')).toBeInTheDocument();
    expect(within(screen.getByTestId('place-tables')).queryByText('Tavern rumours')).toBeNull();
  });

  it('rolls a table and shows the row', () => {
    seed(
      [mk('inn', 'location', 'The Rusty Anchor', { tableIds: ['t1', 't2'] })],
      [TABLE('t1', 'Tavern rumours'), TABLE('t2', 'Die table', { mode: 'die', sides: 2, rows: [{ text: 'Low', from: 1, to: 1 }, { text: 'High', from: 2, to: 2 }] })],
    );
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    fireEvent.click(screen.getByRole('button', { name: 'Roll Tavern rumours' }));
    expect(within(screen.getByTestId('table-result-t1')).getByText('The lighthouse is haunted.')).toBeInTheDocument();
    expect(within(screen.getByTestId('table-result-t1')).getByText('Row 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll Die table' }));
    const result = screen.getByTestId('table-result-t2');
    expect(result.textContent).toMatch(/(Low|High).*d2 rolled [12]/);
  });

  it('disables Roll for a table that cannot be rolled and shows nothing for a deleted table', () => {
    seed([mk('inn', 'location', 'The Rusty Anchor', { tableIds: ['t1', 'gone'] })], [TABLE('t1', 'Empty one', { rows: [] })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    expect(screen.getByRole('button', { name: 'Roll Empty one' })).toBeDisabled();
    expect(within(screen.getByTestId('place-tables')).getAllByRole('listitem')).toHaveLength(1);
  });

  it('shows no Tables here section for a place with no tables, or for an NPC', () => {
    seed([mk('inn', 'location', 'The Rusty Anchor'), mk('n', 'npc', 'Someone')], [TABLE('t1', 'Rumours', { placeId: 'n' })]);
    render(<Routed initial="journal" />);
    open('The Rusty Anchor');
    expect(screen.queryByTestId('place-tables')).toBeNull();
    open('Someone');
    expect(screen.queryByTestId('place-tables')).toBeNull();
  });
});
