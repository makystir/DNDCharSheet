import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InstallHintBanner } from '../InstallPromptControl';

const IOS_KEY = 'dnd-ios-install-hint-dismissed';

function setNavigator(over: Record<string, unknown>) {
  for (const [k, v] of Object.entries(over)) {
    Object.defineProperty(navigator, k, { value: v, configurable: true });
  }
}

describe('InstallHintBanner on iOS (UX report P4)', () => {
  beforeEach(() => localStorage.removeItem(IOS_KEY));
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setNavigator({
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 jsdom',
      platform: 'Linux',
      maxTouchPoints: 0,
      standalone: undefined,
    });
  });

  it('explains Share, then Add to Home Screen on an iPhone and remembers a dismissal', () => {
    setNavigator({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: false,
    });
    const { unmount } = render(<InstallHintBanner />);
    expect(screen.getByText(/Share button/i)).toBeInTheDocument();
    expect(screen.getByText(/Add to Home Screen/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss install hint' }));
    expect(screen.queryByText(/Add to Home Screen/i)).not.toBeInTheDocument();
    unmount();
    render(<InstallHintBanner />);
    expect(screen.queryByText(/Add to Home Screen/i)).not.toBeInTheDocument();
  });

  it('pads the bottom of the page by the hint height while shown, and restores it (C7)', () => {
    setNavigator({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: false,
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(88);
    render(<InstallHintBanner />);
    expect(document.body.style.paddingBottom).toBe('88px');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss install hint' }));
    expect(document.body.style.paddingBottom).toBe('');
  });

  it('stays hidden once running from the Home Screen', () => {
    setNavigator({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: true,
    });
    render(<InstallHintBanner />);
    expect(screen.queryByText(/Add to Home Screen/i)).not.toBeInTheDocument();
  });

  it('is not shown on a non-iOS browser', () => {
    render(<InstallHintBanner />);
    expect(screen.queryByText(/Add to Home Screen/i)).not.toBeInTheDocument();
  });
});
