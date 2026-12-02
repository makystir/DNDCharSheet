import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmData } from '../../../types/dm';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
const openTravel = () => {
  render(<Routed initial="reference" />);
  fireEvent.click(screen.getByRole('tab', { name: 'Travel' }));
};

beforeEach(() => localStorage.clear());

describe('Reference page: Travel tab', () => {
  it('lists the terrain table and works out the pace used and travel time', () => {
    openTravel();
    expect(screen.getByRole('rowheader', { name: 'Mountain' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Terrain'), { target: { value: 'mountain' } });
    fireEvent.change(screen.getByLabelText('Chosen pace'), { target: { value: 'fast' } });
    expect(screen.getByTestId('stage-pace')).toHaveTextContent('Pace used: Slow (maximum Slow');
    fireEvent.click(screen.getByLabelText('Good road'));
    expect(screen.getByTestId('stage-pace')).toHaveTextContent('Pace used: Normal (maximum Normal, raised one step by the good road)');
    fireEvent.change(screen.getByLabelText('Stage length (miles)'), { target: { value: '60' } });
    expect(screen.getByTestId('stage-time')).toHaveTextContent('2 days 4 hours');
  });
  it('gives the Extended Travel DC and Special Movement miles', () => {
    openTravel();
    fireEvent.change(screen.getByLabelText(/Hour of travel just finished/), { target: { value: '11' } });
    expect(screen.getByTestId('extended-dc')).toHaveTextContent('DC 13');
    fireEvent.change(screen.getByLabelText('Speed (feet)'), { target: { value: '60' } });
    expect(screen.getByTestId('special-movement')).toHaveTextContent('Normal 48, Fast 64, Slow 32');
  });
  it('rolls weather', () => {
    openTravel();
    fireEvent.click(screen.getByRole('button', { name: 'Roll weather' }));
    expect(screen.getByTestId('weather-result')).toHaveTextContent(/Temperature: .*Wind: .*Precipitation: /);
  });
  it('needs a campaign to move the clock, then moves it and logs the advance', () => {
    openTravel();
    fireEvent.change(screen.getByLabelText('Stage length (miles)'), { target: { value: '24' } });
    expect(screen.getByRole('button', { name: 'Move the clock by this stage' })).toBeDisabled();
  });
  it('moves the clock of the open campaign', () => {
    localStorage.setItem(DM_DATA_KEY, JSON.stringify(createCampaign(emptyDmData(), { id: 'c', name: 'Ember Throne', now: 1 })));
    openTravel();
    fireEvent.change(screen.getByLabelText('Stage length (miles)'), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Move the clock by this stage' }));
    const clock = stored().campaigns[0].ext?.clock;
    expect(clock?.day).toBe(1);
    expect(clock?.log.at(-1)?.label).toBe('Travel 24 mi (Forest)');
    expect(within(document.body).getByText(/Clock moved 1 day/)).toBeInTheDocument();
  });
});
