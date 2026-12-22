import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState } from 'react';
import { SheetReadyCard } from '../SheetReadyCard';
import { DmWelcomeCard } from '../../dm/DmWelcomeCard';
import { DmShell } from '../../dm/DmShell';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { WelcomeScreen } from '../../creation/WelcomeScreen';
import type { DmPage } from '../../../logic/dm-mode';
import {
  DM_WELCOME_DISMISSED_KEY,
  SHEET_READY_DISMISSED_KEY,
  dismissDmWelcome,
  dismissSheetReady,
  isDmWelcomeDismissed,
  isSheetReadyDismissed,
} from '../../../logic/orientation';
import { DATA_BACKUP_HASH } from '../../../logic/data-backup';

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

describe('orientation dismissals', () => {
  it('start undismissed and are stored per device under their own keys', () => {
    expect(isSheetReadyDismissed()).toBe(false);
    expect(isDmWelcomeDismissed()).toBe(false);
    dismissSheetReady();
    expect(localStorage.getItem(SHEET_READY_DISMISSED_KEY)).toBe('dismissed');
    expect(isSheetReadyDismissed()).toBe(true);
    expect(isDmWelcomeDismissed()).toBe(false);
    dismissDmWelcome();
    expect(localStorage.getItem(DM_WELCOME_DISMISSED_KEY)).toBe('dismissed');
    expect(isDmWelcomeDismissed()).toBe(true);
  });
});

describe('Your sheet is ready card', () => {
  it('shows three pointers: Quick tools, To do and Settings and backup', () => {
    render(<SheetReadyCard onDismiss={() => {}} />);
    const card = screen.getByRole('region', { name: 'Your sheet is ready' });
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Quick tools');
    expect(items[1]).toHaveTextContent('To do');
    expect(items[2]).toHaveTextContent('Settings, Data & Backup');
  });

  it('links to Data & Backup', () => {
    render(<SheetReadyCard onDismiss={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Data & Backup' }));
    expect(window.location.hash).toBe(DATA_BACKUP_HASH);
  });

  it('calls onDismiss from Got it', () => {
    const onDismiss = vi.fn();
    render(<SheetReadyCard onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Welcome to the DM side card', () => {
  it('shows three pointers and opens Campaign and DM Settings', () => {
    const onOpenCampaign = vi.fn();
    const onOpenSettings = vi.fn();
    render(<DmWelcomeCard onOpenCampaign={onOpenCampaign} onOpenSettings={onOpenSettings} onDismiss={() => {}} />);
    const card = screen.getByRole('region', { name: 'Welcome to the DM side' });
    expect(within(card).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Open Campaign' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open DM Settings' }));
    expect(onOpenCampaign).toHaveBeenCalled();
    expect(onOpenSettings).toHaveBeenCalled();
  });
});

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

describe('DM shell welcome card', () => {
  it('shows once, then stays gone after Got it and on the next visit', () => {
    const first = render(<Routed initial="campaign" />);
    expect(screen.getByRole('region', { name: 'Welcome to the DM side' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('region', { name: 'Welcome to the DM side' })).toBeNull();
    expect(isDmWelcomeDismissed()).toBe(true);
    first.unmount();
    render(<Routed initial="campaign" />);
    expect(screen.queryByRole('region', { name: 'Welcome to the DM side' })).toBeNull();
  });

  it('does not show when already dismissed on this device', () => {
    dismissDmWelcome();
    render(<Routed initial="party" />);
    expect(screen.queryByRole('region', { name: 'Welcome to the DM side' })).toBeNull();
  });
});

describe('Welcome screen Dungeon Master link', () => {
  it('is a text link below the player choices that still switches to DM mode', () => {
    const onDungeonMaster = vi.fn();
    render(<WelcomeScreen onCharacterReady={() => {}} onDungeonMaster={onDungeonMaster} />);
    const link = screen.getByRole('button', { name: /I'm a Dungeon Master/ });
    expect(link.className).toMatch(/textLink/);
    expect(link.className).not.toMatch(/secondaryBtn|primaryBtn/);
    fireEvent.click(link);
    expect(onDungeonMaster).toHaveBeenCalled();
  });
});
