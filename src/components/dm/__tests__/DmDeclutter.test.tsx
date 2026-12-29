/**
 * Group 4 of the app declutter: the Campaign page (three cards and a Campaign setup fold), the Reference categories
 * and the Treasure tabs with a More tab. Old tab ids keep resolving; only the way they are offered changed.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { setRule } from '../../../logic/dm-rules';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const seed = (patrons = false) => {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  if (patrons) d = setRule(d, 'c', 'patrons', true, 2);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
};
beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe('DM Campaign page', () => {
  it('shows three cards and a Campaign setup fold that is closed by default', () => {
    seed();
    render(<Routed initial="campaign" />);
    for (const name of ['Prep dashboard', 'Current campaign', 'Campaigns']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    const toggle = screen.getByRole('button', { name: 'Campaign setup' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const setup = screen.getByTestId('campaign-setup');
    for (const name of ['Optional rules', 'Calendar (optional)', 'Session Zero', 'Handouts']) {
      expect(within(setup).getByRole('heading', { name })).toBeInTheDocument();
    }
  });
  it('keeps the campaign clock inside the Current campaign card', () => {
    seed();
    render(<Routed initial="campaign" />);
    expect(within(screen.getByTestId('campaign-clock')).getByRole('button', { name: '+1 hour' })).toBeInTheDocument();
  });
});

describe('DM Reference categories', () => {
  it('offers the shelves in three captioned categories and keeps every tab', () => {
    seed();
    render(<Routed initial="reference" />);
    for (const caption of ['Dangers', 'Journeys and the mind', 'Items and patrons']) {
      expect(screen.getByText(caption)).toBeInTheDocument();
    }
    const tabs = within(screen.getByRole('tablist', { name: 'Reference shelf' })).getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Hazards', 'Traps', 'Poisons', 'Contagions', 'Environment', 'Fear and stress', 'Travel', 'Magic item lookup', 'Item values and crafting']);
  });
  it('adds Group patrons only while its rule is on', () => {
    seed(true);
    render(<Routed initial="reference" />);
    expect(screen.getByRole('tab', { name: 'Group patrons' })).toBeInTheDocument();
  });
});

describe('DM Treasure tabs', () => {
  it('shows three tabs and More, and More opens the six other tools', () => {
    seed();
    render(<Routed initial="treasure" />);
    const main = within(screen.getByRole('tablist', { name: 'Kind of treasure' })).getAllByRole('tab').map((t) => t.textContent);
    expect(main).toEqual(['Individual', 'Hoard', 'Quest reward', 'More']);
    fireEvent.click(screen.getByRole('tab', { name: 'More' }));
    const more = within(screen.getByRole('tablist', { name: 'More treasure tools' })).getAllByRole('tab').map((t) => t.textContent);
    expect(more).toEqual(['Roll magic items', 'Gems and art', 'Coin and gear codes', 'Custom items', 'Item tracker', 'Reference']);
    expect(screen.getByRole('tab', { name: 'More' })).toHaveAttribute('aria-selected', 'true');
  });
  it('names the Treasure and Reference magic item tabs differently', () => {
    seed();
    render(<Routed initial="treasure" />);
    fireEvent.click(screen.getByRole('tab', { name: 'More' }));
    expect(screen.getByRole('tab', { name: 'Roll magic items' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Magic item lookup' })).toBeNull();
  });
});