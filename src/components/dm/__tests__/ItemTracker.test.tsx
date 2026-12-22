import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmData } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 })));
});

describe('Treasure item tracker', () => {
  it('records an item, counts it on the tracker, and undoes a removal', () => {
    render(<Routed initial="treasure" />);
    fireEvent.click(screen.getByRole('tab', { name: 'More' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Item tracker' }));
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'Cloak of Protection' } });
    fireEvent.change(screen.getAllByLabelText('Rarity')[0], { target: { value: 'uncommon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(stored().campaigns[0].ext?.itemLedger?.[0]).toMatchObject({ itemName: 'Cloak of Protection', rarity: 'uncommon', tier: 1, via: 'manual' });
    const row = within(screen.getByTestId('item-tracker')).getByRole('row', { name: /1-4/ });
    expect(row).toHaveTextContent('1 of 4');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Cloak of Protection from the ledger' }));
    expect(stored().campaigns[0].ext?.itemLedger ?? []).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored().campaigns[0].ext?.itemLedger).toHaveLength(1);
  });
  it('adds a wish and marks it found', () => {
    render(<Routed initial="treasure" />);
    fireEvent.click(screen.getByRole('tab', { name: 'More' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Item tracker' }));
    fireEvent.change(screen.getByLabelText('Wished-for item'), { target: { value: 'Bag of Holding' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add wish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark Bag of Holding as found' }));
    const ext = stored().campaigns[0].ext;
    expect(ext?.wishList?.[0].got).toBe(true);
    expect(ext?.itemLedger?.[0].itemName).toBe('Bag of Holding');
  });
});

describe('Reference magic items and crafting', () => {
  it('searches items and shows the value with a breakdown', () => {
    render(<Routed initial="reference" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Magic item lookup' }));
    fireEvent.change(screen.getByLabelText('Search magic items'), { target: { value: 'Bag of Holding' } });
    expect(screen.getByRole('heading', { name: 'Bag of Holding' })).toBeInTheDocument();
    expect(screen.getAllByText('400 GP').length).toBeGreaterThan(0);
  });
  it('estimates crafting time and cost', () => {
    render(<Routed initial="reference" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Item values and crafting' }));
    fireEvent.change(screen.getByLabelText('Item rarity'), { target: { value: 'rare' } });
    fireEvent.change(screen.getByLabelText('Characters working on it'), { target: { value: '2' } });
    const result = screen.getByTestId('crafting-result');
    expect(result).toHaveTextContent('25 days');
    expect(result).toHaveTextContent('2,000 GP');
  });
});
