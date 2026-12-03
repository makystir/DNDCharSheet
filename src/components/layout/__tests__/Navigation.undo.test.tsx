import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Navigation } from '../Navigation';
import { CommandPaletteProvider } from '../../command-palette/CommandPaletteContext';
import { AssistantProvider } from '../../assistant/AssistantContext';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderNav(props: { canUndo?: boolean; onUndo?: () => void }) {
  return render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
      <AssistantProvider>
        <Navigation activePage="character" onPageChange={vi.fn()} {...props} />
      </AssistantProvider>
    </CommandPaletteProvider>,
  );
}

/** UX report P9: a visible Undo control for phones, which have no Ctrl+Z. */
describe('Navigation Undo control', () => {
  it('is hidden while there is nothing to undo', () => {
    renderNav({ canUndo: false, onUndo: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Undo last change' })).toBeNull();
  });

  it('shows when the stack has an entry and calls onUndo', () => {
    const onUndo = vi.fn();
    renderNav({ canUndo: true, onUndo });
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
  it('uses the shared nav item class (sizing, spacing, focus ring)', () => {
    renderNav({ canUndo: true, onUndo: vi.fn() });
    const undo = screen.getByRole('button', { name: 'Undo last change' });
    expect(undo.className.trim()).not.toBe('');
    expect(undo.className).toContain('navItem');
  });
});
