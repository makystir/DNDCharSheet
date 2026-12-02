import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { AccessibleTabs } from '../../shared/AccessibleTabs';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { saveNote } from '../../../logic/dm-journal';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}
function seed(withNote = false) {
  let d = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  if (withNote) {
    d = saveNote(d, 'c', { id: 'n1', kind: 'note', title: 'Old map', body: 'x', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1 }, 1);
  }
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(d));
}
/** Make matchMedia answer per query: `matches(query)` decides. */
const mockMedia = (matches: (q: string) => boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q) => ({ matches: matches(q), media: q, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
  );

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function Harness() {
  const [v, setV] = useState<'a' | 'b' | 'c'>('a');
  return (
    <>
      <AccessibleTabs
        ariaLabel="Letters"
        idBase="t"
        groups={[{ tabs: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }] }]}
        value={v}
        onChange={setV}
      />
      <div role="tabpanel" id={`t-panel-${v}`} aria-labelledby={`t-tab-${v}`}>
        panel {v}
      </div>
    </>
  );
}

describe('AccessibleTabs', () => {
  it('puts only the selected tab in the tab order and links it to its panel', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    expect(tabs[0].getAttribute('aria-controls')).toBe('t-panel-a');
    expect(tabs[1].getAttribute('aria-controls')).toBeNull();
    expect(screen.getByRole('tabpanel', { name: 'A' })).toBeTruthy();
  });
  it('moves and selects with the arrow, Home and End keys, wrapping at the ends', () => {
    render(<Harness />);
    const sel = () => screen.getByRole('tab', { selected: true });
    fireEvent.keyDown(sel(), { key: 'ArrowRight' });
    expect(sel().textContent).toBe('B');
    expect(document.activeElement).toBe(sel());
    fireEvent.keyDown(sel(), { key: 'End' });
    expect(sel().textContent).toBe('C');
    fireEvent.keyDown(sel(), { key: 'ArrowRight' });
    expect(sel().textContent).toBe('A');
    fireEvent.keyDown(sel(), { key: 'ArrowLeft' });
    expect(sel().textContent).toBe('C');
    fireEvent.keyDown(sel(), { key: 'Home' });
    expect(sel().textContent).toBe('A');
    expect(screen.getByRole('tabpanel').textContent).toContain('panel a');
  });
});

describe('the five DM tablists use it', () => {
  it('Generators tabs are keyboard operable and the content is a labelled tabpanel', () => {
    seed();
    mockMedia(() => false);
    render(<Routed initial="generators" />);
    const first = screen.getByRole('tab', { selected: true });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    const now = screen.getByRole('tab', { selected: true });
    expect(now).not.toBe(first);
    expect(now.getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(now.id);
  });
  it('Treasure and Party XP tabs have roving tabindex and a tabpanel', () => {
    seed();
    for (const page of ['treasure', 'xp'] as const) {
      const { unmount } = render(<Routed initial={page} />);
      const tabs = screen.getAllByRole('tab');
      expect(tabs.filter((t) => t.getAttribute('tabindex') === '0')).toHaveLength(1);
      expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(screen.getByRole('tab', { selected: true }).id);
      unmount();
    }
  });
});

describe('Prices search focus', () => {
  // The page container moves focus to <main> after a route change, so watch for the focus() call itself.
  const searchFocused = (hover: boolean) => {
    seed();
    mockMedia((q) => hover && q.includes('hover: hover'));
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const r = render(<Routed initial="prices" />);
    const hit = focus.mock.contexts.includes(screen.getByRole('searchbox'));
    r.unmount();
    return hit;
  };
  it('asks for focus on load only where the device can hover', () => {
    expect(searchFocused(true)).toBe(true);
    expect(searchFocused(false)).toBe(false);
  });
});
describe('Journal on a narrow screen', () => {
  it('scrolls the entry into view when one is picked, and not on a wide screen', () => {
    seed(true);
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    mockMedia(() => false);
    const wide = render(<Routed initial="journal" />);
    fireEvent.click(screen.getByRole('button', { name: /Old map/ }));
    expect(scroll).not.toHaveBeenCalled();
    wide.unmount();
    mockMedia((q) => q.includes('max-width'));
    render(<Routed initial="journal" />);
    fireEvent.click(screen.getByRole('button', { name: /Old map/ }));
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});

describe('Backup reminder placement', () => {
  it('sits in the same column as the page, not as a separate fixed bar over it', () => {
    seed();
    render(<Routed initial="campaign" />);
    const nudge = screen.getByTestId('dm-backup-nudge');
    expect(nudge.parentElement?.contains(document.getElementById('main-content'))).toBe(true);
    expect(nudge.parentElement).not.toBe(screen.getByTestId('dm-shell'));
  });
});
