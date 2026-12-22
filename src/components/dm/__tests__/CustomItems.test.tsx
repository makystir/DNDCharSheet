import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmData } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { decodeCustomItemCode } from '../../../logic/dm-custom-codes';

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
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe('Treasure custom items', () => {
  it('designs an item, makes a CITEM- code that decodes to it, records it, and undoes a delete', async () => {
    render(<Routed initial="treasure" />);
    fireEvent.click(screen.getByRole('tab', { name: 'More' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Custom items' }));
    fireEvent.click(screen.getByRole('button', { name: 'New custom item' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save item' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give the item a name.');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ember Charm' } });
    fireEvent.change(screen.getByLabelText('Rarity'), { target: { value: 'rare' } });
    fireEvent.change(screen.getByLabelText('Charges'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'It is warm.' } });
    expect(screen.getByText(/11 of 1500 characters/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save item' }));
    expect(stored().customItems?.[0]).toMatchObject({ name: 'Ember Charm', rarity: 'rare', charges: 3, description: 'It is warm.' });

    fireEvent.click(screen.getByRole('button', { name: 'Create code for Ember Charm' }));
    const box = await screen.findByLabelText('Custom item code for Ember Charm');
    const decoded = await decodeCustomItemCode((box as HTMLTextAreaElement).value);
    expect(decoded.ok && decoded.item.name).toBe('Ember Charm');
    expect(stored().campaigns[0].ext?.itemLedger?.[0]).toMatchObject({ itemName: 'Ember Charm', rarity: 'rare', via: 'custom' });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Ember Charm' }));
    expect(stored().customItems ?? []).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored().customItems).toHaveLength(1);
  });
});
