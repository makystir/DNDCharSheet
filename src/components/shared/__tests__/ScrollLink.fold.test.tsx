import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ScrollLink } from '../ScrollLink';
import { CollapsibleSection } from '../CollapsibleSection';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('ScrollLink with a folded target', () => {
  it('opens the collapsed section that holds the target, then scrolls to it', async () => {
    render(
      <div>
        <ScrollLink targetId="folded-target" fallbackHref="#advancement">
          Go
        </ScrollLink>
        <CollapsibleSection title="More" storageKey="scrolllink-fold" defaultExpanded={false}>
          <div id="folded-target" />
        </CollapsibleSection>
      </div>,
    );
    const target = document.getElementById('folded-target')!;
    target.scrollIntoView = vi.fn();
    const header = screen.getByRole('button', { name: /More/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('link', { name: 'Go' }));
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await vi.waitFor(() => expect(target.scrollIntoView).toHaveBeenCalled());
  });

  it('scrolls straight away when the target is not folded', () => {
    render(
      <div>
        <ScrollLink targetId="open-target" fallbackHref="#advancement">
          Go
        </ScrollLink>
        <div id="open-target" />
      </div>,
    );
    const target = document.getElementById('open-target')!;
    target.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole('link', { name: 'Go' }));
    expect(target.scrollIntoView).toHaveBeenCalled();
  });
});
