import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { VitalsBar } from '../VitalsBar';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

function renderBar(character: Character) {
  const onOpenHp = vi.fn();
  const onOpenActions = vi.fn();
  const view = render(<VitalsBar character={character} onOpenHp={onOpenHp} onOpenActions={onOpenActions} />);
  return { onOpenHp, onOpenActions, ...view };
}

const wizard = (overrides: Partial<Character> = {}): Character => ({
  ...createCharacter('Caster'),
  level: 3,
  classes: [{ id: 'wizard', level: 3 }],
  hpMax: 20,
  currentHp: 15,
  ...overrides,
});

describe('VitalsBar', () => {
  it('shows current and max Hit Points as calculated values with breakdowns', () => {
    renderBar(wizard());
    expect(screen.getByRole('button', { name: /^Current HP:/ })).toHaveTextContent('15');
    expect(screen.getByRole('button', { name: /^Max HP:/ })).toHaveTextContent('20');
  });

  it('shows Armor Class as a calculated value', () => {
    renderBar(wizard());
    expect(screen.getByRole('button', { name: /^Armor Class:/ })).toBeInTheDocument();
  });

  it('shows Temp HP only when there is some', () => {
    const { unmount } = renderBar(wizard({ tempHp: 5 }));
    expect(screen.getByTestId('vitals-temp')).toHaveTextContent('+5 temp');
    unmount();
    renderBar(wizard());
    expect(screen.queryByTestId('vitals-temp')).toBeNull();
  });

  it('shows a dash instead of Hit Points when no maximum is set', () => {
    renderBar(createCharacter('Blank'));
    expect(screen.queryByRole('button', { name: /^Current HP:/ })).toBeNull();
    expect(screen.getByTestId('vitals-hp')).toHaveTextContent('-');
  });

  it('marks Concentration with the spell name', () => {
    renderBar(wizard({ concentration: { spellId: 'fog-cloud' } }));
    expect(screen.getByTestId('vitals-concentration')).toHaveTextContent('Concentrating: Fog Cloud');
  });

  it('shows one dot per spell slot, grouped by level, with a text label for each group', () => {
    renderBar(wizard({ spellcasting: { slotsExpended: { 1: 1 } } }));
    const slots = within(screen.getByTestId('vitals-slots'));
    const level1 = slots.getByRole('button', { name: 'Level 1 slots left: 3' });
    expect(level1.getAttribute('aria-description')).toMatch(/^4 \(Max\) - 1 \(Expended\) = 3/);
    const level2 = slots.getByRole('button', { name: 'Level 2 slots left: 2' });
    expect(level2.getAttribute('aria-description')).toMatch(/^2 \(Max\) \+ 0 \(Expended\) = 2/);
  });

  it('explains a slot group in a tooltip with Max, Expended and the remaining total', () => {
    renderBar(wizard({ spellcasting: { slotsExpended: { 1: 1 } } }));
    fireEvent.focus(within(screen.getByTestId('vitals-slots')).getByRole('button', { name: /^Level 1 slots left/ }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Max4');
    expect(screen.getByRole('tooltip')).toHaveTextContent('Expended-1');
    expect(screen.getByRole('tooltip')).toHaveTextContent('= 3');
  });
  it('has no slot row for a non-caster', () => {
    renderBar({ ...createCharacter('Fighter'), level: 1, classes: [{ id: 'fighter', level: 1 }], hpMax: 12 });
    expect(screen.queryByTestId('vitals-slots')).toBeNull();
  });

  it('opens the HP sheet and the Quick tools sheet from 44px buttons', () => {
    const { onOpenHp, onOpenActions } = renderBar(wizard());
    fireEvent.click(screen.getByRole('button', { name: 'Open Hit Points controls' }));
    expect(onOpenHp).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Quick tools' }));
    expect(onOpenActions).toHaveBeenCalledTimes(1);
  });

  it('shows a tools icon, not a dice icon, on the Quick tools button', () => {
    renderBar(wizard());
    const button = screen.getByRole('button', { name: 'Quick tools' });
    const svg = button.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('class')).toMatch(/lucide-wrench/);
    expect(svg?.getAttribute('class')).not.toMatch(/dice/);
  });

  it('shows the Heroic Inspiration chip only while it is held, and a tap spends it (O12)', () => {
    const onChange = vi.fn();
    const held = wizard({ heroicInspiration: true });
    const { unmount } = render(<VitalsBar character={held} onOpenHp={vi.fn()} onOpenActions={vi.fn()} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('vitals-inspiration'));
    expect(onChange).toHaveBeenCalledWith({ ...held, heroicInspiration: false });
    unmount();
    render(<VitalsBar character={wizard()} onOpenHp={vi.fn()} onOpenActions={vi.fn()} onChange={onChange} />);
    expect(screen.queryByTestId('vitals-inspiration')).toBeNull();
  });

  it('publishes its measured height as --vitals-bar-height and removes it on unmount', () => {
    const { unmount } = renderBar(wizard());
    expect(document.documentElement.style.getPropertyValue('--vitals-bar-height')).toMatch(/px$/);
    unmount();
    expect(document.documentElement.style.getPropertyValue('--vitals-bar-height')).toBe('');
  });
});
