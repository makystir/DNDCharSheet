import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PageContainer } from '../PageContainer';

afterEach(() => {
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
});

function setScrollY(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
}

describe('PageContainer', () => {
  it('renders the header as a direct child of the main region, before the page', () => {
    render(
      <PageContainer pageKey="character" header={<div data-testid="header">Vitals</div>}>
        <p>Page body</p>
      </PageContainer>,
    );
    const main = screen.getByRole('main');
    expect(screen.getByTestId('header').parentElement).toBe(main);
    expect(main.textContent).toContain('Page body');
  });

  it('shows the scroll-to-top button once the window has scrolled, and scrolls the window', () => {
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    render(
      <PageContainer pageKey="character">
        <p>Page body</p>
      </PageContainer>,
    );
    expect(screen.queryByRole('button', { name: 'Scroll to top' })).toBeNull();
    setScrollY(400);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll to top' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    setScrollY(0);
    expect(screen.queryByRole('button', { name: 'Scroll to top' })).toBeNull();
  });
});
