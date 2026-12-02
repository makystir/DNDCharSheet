import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import type { DmData } from '../../../types/dm';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { setRule } from '../../../logic/dm-rules';
import { usableCreatures } from '../../../logic/dm-encounter';
import { sidekickEligibility } from '../../../logic/sidekick';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;
function seed(on: boolean) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  if (on) d = setRule(setRule(d, 'c', 'sidekicks', true, 1), 'c', 'patrons', true, 1);
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}
beforeEach(() => localStorage.clear());

const openAdd = () => {
  fireEvent.change(screen.getByLabelText('New encounter name'), { target: { value: 'Ambush' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create encounter' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add combatants' }));
};

describe('Sidekicks and group patrons (optional rules)', () => {
  it('are hidden while the rules are off', () => {
    seed(false);
    const { unmount } = render(<Routed initial="encounter" />);
    openAdd();
    expect(screen.queryByRole('tab', { name: 'Sidekick' })).toBeNull();
    unmount();
    render(<Routed initial="reference" />);
    expect(screen.queryByRole('tab', { name: 'Group patrons' })).toBeNull();
  });
  it('adds a sidekick combatant when the rule is on', () => {
    seed(true);
    render(<Routed initial="encounter" />);
    openAdd();
    fireEvent.click(screen.getByRole('tab', { name: 'Sidekick' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a creature');
    const cr = usableCreatures().find((c) => sidekickEligibility(c, 'warrior').eligible)!;
    fireEvent.change(screen.getByLabelText('Creature'), { target: { value: cr.id } });
    fireEvent.change(screen.getByLabelText('Hit Point maximum'), { target: { value: '21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    const c = stored().campaigns[0].encounters[0].combatants[0];
    expect(c).toMatchObject({ name: `${cr.name}, Warrior 1`, diesLikeCharacter: true });
    expect(c.hp.max).toBe(21);
  });
  it('shows the patrons on the Reference page when the rule is on', () => {
    seed(true);
    render(<Routed initial="reference" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Group patrons' }));
    expect(screen.getByRole('heading', { name: 'Guild' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll a Guild quest' }));
    expect(screen.getByTestId('patron-roll-guild').textContent).toMatch(/^[1-6]: /);
  });
});
