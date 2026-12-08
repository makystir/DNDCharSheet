import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { HOVER_CLOSE_DELAY_MS } from '../../../hooks/useTooltipTrigger';
import '@testing-library/jest-dom';
import { CalculatedValue } from '../CalculatedValue';
import { ContentTooltip } from '../ContentTooltip';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const breakdown = { total: 7, components: [{ label: 'Base', value: 5 }, { label: 'Bonus', value: 2 }] };

/**
 * UX report P1. A tap on a touch screen emits pointerdown(touch), emulated
 * mouseenter, focus and click, in that order. The tooltip must open and STAY open
 * (no close from the click toggle or from the blur caused by the tooltip taking
 * focus). jsdom cannot prove real-browser behaviour; these tests pin the event
 * sequence the logic is written for, and the phone hand-check list covers the rest.
 */
function tap(el: HTMLElement) {
  fireEvent.pointerDown(el, { pointerType: 'touch' });
  fireEvent.mouseEnter(el);
  fireEvent.focus(el);
  fireEvent.click(el);
}

describe('tooltip trigger on touch', () => {
  it('opens on a tap and stays open when the tooltip takes focus', () => {
    render(
      <CalculatedValue label="Test" breakdown={breakdown}>
        7
      </CalculatedValue>,
    );
    const trigger = screen.getByRole('button');
    tap(trigger);
    const tip = screen.getByRole('tooltip');
    expect(tip).toBeInTheDocument();
    // The tooltip focuses itself on mount; the trigger blurs with focus moving INTO the tooltip.
    expect(tip).toHaveFocus();
    fireEvent.blur(trigger, { relatedTarget: tip });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('closes on a second tap of the trigger and does not reopen', () => {
    render(
      <CalculatedValue label="Test" breakdown={breakdown}>
        7
      </CalculatedValue>,
    );
    const trigger = screen.getByRole('button');
    tap(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    // The second tap: the outside-press handler must ignore the anchor, then click toggles it closed.
    fireEvent.pointerDown(trigger, { pointerType: 'touch' });
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('closes when the player taps elsewhere (pointerdown only, as iOS sends for non-interactive elements)', () => {
    render(
      <div>
        <p>elsewhere</p>
        <CalculatedValue label="Test" breakdown={breakdown}>
          7
        </CalculatedValue>
      </div>,
    );
    tap(screen.getByRole('button'));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText('elsewhere'), { pointerType: 'touch' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('ignores the mouseenter a touch emulates, so the tap does not toggle the tooltip shut', () => {
    render(
      <ContentTooltip content={{ title: 'Rule', sections: [{ label: 'Text', text: 'Body' }] }}>
        Open
      </ContentTooltip>,
    );
    const trigger = screen.getByRole('button');
    fireEvent.pointerDown(trigger, { pointerType: 'touch' });
    fireEvent.mouseEnter(trigger);
    // Emulated hover alone must not open it; only the click does.
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });
});

describe('tooltip trigger on desktop', () => {
  it('opens on mouse hover, stays open through a click, closes on leave', () => {
    vi.useFakeTimers();
    render(
      <CalculatedValue label="Test" breakdown={breakdown}>
        7
      </CalculatedValue>,
    );
    const trigger = screen.getByRole('button');
    fireEvent.mouseEnter(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
    fireEvent.click(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.mouseLeave(trigger);
    // The close is delayed (hover bridge); it happens once the delay has passed.
    act(() => {
      vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
    });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('opens on keyboard focus and closes on Escape', () => {
    render(
      <CalculatedValue label="Test" breakdown={breakdown}>
        7
      </CalculatedValue>,
    );
    const trigger = screen.getByRole('button');
    fireEvent.focus(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('closes when keyboard focus moves to another control', () => {
    render(
      <div>
        <CalculatedValue label="Test" breakdown={breakdown}>
          7
        </CalculatedValue>
        <button type="button">Other</button>
      </div>,
    );
    const [trigger, other] = screen.getAllByRole('button');
    fireEvent.focus(trigger);
    const tip = screen.getByRole('tooltip');
    fireEvent.blur(tip, { relatedTarget: other });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
