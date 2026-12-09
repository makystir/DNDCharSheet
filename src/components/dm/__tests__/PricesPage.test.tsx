import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { PricesPage } from '../PricesPage';
import type { DmPage } from '../../../logic/dm-mode';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

const search = (text: string) => fireEvent.change(screen.getByLabelText('Search items'), { target: { value: text } });
const select = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const rowOf = (name: string) => screen.getByRole('rowheader', { name: new RegExp(name) }).closest('tr') as HTMLElement;

beforeEach(() => localStorage.clear());

describe('Prices page', () => {
  it('opens from the DM navigation', () => {
    render(<Routed initial="party" />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).getByRole('button', { name: /Prices/ }));
    expect(screen.getByRole('heading', { level: 1, name: /Prices/ })).toBeInTheDocument();
  });

  it('shows the filterable price table inside the DM shell (shell-level integration)', () => {
    render(<Routed initial="prices" />);
    search('chain mail');
    expect(within(rowOf('Chain Mail')).getByText('75 gp')).toBeInTheDocument();
  });

  it('opens with the 9 key', () => {
    render(<Routed initial="party" />);
    fireEvent.keyDown(window, { key: '9' });
    expect(screen.getByLabelText('Search items')).toBeInTheDocument();
  });
  it('keeps the third-party badge out of the page heading', () => {
    render(<PricesPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Prices$/);
    expect(screen.getByText('Third-party price list, not official rules')).toBeInTheDocument();
  });
  // Querying the DOM directly: getAllByRole('rowheader') over 200-400 rows times out when the whole suite runs in parallel.
  it('shows 200 more rows on request and starts again when a filter changes', () => {
    render(<PricesPage />);
    const count = screen.getByTestId('result-count');
    const total = Number(/of (\d+) items/.exec(count.textContent ?? '')?.[1]);
    expect(total).toBeGreaterThan(200);
    expect(document.querySelectorAll('th[scope="row"]')).toHaveLength(200);
    fireEvent.click(screen.getByRole('button', { name: /^Show \d+ more$/ }));
    expect(document.querySelectorAll('th[scope="row"]')).toHaveLength(Math.min(400, total));
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'price' } });
    expect(document.querySelectorAll('th[scope="row"]')).toHaveLength(200);
  });

  it('shows Chain Mail with its three prices as printed when searching "chain"', () => {
    render(<PricesPage />);
    search('chain');
    const row = rowOf('Chain Mail');
    expect(within(row).getByText('75 gp')).toBeInTheDocument();
    expect(within(row).getByText('56 gp')).toBeInTheDocument();
    expect(within(row).getByText('113 gp')).toBeInTheDocument();
    expect(within(row).getByText('Limited stock')).toBeInTheDocument();
    expect(within(row).getByText('Rural')).toBeInTheDocument();
  });

  it('narrows by shop and shows that shop\'s Hard Sell and Selling Cap', () => {
    render(<PricesPage />);
    search('studded leather');
    const before = screen.getAllByRole('rowheader').length;
    expect(before).toBeGreaterThan(1);
    select('Shop', 'blacksmith-armory');
    expect(screen.getAllByRole('rowheader').length).toBeLessThan(before);
    const info = screen.getByTestId('shop-info');
    expect(info).toHaveTextContent('Hard Sell');
    expect(info).toHaveTextContent('1000 gp');
    expect(info).toHaveTextContent('Selling Cap');
  });

  it('shows all three tiers of Hard Sell and Selling Cap for a shop', () => {
    render(<PricesPage />);
    select('Shop', 'blacksmith-armory');
    const info = screen.getByTestId('shop-info');
    expect(info).toHaveTextContent('Normal');
    expect(info).toHaveTextContent('Cheap');
    expect(info).toHaveTextContent('Expensive');
  });

  it('filters by locale', () => {
    render(<PricesPage />);
    search('studded leather');
    select('Shop', 'blacksmith-armory');
    expect(screen.getAllByRole('rowheader')).toHaveLength(1);
    select('Locale', 'rural');
    expect(screen.queryByRole('rowheader')).not.toBeInTheDocument();
    expect(screen.getByText('No items match.')).toBeInTheDocument();
    select('Locale', 'premium');
    expect(screen.getAllByRole('rowheader')).toHaveLength(1);
  });

  it('shows one price column when a tier is chosen', () => {
    render(<PricesPage />);
    search('chain mail');
    expect(within(screen.getAllByRole('table')[0]).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Item', 'Normal', 'Cheap', 'Expensive', 'Availability', 'Copy']);
    select('Price tier', 'cheap');
    expect(within(screen.getAllByRole('table')[0]).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Item', 'Cheap', 'Availability', 'Copy']);
    const row = rowOf('Chain Mail');
    expect(within(row).getByText('56 gp')).toBeInTheDocument();
    expect(within(row).queryByText('75 gp')).not.toBeInTheDocument();
  });

  it('keeps only limited stock items with the checkbox', () => {
    render(<PricesPage />);
    search('studded leather');
    select('Shop', 'blacksmith-armory');
    expect(screen.getAllByRole('rowheader')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('Limited stock only'));
    expect(screen.getByText('No items match.')).toBeInTheDocument();
  });

  it('clears the filters', () => {
    render(<PricesPage />);
    search('zzzz');
    expect(screen.getByText('No items match.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Search items')).toHaveValue('');
    expect(screen.getByTestId('result-count')).toHaveTextContent('Showing the first 200 of');
  });

  it('names the three authors and labels the content as third-party, not official rules', () => {
    render(<PricesPage />);
    const attribution = screen.getByTestId('attribution');
    expect(attribution).toHaveTextContent('/u/jrobharing');
    expect(attribution).toHaveTextContent('/u/Inalisk');
    expect(attribution).toHaveTextContent('/u/Shinotama');
    expect(attribution).toHaveTextContent('not official D&D rules');
    expect(screen.getByText('Third-party price list, not official rules')).toBeInTheDocument();
  });

  it('lists the availability and Creature Parts reference tables', () => {
    render(<PricesPage />);
    for (const title of ['Spellcaster Availability', 'Gemstone Availability', 'Potion Availability', 'Creature Parts Values']) {
      expect(screen.getByText(title, { selector: 'summary' })).toBeInTheDocument();
    }
    const summary = screen.getByText('Gemstone Availability', { selector: 'summary' });
    fireEvent.click(summary);
    expect(within(summary.closest('details') as HTMLElement).getByText('Poor')).toBeInTheDocument();
  });

  it('shows a corrected price with a marker, the corrected value in sort order, and the printed value on hover and tap', () => {
    render(<PricesPage />);
    search('glamor large');
    const row = screen.getAllByRole('rowheader')[0].closest('tr') as HTMLElement;
    expect(within(row).getByText('280 gp')).toBeInTheDocument();
    expect(within(row).queryByText('2800 gp')).not.toBeInTheDocument();
    const marker = within(row).getByRole('button', { name: 'Corrected from source, printed 2800 gp' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.mouseEnter(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('The catalog prints "2800 gp"');
    fireEvent.mouseLeave(marker);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.click(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('shown as "280 gp"');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
  it('finds a corrected name by its printed spelling and shows the printed name in the marker', () => {
    render(<PricesPage />);
    search('shawn');
    const row = rowOf('Shawm');
    const marker = within(row).getByRole('button', { name: 'corrected from source' });
    fireEvent.click(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('The catalog prints the name "Shawn"');
  });
  it('sorts by the corrected copper value', () => {
    render(<PricesPage />);
    search('bound uncommon');
    select('Price tier', 'cheap');
    select('Sort by', 'price');
    // printed 14 sp (140 cp) is corrected to 14 gp (1400 cp), so it sorts after the 11 gp soft bound book
    const names = screen.getAllByRole('rowheader').map((h) => h.textContent);
    expect(names[0]).toContain('Soft Bound');
    expect(names[1]).toContain('Hard Bound');
    expect(within(rowOf('Hard Bound')).getByText('14 gp')).toBeInTheDocument();
  });
  it('shows a decided correction with the printed value in its marker, on hover, tap and keyboard focus', () => {
    render(<PricesPage />);
    search('bestial small');
    const row = screen.getAllByRole('rowheader')[0].closest('tr') as HTMLElement;
    expect(within(row).getByText('88 gp')).toBeInTheDocument();
    expect(within(row).queryByText('163 gp')).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'check source' })).not.toBeInTheDocument();
    const marker = within(row).getByRole('button', { name: 'Corrected from source, printed 163 gp' });
    fireEvent.mouseEnter(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('The catalog prints "163 gp"');
    fireEvent.mouseLeave(marker);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.click(marker);
    expect(screen.getByRole('tooltip')).toHaveTextContent('shown as "88 gp"');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.focus(marker);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });
  it('shows Stonecutting as a multiplier of the gem value with the printed 0.25 in its marker', () => {
    render(<PricesPage />);
    search('stonecutting');
    const row = screen.getAllByRole('rowheader')[0].closest('tr') as HTMLElement;
    expect(within(row).getByText('x0.25 of gem value')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Corrected from source, printed 0.25' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('The catalog prints "0.25"');
    expect(screen.getByRole('tooltip')).toHaveTextContent('multiplier of the gem value');
  });
  it('keeps the Arcane Shop Abacus visible with blank prices and a Not sold here note', () => {
    render(<PricesPage />);
    select('Shop', 'arcane-shop');
    search('abacus');
    const row = screen.getAllByRole('rowheader')[0].closest('tr') as HTMLElement;
    expect(row).toHaveTextContent('Not sold here');
    expect(within(row).getAllByText('-')).toHaveLength(3);
  });  it('shows no marker on an accepted item', () => {
    render(<PricesPage />);
    search('elephant');
    expect(screen.queryByRole('button', { name: 'check source' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Corrected from source/i })).not.toBeInTheDocument();
  });
  it('marks a corrected Hard Sell amount', () => {
    render(<PricesPage />);
    select('Shop', 'blacksmith-armory');
    const info = screen.getByTestId('shop-info');
    expect(info).toHaveTextContent('Expensive 1500 gp');
    fireEvent.click(within(info).getAllByRole('button', { name: 'Corrected from source, printed 1500' })[0]);
    expect(screen.getByRole('tooltip')).toHaveTextContent('"1500"');
  });  it('tells the DM that items with no locale marks are always shown', () => {
    render(<PricesPage />);
    expect(screen.getByTestId('locale-note')).toHaveTextContent('no locale marks are always shown');
  });
});
