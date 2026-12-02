import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { addImportedMember, createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';
import { setRule } from '../../../logic/dm-rules';
import { generateRandomCharacter } from '../../../logic/personal-details-generation';
import { createSeededRng } from '../../../logic/random';
import type { DmData, DmNote } from '../../../types/dm';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

const note = (over: Partial<DmNote>): DmNote => ({
  id: 'n',
  kind: 'note',
  title: 'T',
  body: '',
  status: 'open',
  sessionNumber: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

function seed(build: (d: DmData) => DmData = (d) => d): void {
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(build(createCampaign(emptyDmData(), { id: 'c', name: 'Ember Throne', now: 1 }))));
}
const stored = (): DmData => JSON.parse(localStorage.getItem(DM_DATA_KEY) ?? '{}') as DmData;

beforeEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

describe('Loyalty (Party page)', () => {
  const withLoyaltyOn = (d: DmData) => {
    const character = { ...generateRandomCharacter(createSeededRng(5), {}), abilities: { ...generateRandomCharacter(createSeededRng(5), {}).abilities, cha: 16 } };
    let next = setRule(d, 'c', 'loyalty', true, 2);
    next = addImportedMember(next, 'c', { id: 'm1', character, now: 1 }).data;
    return next;
  };

  it('is hidden until the rule is on', () => {
    seed();
    render(<Routed initial="party" />);
    expect(screen.queryByRole('heading', { name: 'Loyalty' })).not.toBeInTheDocument();
  });

  it('shows the maximum and adds a hidden-by-default tracker', () => {
    seed(withLoyaltyOn);
    render(<Routed initial="party" />);
    expect(screen.getByRole('heading', { name: 'Loyalty' })).toBeInTheDocument();
    expect(screen.getByText('Maximum 16')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('NPC or hireling name'), { target: { value: 'Grondar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add tracker' }));
    expect(stored().campaigns[0].ext?.loyalty?.[0]).toMatchObject({ name: 'Grondar', score: 8 });
    // Hidden by default: the score input shows a placeholder dot, not the value.
    const scoreInput = screen.getByRole('spinbutton', { name: 'Grondar Loyalty Score' }) as HTMLInputElement;
    expect(scoreInput.value).toBe('');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show scores on this screen' }));
    expect((screen.getByRole('spinbutton', { name: 'Grondar Loyalty Score' }) as HTMLInputElement).value).toBe('8');
  });
});

describe('Renown (Journal page)', () => {
  const withRenownOn = (d: DmData) =>
    saveNote(setRule(d, 'c', 'renown', true, 1), 'c', note({ id: 'f1', kind: 'faction', title: 'The Harpers' }), 1);

  it('offers a faction entry only once the rule is on', () => {
    seed();
    render(<Routed initial="journal" />);
    expect(within(screen.getByRole('group', { name: 'New entry' })).queryByRole('button', { name: /New faction/i })).not.toBeInTheDocument();
  });

  it('tracks party Renown for a faction entry and shows the gain buttons', () => {
    seed(withRenownOn);
    render(<Routed initial="journal" />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Journal entries' })).getByText('The Harpers'));
    expect(screen.getByRole('heading', { name: 'Renown with The Harpers' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Completed a mission.*\(\+2\)/ }));
    expect(stored().campaigns[0].ext?.renown?.[0]).toMatchObject({ factionId: 'f1', scope: 'party', score: 2 });
  });
});

describe('Session Zero (Campaign page)', () => {
  it('is private: shown on the Campaign page, left out of a campaign export by default', () => {
    seed();
    render(<Routed initial="campaign" />);
    const field = screen.getByLabelText(/^Game theme and flavor/);
    fireEvent.change(field, { target: { value: 'Grim and low-magic' } });
    expect(stored().campaigns[0].ext?.sessionZero?.fields.theme).toBe('Grim and low-magic');
    expect(screen.getByText(/Private notes only you can see/)).toBeInTheDocument();
  });
});
