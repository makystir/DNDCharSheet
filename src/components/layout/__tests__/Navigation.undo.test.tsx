import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Navigation } from '../Navigation';
import { CommandPaletteProvider } from '../../command-palette/CommandPaletteContext';
import { AssistantProvider } from '../../assistant/AssistantContext';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderNav() {
  return render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
      <AssistantProvider>
        <Navigation activePage="character" onPageChange={vi.fn()} />
      </AssistantProvider>
    </CommandPaletteProvider>,
  );
}

/**
 * Undo left the navigation (app declutter, Group 1): it appeared and disappeared inside the scrolling row and
 * moved the other items. Quick tools, the toast and Ctrl+Z still offer it.
 */
describe('Navigation has no Undo control', () => {
  it('shows no Undo button in the navigation', () => {
    renderNav();
    expect(screen.queryByRole('button', { name: 'Undo last change' })).toBeNull();
    expect(document.querySelector('[data-section="undo"]')).toBeNull();
  });
});