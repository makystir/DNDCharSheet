import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { setRule } from '../../../logic/dm-rules';
import { addBastion } from '../../../logic/dm-bastion';
import type { DmData } from '../../../types/dm';
function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
function seed(build: (d: DmData) => DmData = (d) => d): void {
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(build(createCampaign(emptyDmData(), { id: 'c', name: 'Ember Throne', now: 1 }))));
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const navigation = () => within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' }));
const on = (d: DmData) => setRule(d, 'c', 'bastions', true, 2);
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});
describe('Bastions page (optional rule)', () => {
  it('is not in the navigation while the rule is off, and the page explains how to turn it on', () => {
    seed();
    render(<Routed initial="bastion" />);
    expect(navigation().queryByRole('button', { name: /Bastions/ })).not.toBeInTheDocument();
    expect(screen.getByText(/off for this campaign/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Bastion' })).not.toBeInTheDocument();
  });
  it('is in the navigation while the rule is on', () => {
    seed(on);
    render(<Routed initial="campaign" />);
    expect(navigation().getByRole('button', { name: /Bastions/ })).toBeInTheDocument();
  });
  it('adds a Bastion, rolls an event and records the turn', () => {
    seed(on);
    // 0 makes every die roll its lowest face: 1d100 = 1 (All Is Well) and a 1 on its 1d8 table.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<Routed initial="bastion" />);
    fireEvent.change(screen.getByLabelText('New Bastion name'), { target: { value: 'Raven Keep' } });
    fireEvent.change(screen.getByLabelText("Character's name"), { target: { value: 'Aria' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Bastion' }));
    expect(stored().campaigns[0].ext?.bastions?.[0]).toMatchObject({ name: 'Raven Keep', ownerName: 'Aria', defenders: 0 });
    expect(screen.getByTestId('bastion-card')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll Bastion event (1d100)' }));
    const eventBox = screen.getByTestId('bastion-event');
    expect(within(eventBox).getByText('1d100 = 1: All Is Well')).toBeInTheDocument();
    expect(within(eventBox).getByText(/Accident reports are way down/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Record this turn' }));
    const bastion = stored().campaigns[0].ext?.bastions?.[0];
    expect(bastion?.log).toHaveLength(1);
    expect(bastion?.log[0]).toMatchObject({ maintain: true, day: 0, event: { roll: 1, name: 'All Is Well' } });
    expect(bastion?.lastTurnDay).toBe(0);
  });
  it('adds a special facility from the book and shows its printed details and the allowance tooltip text', () => {
    seed((d) => addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }));
    render(<Routed initial="bastion" />);
    fireEvent.change(screen.getByLabelText('Keep special facility to add'), { target: { value: 'pub' } });
    expect(screen.getByTestId('catalog-detail')).toHaveTextContent('Space: Roomy. Hirelings: 1. Order: Research.');
    // The Pub is level 13, so a level 5 owner cannot choose it.
    expect(screen.getByRole('option', { name: /Pub \(level 13/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Keep special facility to add'), { target: { value: 'library' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    expect(stored().campaigns[0].ext?.bastions?.[0].facilities[0]).toMatchObject({ name: 'Library', catalogId: 'library', kind: 'special', space: 'roomy' });
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
  });
  it('adds a basic facility', () => {
    seed((d) => addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }));
    render(<Routed initial="bastion" />);
    fireEvent.change(screen.getByLabelText('Keep basic facility to add'), { target: { value: 'Kitchen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add basic facility' }));
    expect(stored().campaigns[0].ext?.bastions?.[0].facilities[0]).toMatchObject({ name: 'Kitchen', kind: 'basic', space: 'cramped' });
  });
  it('records a turn of orders to a facility', () => {
    seed((d) => addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }));
    render(<Routed initial="bastion" />);
    fireEvent.change(screen.getByLabelText('Keep special facility to add'), { target: { value: 'smithy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    fireEvent.click(screen.getByLabelText('Orders to special facilities'));
    expect(screen.getByRole('button', { name: 'Record this turn' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Smithy order'), { target: { value: 'craft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record this turn' }));
    const log = stored().campaigns[0].ext?.bastions?.[0].log ?? [];
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ maintain: false, orders: [{ facilityName: 'Smithy', order: 'craft' }] });
    expect(log[0]).not.toHaveProperty('event');
  });
  it('advances the clock 7 days for a Bastion turn and restarts the countdown', () => {
    seed((d) => addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }));
    render(<Routed initial="bastion" />);
    fireEvent.click(screen.getByRole('button', { name: 'Advance 7 days for a Bastion turn' }));
    expect(stored().campaigns[0].ext?.clock).toMatchObject({ day: 7, lastBastionTurnDay: 7 });
    expect(within(screen.getByTestId('bastion-clock')).getByText(/Next Bastion turn in/)).toBeInTheDocument();
  });
  it('removes a Bastion with an Undo', () => {
    seed((d) => addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }));
    render(<Routed initial="bastion" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove this Bastion' }));
    expect(stored().campaigns[0].ext?.bastions ?? []).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(stored().campaigns[0].ext?.bastions).toHaveLength(1);
  });
  it('keeps the Bastion data when the rule is turned off', () => {
    seed((d) => setRule(addBastion(on(d), 'c', { id: 'b1', name: 'Keep', ownerName: 'Aria', now: 3 }), 'c', 'bastions', false, 4));
    render(<Routed initial="bastion" />);
    expect(screen.getByText(/off for this campaign/)).toBeInTheDocument();
    expect(stored().campaigns[0].ext?.bastions).toHaveLength(1);
  });
});
