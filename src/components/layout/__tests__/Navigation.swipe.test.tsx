import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Navigation } from '../Navigation';
import { CommandPaletteProvider } from '../../command-palette/CommandPaletteContext';
import { AssistantProvider } from '../../assistant/AssistantContext';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderNav(onPageChange: (p: string) => void) {
  return render(
    <CommandPaletteProvider navigate={vi.fn()} runAction={vi.fn()}>
      <AssistantProvider>
        <Navigation activePage="character" onPageChange={onPageChange} />
      </AssistantProvider>
    </CommandPaletteProvider>,
  );
}

const touch = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });

/** UX report P34: a swipe along the scrolling navigation bar must not open the tab it started on. */
describe('Navigation touch handling', () => {
  // The component renders the phone bar or the sidebar by width; either way the nav items carry the touch handlers.
  const firstItem = () => screen.getAllByRole('button', { name: 'Combat' })[0];

  it('opens the page on a tap', () => {
    const onPageChange = vi.fn();
    renderNav(onPageChange);
    fireEvent.touchStart(firstItem(), touch(100, 100));
    fireEvent.touchEnd(firstItem(), touch(102, 101));
    expect(onPageChange).toHaveBeenCalledWith('combat');
  });

  it('does not open the page when the finger moved sideways (a swipe)', () => {
    const onPageChange = vi.fn();
    renderNav(onPageChange);
    fireEvent.touchStart(firstItem(), touch(100, 100));
    fireEvent.touchEnd(firstItem(), touch(40, 102));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('a later tap works after a swipe', () => {
    const onPageChange = vi.fn();
    renderNav(onPageChange);
    fireEvent.touchStart(firstItem(), touch(100, 100));
    fireEvent.touchEnd(firstItem(), touch(30, 100));
    fireEvent.touchStart(firstItem(), touch(100, 100));
    fireEvent.touchEnd(firstItem(), touch(100, 100));
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });
});