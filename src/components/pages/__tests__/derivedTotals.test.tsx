import { describe, it, expect, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { CharacterPage } from '../CharacterPage';
import { CombatPage } from '../CombatPage';
import { ABILITY_NAMES, ABILITIES, SKILLS } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

/**
 * AC-12: proves every derived total still renders through CalculatedValue after
 * the page split — asserts the full set of breakdown-trigger buttons is present
 * across the Character and Combat tabs (by accessible name).
 */
describe('derived totals survive the page split', () => {
  const character = {
    ...createCharacter('Tester'),
    level: 3,
    classes: [{ id: 'wizard' as const, level: 3 }],
    species: { id: 'elf' as const, elvenLineage: 'woodElf' as const },
  };

  it('CharacterPage exposes every expected CalculatedValue trigger across sub-tabs', () => {
    // Overview vitals strip: AC, HP, Initiative, Speed, Passive Perception,
    // Proficiency Bonus, Darkvision and Hit Dice.
    render(<CharacterPage character={character} onChange={vi.fn()} subTab="identity" />);
    // Read the trigger names once: ~45 getByRole lookups each recompute the
    // accessible tree and exceeded the test timeout under parallel load.
    const names = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    const expectButton = (name: RegExp) => {
      expect(names.filter((n) => name.test(n)).length, String(name)).toBe(1);
    };
    for (const name of [
      /^Armor Class:/,
      /Hit Point Maximum/,
      /^Initiative:/,
      /Speed/,
      /^Passive Perception:/,
      /Proficiency Bonus/,
      /^Darkvision:/,
      /Hit Dice remaining/,
      // The Rest card under the vitals.
      /^Hit Dice total/,
    ]) {
      expectButton(name);
    }
    // Same Overview, its Abilities, saves and skills card: ability modifiers and
    // scores + every saving throw + every skill check.
    for (const ability of ABILITIES) {
      expectButton(new RegExp(`${ABILITY_NAMES[ability]} Modifier`));
      expectButton(new RegExp(`${ABILITY_NAMES[ability]} Score`));
    }
    for (const ability of ABILITIES) {
      expectButton(new RegExp(`${ABILITY_NAMES[ability]} Save`));
    }
    for (const skill of SKILLS) {
      expectButton(new RegExp(`${skill.name} Check`));
    }
    cleanup();

    // Class & Features no longer carries Speed/Darkvision (vitals strip only).
    render(<CharacterPage character={character} onChange={vi.fn()} subTab="build" />);
    expect(screen.queryByRole('button', { name: /Speed/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Darkvision/ })).toBeNull();
  });

  it('CombatPage exposes every expected CalculatedValue trigger', () => {
    render(<CombatPage character={character} onChange={vi.fn()} />);

    // AC, HP max and Passive Perception sit in the summary strip; the
    // Initiative modifier on the Fight card. Hit Dice moved to the Overview.
    expect(screen.getAllByRole('button', { name: /^Armor Class:/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Initiative:/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^Passive Perception:/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Max HP/ }).length).toBeGreaterThan(0);
  });
});
