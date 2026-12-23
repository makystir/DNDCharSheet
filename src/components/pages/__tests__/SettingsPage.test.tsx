import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SettingsPage } from '../SettingsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

/** Stateful harness so the toggle reflects the persisted house-rule flag. */
function renderStateful(overrides: Partial<Character> = {}) {
  const onChange = vi.fn();
  let latest: Character = { ...createCharacter('Tester'), ...overrides };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <SettingsPage
        theme="dark"
        onThemeToggle={vi.fn()}
        character={character}
        onChange={(next) => {
          onChange(next);
          latest = next;
          setCharacter(next);
        }}
        onImport={vi.fn(async () => [])}
        onRestored={vi.fn()}
      />
    );
  }
  render(<Harness />);
  return { onChange, get: () => latest };
}

describe('SettingsPage — variant encumbrance house-rule toggle', () => {
  it('renders the toggle off by default (RAW 2024 is binary over/under)', () => {
    renderStateful();
    const toggle = screen.getByLabelText('Use encumbrance penalties');
    expect(toggle).not.toBeChecked();
    // The toggle's own on/off label (scoped to its <label>, since several
    // house-rule toggles now each render an "Off" span).
    expect(toggle.closest('label')).toHaveTextContent('Off');
  });

  it('enabling the toggle persists houseRules.variantEncumbrance = true', () => {
    const { get } = renderStateful();
    fireEvent.click(screen.getByLabelText('Use encumbrance penalties'));
    expect(get().houseRules?.variantEncumbrance).toBe(true);
    expect(screen.getByLabelText('Use encumbrance penalties')).toBeChecked();
  });
});

describe('SettingsPage: Companions house-rule toggles', () => {
  it('Sidekicks and Loyalty are off by default and cite their books', () => {
    renderStateful();
    expect(screen.getByLabelText('Sidekicks')).not.toBeChecked();
    expect(screen.getByLabelText('Track hireling loyalty')).not.toBeChecked();
    expect(screen.getByText(/Tasha's Cauldron of Everything \(2020, 5e \/ 2014 rules\), Sidekicks, in the Dungeon Master's Tools chapter/)).toBeInTheDocument();
    expect(screen.getByText(/Dungeon Master's Guide 2024,\s+"Loyalty"/)).toBeInTheDocument();
    expect(screen.queryByText(/Docs\//)).toBeNull();
    expect(screen.getByRole('button', { name: 'Sidekicks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Loyalty' })).toBeInTheDocument();
  });

  it('each toggle persists its own houseRules flag without touching the other', () => {
    const { get } = renderStateful();
    fireEvent.click(screen.getByLabelText('Sidekicks'));
    expect(get().houseRules?.sidekicks).toBe(true);
    expect(get().houseRules?.loyalty).toBeUndefined();
    fireEvent.click(screen.getByLabelText('Track hireling loyalty'));
    expect(get().houseRules).toMatchObject({ sidekicks: true, loyalty: true });
    fireEvent.click(screen.getByLabelText('Sidekicks'));
    expect(get().houseRules).toMatchObject({ sidekicks: false, loyalty: true });
  });
});

describe('SettingsPage: optional rule wording', () => {
  it('labels the rules by what they do, without the old house rule suffix', () => {
    renderStateful();
    for (const label of [
      'Use encumbrance penalties',
      'Ignore multiclass ability minimums',
      'Extra feats past level 20',
      'Swap a skill or subclass later',
      'Pick any skill when your list runs out',
      'Sidekicks',
      'Track hireling loyalty',
      'Bastion',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('region', { name: 'Optional rules' })).toHaveTextContent('Off unless you turn them on. Core rules apply by default.');
    expect(document.body.textContent).not.toMatch(/\(house rule\)/);
  });

  it('keeps the rule source one click away instead of in the main hint', () => {
    renderStateful();
    const row = screen.getByLabelText('Pick any skill when your list runs out').closest('div')!.parentElement!;
    expect(row).toHaveTextContent('If your class list has too few skills left, pick any other skill instead.');
    const source = row.querySelector('details');
    expect(source).not.toBeNull();
    expect(source).toHaveTextContent('The 2014 PHB had this rule; the 2024 PHB is silent.');
  });
});
