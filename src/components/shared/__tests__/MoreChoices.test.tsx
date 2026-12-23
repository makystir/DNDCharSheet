import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MoreChoices } from '../MoreChoices';
import { openCollapsedSections } from '../../../hooks/useScrollToAnchor';

beforeEach(() => {
  sessionStorage.clear();
});

function fold(props: Partial<React.ComponentProps<typeof MoreChoices>> = {}) {
  return (
    <MoreChoices label="cantrips you can learn" count={12} sessionKey="c1:cantrips" {...props}>
      <input type="checkbox" aria-label="Light" />
    </MoreChoices>
  );
}

describe('MoreChoices', () => {
  it('is closed when every pick is made and shows the count in its header', () => {
    render(fold({ chosen: 3, cap: 3 }));
    const header = screen.getByRole('button', { name: /More cantrips you can learn \(12\)/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('checkbox', { name: 'Light' })).toBeNull();
    expect(screen.queryByText('To do')).toBeNull();
    expect(screen.getByText(/3 of 3 chosen/)).toBeInTheDocument();
  });

  it('is open with a To do badge and the progress line while a pick is to do', () => {
    render(fold({ chosen: 1, cap: 3 }));
    expect(screen.getByRole('button', { name: /More cantrips/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('checkbox', { name: 'Light' })).toBeInTheDocument();
    expect(screen.getByText('To do')).toBeInTheDocument();
    expect(screen.getByText(/1 of 3 chosen/)).toBeInTheDocument();
  });

  it('is closed without a cap', () => {
    render(fold());
    expect(screen.getByRole('button', { name: /More cantrips/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('wires aria-controls to a labelled region that carries data-expanded', () => {
    render(fold({ chosen: 3, cap: 3 }));
    const header = screen.getByRole('button', { name: /More cantrips/ });
    const region = document.getElementById(header.getAttribute('aria-controls')!)!;
    expect(region).toHaveAttribute('data-expanded', 'false');
    expect(region).toHaveAttribute('role', 'region');
    fireEvent.click(header);
    expect(region).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByRole('region', { name: /More cantrips you can learn/ })).toBe(region);
    expect(screen.getByRole('checkbox', { name: 'Light' })).toBeInTheDocument();
  });

  it('remembers the player choice for its session key only', () => {
    const { unmount } = render(fold({ chosen: 3, cap: 3 }));
    fireEvent.click(screen.getByRole('button', { name: /More cantrips/ }));
    expect(sessionStorage.getItem('dnd-more:c1:cantrips')).toBe('true');
    expect(localStorage.length).toBe(0);
    unmount();
    const second = render(fold({ chosen: 3, cap: 3 }));
    expect(screen.getByRole('button', { name: /More cantrips/ })).toHaveAttribute('aria-expanded', 'true');
    second.unmount();
    render(fold({ chosen: 3, cap: 3, sessionKey: 'c1:other' }));
    expect(screen.getByRole('button', { name: /More cantrips/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('lets the player close a fold that opened itself', () => {
    render(fold({ chosen: 1, cap: 3 }));
    fireEvent.click(screen.getByRole('button', { name: /More cantrips/ }));
    expect(screen.getByRole('button', { name: /More cantrips/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('checkbox', { name: 'Light' })).toBeNull();
  });

  it('forceOpen shows the choices', () => {
    render(fold({ chosen: 3, cap: 3, forceOpen: true }));
    expect(screen.getByRole('checkbox', { name: 'Light' })).toBeInTheDocument();
  });

  it('is opened by openCollapsedSections for a target inside a closed fold wrapper', () => {
    render(fold({ chosen: 3, cap: 3 }));
    const header = screen.getByRole('button', { name: /More cantrips/ });
    const region = document.getElementById(header.getAttribute('aria-controls')!)!;
    let opened = false;
    act(() => {
      opened = openCollapsedSections(region);
    });
    expect(opened).toBe(true);
    expect(header).toHaveAttribute('aria-expanded', 'true');
  });
});
