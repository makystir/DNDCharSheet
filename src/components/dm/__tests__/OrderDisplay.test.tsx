import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, addManualMember, DEFAULT_MANUAL_STATS, emptyDmData } from '../../../logic/dm-campaign';
import { decodeHandoutCode } from '../../../logic/dm-handouts';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('dnd-collapse-dm-campaign-setup', 'true');
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  d = addManualMember(d, 'c', { id: 'm1', name: 'Borin', stats: { ...DEFAULT_MANUAL_STATS, ac: 18, hpMax: 30, hpCurrent: 30 }, now: 1 });
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe('Table display', () => {
  it('shows names, turn and round only, leaves out a hidden combatant, and closes', () => {
    render(<Routed initial="encounter" />);
    fireEvent.change(screen.getByLabelText('New encounter name'), { target: { value: 'Ambush' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create encounter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add combatants' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Custom' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ogre' } });
    fireEvent.change(screen.getByLabelText('Hit Points'), { target: { value: '59' } });
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to encounter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add whole party' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Initiative for monsters' }));
    fireEvent.change(screen.getByLabelText('Initiative for Borin'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start combat' }));

    // Hide Ogre 2 from the table display (in its More panel).
    const ogre2 = screen.getAllByTestId('combatant-card').find((c) => within(c).queryByText('Ogre 2'))!;
    fireEvent.click(within(ogre2).getByRole('button', { name: 'Show more for Ogre 2' }));
    fireEvent.click(within(ogre2).getByLabelText(/Hide from the table display/));

    fireEvent.click(screen.getByRole('button', { name: 'Show to table' }));
    const dialog = screen.getByRole('dialog', { name: 'Initiative order for the table' });
    const list = within(dialog).getByTestId('order-display');
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['BorinNow', 'Ogre 1Next']);
    expect(dialog).toHaveTextContent('Round 1');
    expect(dialog.textContent).not.toMatch(/59|30|18|HP|AC/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next turn' }));
    expect(within(list).getAllByRole('listitem')[1].textContent).toBe('Ogre 1Now');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Initiative order for the table' })).toBeNull();
  });
});

describe('Handouts', () => {
  it('writes a handout and makes a HAND- code for it', async () => {
    render(<Routed initial="campaign" />);
    fireEvent.click(screen.getByRole('button', { name: 'New handout' }));
    fireEvent.change(screen.getByLabelText('Handout title'), { target: { value: 'Torn letter' } });
    fireEvent.change(screen.getByLabelText('Handout text'), { target: { value: 'Beware the mill.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save handout' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create code for Torn letter' }));
    });
    const box = (await screen.findByLabelText('Handout code for Torn letter')) as HTMLTextAreaElement;
    expect(await decodeHandoutCode(box.value)).toEqual({ ok: true, handout: { title: 'Torn letter', text: 'Beware the mill.' } });
  });
});
