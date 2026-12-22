import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsPage } from '../SettingsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { getEnabledRollingHouseRules } from '../../../hooks/useRollingHouseRules';
import { rulesChangedFromBook, rulesSummaryText, withCoreRulesOnly } from '../../../logic/rules-changes';

afterEach(() => localStorage.clear());

function renderStateful(overrides: Partial<Character> = {}) {
  let latest: Character = { ...createCharacter('Tester'), ...overrides };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <SettingsPage
        theme="dark"
        onThemeToggle={vi.fn()}
        character={character}
        onChange={(next) => {
          latest = next;
          setCharacter(next);
        }}
        onImport={vi.fn(async () => [])}
        onRestored={vi.fn()}
      />
    );
  }
  render(<Harness />);
  return { get: () => latest };
}

describe('rules-changes logic', () => {
  it('a new character is core rules only, with every rule listed at 0 in the breakdown', () => {
    const c = rulesChangedFromBook(createCharacter('A').houseRules, []);
    expect(c.total).toBe(0);
    expect(rulesSummaryText(0)).toBe('Core rules only');
    expect(c.breakdown.components.every((x) => x.value === 0)).toBe(true);
    expect(c.breakdown.components.map((x) => x.label)).toContain('Variant encumbrance');
  });
  it('counts each rule on and each rolling method, and the breakdown sums to the total', () => {
    const c = rulesChangedFromBook({ variantEncumbrance: true, loyalty: true, replacementProficiency: false }, ['min-total-70']);
    expect(c.total).toBe(3);
    expect(c.breakdown.components.reduce((s, x) => s + x.value, 0)).toBe(3);
    expect(rulesSummaryText(1)).toBe('1 change from the book');
    expect(rulesSummaryText(3)).toBe('3 changes from the book');
  });
  it('withCoreRulesOnly turns the opt-in rules off and leaves the on-by-default and other flags alone', () => {
    const next = withCoreRulesOnly({
      ...createCharacter('A'),
      houseRules: { variantEncumbrance: true, bastions: true, rolledHp: true, mergeStartingDuplicates: true },
    });
    expect(next.houseRules?.variantEncumbrance).toBe(false);
    expect(next.houseRules?.bastions).toBe(false);
    expect(next.houseRules?.rolledHp).toBe(true);
    expect(next.houseRules?.mergeStartingDuplicates).toBe(true);
    expect(next.houseRules?.replacementProficiency).toBeUndefined();
  });
});

describe('SettingsPage: changes from the book and Core rules only', () => {
  it('reads "Core rules only" by default, with no reset button, and presets do not change defaults', () => {
    const { get } = renderStateful();
    const summary = within(screen.getByTestId('rules-summary'));
    expect(summary.getByText('Core rules only')).toBeInTheDocument();
    expect(summary.queryByRole('button', { name: 'Core rules only' })).toBeNull();
    expect(get().houseRules?.variantEncumbrance).toBeFalsy();
  });
  it('counts a rule that is turned on and shows how in the tooltip', () => {
    renderStateful();
    fireEvent.click(screen.getByLabelText('Enable variant encumbrance (house rule)'));
    const summary = within(screen.getByTestId('rules-summary'));
    const trigger = summary.getByRole('button', { name: /Changes from the book/ });
    expect(trigger).toHaveTextContent('1 change from the book');
    fireEvent.focus(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Variant encumbrance');
  });
  it('asks for confirmation, then turns every rule and rolling method off', () => {
    const { get } = renderStateful();
    fireEvent.click(screen.getByLabelText('Enable variant encumbrance (house rule)'));
    fireEvent.click(screen.getByLabelText('Loyalty (house rule)'));
    fireEvent.click(screen.getByLabelText('Enable 70+ Minimum Total (house rule)'));
    expect(within(screen.getByTestId('rules-summary')).getByRole('button', { name: /Changes from the book/ })).toHaveTextContent(
      '3 changes from the book',
    );
    fireEvent.click(within(screen.getByTestId('rules-summary')).getByRole('button', { name: 'Core rules only' }));
    const dialog = screen.getByRole('dialog', { name: 'Core rules only' });
    expect(within(dialog).getByText('Variant encumbrance')).toBeInTheDocument();
    expect(within(dialog).getByText('Loyalty')).toBeInTheDocument();
    // Cancel changes nothing.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(get().houseRules?.variantEncumbrance).toBe(true);
    fireEvent.click(within(screen.getByTestId('rules-summary')).getByRole('button', { name: 'Core rules only' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Core rules only' })).getByRole('button', { name: 'Core rules only' }));
    expect(get().houseRules?.variantEncumbrance).toBe(false);
    expect(get().houseRules?.loyalty).toBe(false);
    expect(getEnabledRollingHouseRules()).toEqual([]);
    expect(within(screen.getByTestId('rules-summary')).getByRole('button', { name: /Changes from the book/ })).toHaveTextContent('Core rules only');
  });
});
