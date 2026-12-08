import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';
import { CalculatedValue } from '../CalculatedValue';
import { ContentTooltip } from '../ContentTooltip';
import { SpellPickList } from '../SpellPickList';
import { OriginFeatChoices } from '../../creation/OriginFeatChoices';
import { HOVER_CLOSE_DELAY_MS } from '../../../hooks/useTooltipTrigger';
import { spellsForClass } from '../../../data/spells';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const breakdown = { total: 7, components: [{ label: 'Base', value: 5 }, { label: 'Bonus', value: 2 }] };
const content = { title: 'Fire Bolt', sections: [{ label: 'Description', text: 'A mote of fire.' }] };

/** Counts how often the tooltip element appears in or leaves the document. */
function watchTooltip() {
  let changes = 0;
  let present = document.querySelector('[role="tooltip"]') !== null;
  const observer = new MutationObserver(() => {
    const now = document.querySelector('[role="tooltip"]') !== null;
    if (now !== present) changes += 1;
    present = now;
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return {
    changes: () => {
      observer.takeRecords();
      return changes;
    },
    stop: () => observer.disconnect(),
  };
}
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('hover bridge', () => {
  it('stays open moving from the trigger onto the tooltip, closes after leaving both', async () => {
    vi.useFakeTimers();
    render(
      <CalculatedValue label="Test" breakdown={breakdown}>
        7
      </CalculatedValue>,
    );
    const trigger = screen.getByRole('button');
    const watch = watchTooltip();
    fireEvent.mouseEnter(trigger);
    const tip = screen.getByRole('tooltip');
    fireEvent.mouseLeave(trigger);
    fireEvent.mouseEnter(tip);
    wait(HOVER_CLOSE_DELAY_MS * 3);
    await flush();
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.mouseLeave(tip);
    wait(HOVER_CLOSE_DELAY_MS);
    await flush();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    // Opened once, closed once: no flicker.
    expect(watch.changes()).toBe(2);
    watch.stop();
  });

  it('a tooltip under the pointer (trigger and tooltip alternate enter/leave) does not toggle', async () => {
    vi.useFakeTimers();
    render(<ContentTooltip content={content}>Fire Bolt</ContentTooltip>);
    const trigger = screen.getByRole('button');
    const watch = watchTooltip();
    fireEvent.mouseEnter(trigger);
    const tip = screen.getByRole('tooltip');
    // A tooltip covering the trigger makes the pointer alternate between the two.
    for (let i = 0; i < 10; i += 1) {
      fireEvent.mouseLeave(trigger);
      fireEvent.mouseEnter(tip);
      wait(5);
      fireEvent.mouseLeave(tip);
      fireEvent.mouseEnter(trigger);
      wait(5);
    }
    await flush();
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    expect(watch.changes()).toBe(1);
    watch.stop();
  });

  it('closes immediately on Escape and keeps keyboard focus behaviour', async () => {
    render(<ContentTooltip content={content}>Fire Bolt</ContentTooltip>);
    const trigger = screen.getByRole('button');
    fireEvent.focus(trigger);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveFocus();
    // Focus moving into the tooltip does not close it.
    fireEvent.blur(trigger, { relatedTarget: tip });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('re-opening within the close delay keeps the same tooltip element', () => {
    vi.useFakeTimers();
    render(<ContentTooltip content={content}>Fire Bolt</ContentTooltip>);
    const trigger = screen.getByRole('button');
    fireEvent.mouseEnter(trigger);
    const tip = screen.getByRole('tooltip');
    fireEvent.mouseLeave(trigger);
    wait(HOVER_CLOSE_DELAY_MS / 2);
    fireEvent.mouseEnter(trigger);
    wait(HOVER_CLOSE_DELAY_MS * 2);
    expect(screen.getByRole('tooltip')).toBe(tip);
  });
});

describe('Background step spell picker', () => {
  function Harness() {
    const [picks, setPicks] = useState({ skills: [], tools: [], spells: { cantrips: [], level1: [] } });
    return (
      <OriginFeatChoices
        featId="magic-initiate-wizard"
        source="background"
        picks={picks}
        onChange={(next) => setPicks(next as typeof picks)}
        unavailableSkills={{}}
        unavailableTools={[]}
      />
    );
  }

  it('a spell name tooltip opens once on hover and stays open while the pointer is on it', async () => {
    vi.useFakeTimers();
    render(<Harness />);
    const first = spellsForClass('wizard').find((s) => s.level === 0)!;
    const trigger = screen.getAllByRole('button', { name: new RegExp(first.name) })[0];
    const watch = watchTooltip();
    fireEvent.mouseEnter(trigger);
    const tip = screen.getByRole('tooltip');
    // The tooltip takes focus on mount, which blurs nothing and must not close it.
    expect(tip).toHaveFocus();
    // Browsers fire the trigger's mouseleave before the tooltip's mouseenter.
    fireEvent.mouseLeave(trigger);
    fireEvent.mouseEnter(tip);
    wait(HOVER_CLOSE_DELAY_MS * 4);
    await flush();
    expect(screen.getByRole('tooltip')).toBe(tip);
    expect(watch.changes()).toBe(1);
    watch.stop();
  });

  it('SpellPickList details tooltips share the same bridge', () => {
    vi.useFakeTimers();
    const spells = spellsForClass('wizard').filter((s) => s.level === 0).slice(0, 2);
    render(<SpellPickList spells={spells} selectedIds={[]} atCap={false} onToggle={() => {}} showDetails />);
    const details = screen.getAllByRole('button', { name: /Details/ })[0];
    fireEvent.mouseEnter(details);
    const tip = screen.getByRole('tooltip');
    fireEvent.mouseLeave(details);
    fireEvent.mouseEnter(tip);
    wait(HOVER_CLOSE_DELAY_MS * 2);
    expect(screen.getByRole('tooltip')).toBe(tip);
  });
});
