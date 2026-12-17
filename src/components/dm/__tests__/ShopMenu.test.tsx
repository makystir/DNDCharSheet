import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import type { DmNote } from '../../../types/dm';
import { createSeededRng } from '../../../logic/random';
import { ATTRIBUTION, SHOP_ITEMS } from '../../../data/shop-catalog';
import { SHOP_TYPES } from '../../../data/dm-flavor-tables';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const seed = () =>
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 })));
const journal = () => JSON.parse(localStorage.getItem(DM_DATA_KEY)!).campaigns[0].journal as DmNote[];

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(Math, 'random').mockImplementation(createSeededRng(7));
});
afterEach(() => vi.restoreAllMocks());

const openShop = () => {
  seed();
  render(<Routed initial="generators" />);
  fireEvent.click(screen.getByRole('tab', { name: 'Shop' }));
};
const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const generate = () => fireEvent.click(screen.getByRole('button', { name: 'Generate shop' }));
const menu = () => screen.getByRole('region', { name: 'Shop menu' });
const rows = () => within(menu()).getAllByRole('listitem');
const rowOf = (name: string) => rows().find((li) => li.textContent?.startsWith(name))!;

describe('Shop menu on the Generators page', () => {
  it('UI1: lists every kind with Random first, and shows a Temple menu with the printed price and the attribution', () => {
    openShop();
    const kind = screen.getByLabelText('Kind of shop') as HTMLSelectElement;
    expect(kind.options).toHaveLength(SHOP_TYPES.length + 1);
    expect(kind.options[0].value).toBe('random');
    expect(kind.options).toHaveLength(20);
    choose('Kind of shop', 'temple');
    choose('Locale', 'urban');
    choose('Price tier', 'normal');
    generate();
    expect(menu()).toHaveTextContent('Urban locale, Normal prices');
    expect(rowOf('Cure Wounds (lvl 1)')).toHaveTextContent('10 gp');
    expect(menu()).toHaveTextContent('Services');
    expect(menu()).toHaveTextContent(ATTRIBUTION);
    expect(menu()).toHaveTextContent('/u/jrobharing');
    expect(menu()).toHaveTextContent('/u/Inalisk');
    expect(menu()).toHaveTextContent('/u/Shinotama');
    expect(menu()).toHaveTextContent(/not official/i);
  });

  it('UI2: Cheap shows the printed cheap price, the range, and no price outside the item range', () => {
    openShop();
    choose('Kind of shop', 'temple');
    choose('Price tier', 'cheap');
    generate();
    const cure = rowOf('Cure Wounds (lvl 1)');
    expect(cure).toHaveTextContent('7 gp');
    expect(cure).toHaveTextContent('Range: 7 gp to 15 gp');
    for (const li of rows()) {
      const text = li.textContent ?? '';
      const items = SHOP_ITEMS.filter((i) => text.startsWith(i.name) && text.includes(`Range: ${i.cheap?.text} to ${i.expensive?.text}`));
      expect(items.length).toBeGreaterThan(0);
      expect(items.some((i) => i.cheap && text.includes(i.cheap.text))).toBe(true);
    }
  });

  it('UI3: High-end clothing in a rural locale has an empty state and no Replace buttons, but still a name and owner', () => {
    openShop();
    choose('Kind of shop', 'clothier');
    choose('Locale', 'rural');
    generate();
    expect(menu()).toHaveTextContent('lists nothing');
    expect(within(menu()).queryByRole('button', { name: /^Replace / })).toBeNull();
    expect(screen.getByTestId('place-name').textContent).toBeTruthy();
    expect(screen.getByLabelText('Generated shop')).toHaveTextContent(/owned by/);
  });

  it('UI4: Replace changes one row, New menu keeps the name, and a changed locale updates the summary', () => {
    openShop();
    choose('Kind of shop', 'smith');
    generate();
    const name = screen.getByTestId('place-name').textContent;
    const before = rows().map((li) => li.textContent);
    const button = within(menu())
      .getAllByRole('button', { name: /^Replace / })
      .find((b) => b.getAttribute('aria-disabled') !== 'true')!;
    fireEvent.click(button);
    const after = rows().map((li) => li.textContent);
    expect(after).toHaveLength(before.length);
    expect(after.filter((t, i) => t !== before[i]).length).toBeGreaterThan(0);
    expect(after.filter((t) => !before.includes(t)).length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
    // The generated shop menu is attached to the shop place note.
    const shop = journal().find((n) => n.kind === 'location')!;
    expect(shop.placeKind).toBe('shop');
    expect(shop.menu?.sections.length).toBeGreaterThan(0);
    choose('Locale', 'premium');
    fireEvent.click(screen.getByRole('button', { name: 'New menu' }));
    expect(screen.getByTestId('place-name').textContent).toBe(name);
    expect(menu()).toHaveTextContent('Premium locale');
    expect(screen.getByRole('button', { name: 'Save to journal' })).toBeEnabled();
  });

  it('UI5: the Tavern tab has room prices and meals, copies the menu, and saves it with the journal entry', async () => {
    seed();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Routed initial="generators" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tavern' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate tavern' }));
    expect(menu()).toHaveTextContent('Room Prices');
    expect(menu()).toHaveTextContent(/Breakfast|Lunch|Dinner/i);
    fireEvent.click(screen.getByRole('button', { name: 'Copy menu' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toContain(ATTRIBUTION);
    fireEvent.click(screen.getByRole('button', { name: 'Save to journal' }));
    const place = journal().find((n) => n.kind === 'location')!;
    // The menu is attached to the inn place (shown there like this page's menu), not pasted into the text.
    expect(place.placeKind).toBe('inn');
    expect(place.menu?.sections.some((s) => /Room Prices/.test(s.name ?? ''))).toBe(true);
    expect(place.menu?.tier).toBeDefined();
    expect(place.body).toBe(`A tavern.\nOwner: [[${journal().find((x) => x.kind === 'npc')!.title}]].\n`);
  });

  it('UI6: a DMG shop type with no catalog shop has no menu, and one with a shop has a menu', () => {
    openShop();
    choose('Name source', 'dmg');
    vi.mocked(Math.random).mockReturnValueOnce(0); // DMG roll 1: Pawnshop
    generate();
    expect(menu()).toHaveTextContent('The catalog has no shop like a pawnshop, so there is no price menu.');
    expect(screen.queryByRole('button', { name: 'New menu' })).toBeNull();
    vi.mocked(Math.random).mockReturnValueOnce(0.5); // DMG roll 11: Smithy
    generate();
    expect(screen.getByTestId('place-name').textContent).toMatch(/Smithy$/);
    expect(rows().length).toBeGreaterThan(0);
    expect(menu()).toHaveTextContent('Hard Sell');
  });

  it('UI7: a corrected price shows a marker that opens the shared tooltip', () => {
    openShop();
    choose('Kind of shop', 'stable');
    choose('Price tier', 'cheap');
    generate();
    for (let n = 0; n < 40 && !within(menu()).queryByText(/^Stabling \(per day\)/); n += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'New menu' }));
    }
    const marker = within(rowOf('Stabling (per day)')).getByRole('button', { name: 'Corrected from source, printed 3 gp' });
    expect(rowOf('Stabling (per day)')).toHaveTextContent('3 sp');
    fireEvent.mouseEnter(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('"3 gp"');
  });

  it('UI8: the Theme select shows for General store and Random, not for Blacksmith, and a theme adds its group', () => {
    openShop();
    expect(screen.getByLabelText('Theme')).toBeInTheDocument();
    choose('Kind of shop', 'smith');
    expect(screen.queryByLabelText('Theme')).toBeNull();
    choose('Kind of shop', 'random');
    expect(screen.getByLabelText('Theme')).toBeInTheDocument();
    choose('Kind of shop', 'general');
    choose('Theme', 'water-side-theme');
    generate();
    expect(menu()).toHaveTextContent('Theme: Water-side');
  });

  it('opens a spell tooltip on a Temple service name', () => {
    openShop();
    choose('Kind of shop', 'temple');
    generate();
    fireEvent.mouseEnter(within(menu()).getByRole('button', { name: 'Cure Wounds (lvl 1)' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Cure Wounds');
  });
});