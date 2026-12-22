import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook, screen, cleanup } from '@testing-library/react';
import { CollapsibleSection } from '../../components/shared/CollapsibleSection';
import { useScrollToAnchor } from '../useScrollToAnchor';

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useScrollToAnchor', () => {
  it('scrolls to and focuses fix-<anchor> after a frame', async () => {
    const el = document.createElement('section');
    el.id = 'fix-mastery';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);
    renderHook(() => useScrollToAnchor('mastery', 1, 'character', 'build'));
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start' }));
    expect(el.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(el);
  });

  it('waits for a target that mounts late (lazy page chunk)', async () => {
    renderHook(() => useScrollToAnchor('late', 1, 'spells', null));
    await new Promise((resolve) => setTimeout(resolve, 300));
    const el = document.createElement('section');
    el.id = 'fix-late';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start' }));
    expect(document.activeElement).toBe(el);
  });
  it('is a silent no-op when the target is missing or no anchor is given', () => {
    expect(() => renderHook(() => useScrollToAnchor('nope', 1, 'character', null))).not.toThrow();
    expect(() => renderHook(() => useScrollToAnchor(null, 0, 'character', null))).not.toThrow();
  });
});
describe('useScrollToAnchor with a collapsed section (G-12)', () => {
  it('opens the collapsed CollapsibleSection that holds the target, then scrolls to and focuses it', async () => {
    render(
      <CollapsibleSection title="Details" storageKey="g12-collapsed" defaultExpanded={false}>
        <div id="fix-inside" />
      </CollapsibleSection>,
    );
    const el = document.getElementById('fix-inside')!;
    el.scrollIntoView = vi.fn();
    const header = screen.getByRole('button', { name: /Details/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    renderHook(() => useScrollToAnchor('inside', 1, 'character', 'identity'));
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalled());
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(el);
  });
  it('leaves an already open section open', async () => {
    render(
      <CollapsibleSection title="Open one" storageKey="g12-open" defaultExpanded>
        <div id="fix-open-inside" />
      </CollapsibleSection>,
    );
    const el = document.getElementById('fix-open-inside')!;
    el.scrollIntoView = vi.fn();
    renderHook(() => useScrollToAnchor('open-inside', 1, 'character', 'identity'));
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /Open one/ })).toHaveAttribute('aria-expanded', 'true');
  });
});
describe('useScrollToAnchor with a fold opened by a button elsewhere (aria-controls)', () => {
  it('presses the button that controls the collapsed region, then scrolls to the target', async () => {
    function Fold() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" aria-expanded={open} aria-controls="fold-body" onClick={() => setOpen(true)}>
            Edit
          </button>
          <div id="fold-body" data-expanded={String(open)} hidden={!open}>
            <div id="fix-in-fold" />
          </div>
        </div>
      );
    }
    render(<Fold />);
    const el = document.getElementById('fix-in-fold')!;
    el.scrollIntoView = vi.fn();
    renderHook(() => useScrollToAnchor('in-fold', 1, 'character', 'identity'));
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Edit' })).toHaveAttribute('aria-expanded', 'true');
  });
});
