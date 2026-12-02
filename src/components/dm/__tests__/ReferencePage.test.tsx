import { describe, it, expect, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import type { DmPage } from '../../../logic/dm-mode';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

beforeEach(() => localStorage.clear());

describe('Reference page', () => {
  it('opens from the navigation and with the F key', () => {
    render(<Routed initial="party" />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Dungeon Master navigation' })).getByRole('button', { name: /Reference/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Reference' })).toBeInTheDocument();
  });
  it('opens with the F key', () => {
    render(<Routed initial="party" />);
    fireEvent.keyDown(window, { key: 'f' });
    expect(screen.getByRole('heading', { level: 1, name: 'Reference' })).toBeInTheDocument();
  });
  it('lists the 12 hazards, searches them, and switches to the 8 traps', () => {
    render(<Routed initial="reference" />);
    expect(screen.getByText('12 shown.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search hazards'), { target: { value: 'mold' } });
    expect(screen.getByRole('heading', { name: 'Brown Mold' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Webs' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Traps' }));
    expect(screen.getByText('8 shown.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spiked Pit' })).toBeInTheDocument();
    expect(screen.getByText('Building a Trap (DMG 2024, "Building Your Own Traps")')).toBeInTheDocument();
  });
  it('disables the add buttons without a campaign', () => {
    render(<Routed initial="reference" />);
    expect(screen.getByRole('button', { name: 'Add Webs to encounter' })).toBeDisabled();
  });
});
