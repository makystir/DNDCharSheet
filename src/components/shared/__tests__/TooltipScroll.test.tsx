import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Tooltip } from '../Tooltip';
import styles from '../Tooltip.module.css';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe('Tooltip with a very long body (T1)', () => {
  it('keeps the whole text in the DOM and makes the body the scroll container when taller than the screen', () => {
    window.innerHeight = 600;
    window.innerWidth = 360;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(5000);
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const long = 'A very long description. '.repeat(400);
    render(
      <Tooltip id="t" anchorEl={anchor} title="Long" onClose={() => {}}>
        <span data-testid="long">{long}</span>
      </Tooltip>,
    );
    const tip = screen.getByRole('tooltip');
    expect(screen.getByTestId('long').textContent).toBe(long);
    expect(tip.className).toContain(styles.scrollable);
    expect(parseFloat(tip.style.maxHeight)).toBeLessThanOrEqual(600);
    // The body (not the whole tooltip) is the element the scrollable CSS targets.
    expect(tip.querySelector(`.${styles.body}`)).not.toBeNull();
  });
});
