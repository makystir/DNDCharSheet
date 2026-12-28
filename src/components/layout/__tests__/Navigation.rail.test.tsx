import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Navigation } from '../Navigation';
import { CommandPaletteProvider } from '../../command-palette/CommandPaletteContext';
import { AssistantProvider } from '../../assistant/AssistantContext';
import { createCharacter } from '../../../storage/character-store';

/** G5 (audit I-12, owner decision D-3): a tablet in portrait gets the 56 px icon rail by default. */
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function mockWidth(width: number, portrait = true) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => {
    // Each comma-separated alternative must have every one of its parts true (max-width and orientation only).
    const matches = query.split(',').some((alt) =>
      alt.split(' and ').every((part) => {
        const max = /max-width:\s*(\d+)px/.exec(part);
        if (max) return width <= Number(max[1]);
        if (part.includes('orientation: portrait')) return portrait;
        return false;
      }),
    );
    return {
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

function renderNav() {
  return render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
      <AssistantProvider>
        <Navigation activePage="combat" onPageChange={vi.fn()} character={createCharacter('Tester')} />
      </AssistantProvider>
    </CommandPaletteProvider>,
  );
}

const sidebarCollapsed = () => screen.getByRole('navigation', { name: 'Main navigation' }).className.includes('sidebarCollapsed');

describe('Navigation icon rail at tablet widths', () => {
  it('collapses to the rail at 820 px when the player never chose', () => {
    mockWidth(820);
    renderNav();
    expect(sidebarCollapsed()).toBe(true);
    // Icon-only: the name stays on the button for assistive tech and as a tooltip.
    const combat = screen.getByRole('button', { name: 'Combat' });
    expect(combat).toHaveAttribute('title', 'Combat');
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('keeps the full sidebar on a landscape tablet at 1024 px', () => {
    mockWidth(1024, false);
    renderNav();
    expect(sidebarCollapsed()).toBe(false);
  });

  it('collapses a 1024 px tablet held in portrait', () => {
    mockWidth(1024, true);
    renderNav();
    expect(sidebarCollapsed()).toBe(true);
  });

  it('collapses a narrow landscape window of 880 px', () => {
    mockWidth(880, false);
    renderNav();
    expect(sidebarCollapsed()).toBe(true);
  });

  it('keeps the full sidebar above 1024 px', () => {
    mockWidth(1366);
    renderNav();
    expect(sidebarCollapsed()).toBe(false);
  });

  it('lets a saved choice to stay expanded win at 820 px', () => {
    localStorage.setItem('nav-collapsed', 'false');
    mockWidth(820);
    renderNav();
    expect(sidebarCollapsed()).toBe(false);
  });

  it('lets a saved choice to collapse win on a wide screen', () => {
    localStorage.setItem('nav-collapsed', 'true');
    mockWidth(1366);
    renderNav();
    expect(sidebarCollapsed()).toBe(true);
  });

  it('saves the choice when the toggle is used at 820 px', () => {
    mockWidth(820);
    renderNav();
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(localStorage.getItem('nav-collapsed')).toBe('false');
    expect(sidebarCollapsed()).toBe(false);
  });

  it('leaves the phone bar unchanged at 390 px', () => {
    mockWidth(390);
    renderNav();
    expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull();
    expect(screen.getByTestId('nav-pinned')).toBeInTheDocument();
  });
});
