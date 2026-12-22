import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { Navigation } from '../Navigation';
import { CommandPaletteProvider } from '../../command-palette/CommandPaletteContext';
import { AssistantProvider } from '../../assistant/AssistantContext';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const css = readFileSync(join(__dirname, '..', 'Navigation.module.css'), 'utf8');

function renderNav(owed = 3) {
  return render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
      <AssistantProvider>
        <Navigation
          activePage="character"
          onPageChange={vi.fn()}
          assistantCount={4}
          assistantOwedBreakdown={{ total: owed, components: [{ label: 'Required', value: owed }] }}
        />
      </AssistantProvider>
    </CommandPaletteProvider>,
  );
}

/** Group 1 shell: Search and the Assistant with its to-do count are always on screen, not in the scrolling row. */
describe('Navigation on a phone: Search and the Assistant are pinned', () => {
  function mockMobile() {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    }));
  }

  it('puts Search and the Assistant (with its to-do count) in a pinned cell outside the scrolling row', () => {
    mockMobile();
    renderNav(3);
    const pinned = screen.getByTestId('nav-pinned');
    expect(within(pinned).getByRole('button', { name: 'Open command palette' })).toBeInTheDocument();
    const assistant = within(pinned).getByRole('button', { name: /^Assistant/ });
    expect(assistant).toHaveAttribute('data-owed', '3');
    expect(assistant).toHaveTextContent('3 to do');
    const scrollRow = pinned.previousElementSibling as HTMLElement;
    expect(within(scrollRow).queryByRole('button', { name: 'Open command palette' })).toBeNull();
    expect(within(scrollRow).queryByRole('button', { name: /^Assistant/ })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('keeps the page items in the scrolling row, with no Undo item', () => {
    mockMobile();
    renderNav();
    const pinned = screen.getByTestId('nav-pinned');
    const scrollRow = pinned.previousElementSibling as HTMLElement;
    expect(within(scrollRow).getByRole('button', { name: 'Character' })).toBeInTheDocument();
    expect(within(scrollRow).getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(within(scrollRow).queryByRole('button', { name: /Undo/ })).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('Navigation label size', () => {
  it('uses at least 0.75rem labels on a phone and 0.9375rem in the sidebar', () => {
    expect(css).not.toMatch(/font-size:\s*0\.625rem;\s*\n\s*min-height:\s*44px/);
    expect(css).toMatch(/\.navItem,\s*\n\s*\.navItemActive\s*\{[^}]*font-size:\s*0\.75rem/);
    expect(css).toMatch(/\.navItem\s*\{[^}]*font-size:\s*0\.9375rem/);
  });

  it('keeps the pinned cell from shrinking while the page row scrolls', () => {
    expect(css).toMatch(/\.mobilePinned\s*\{[^}]*flex:\s*0 0 auto/);
    expect(css).toMatch(/\.mobileScrollRow\s*\{[^}]*flex:\s*1 1 auto[^}]*min-width:\s*0/);
  });
});