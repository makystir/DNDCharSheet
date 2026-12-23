import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { SpellsPage } from '../SpellsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { spellsForClass } from '../../../data/spells';
import { cantripsKnown, preparedCount } from '../../../logic/spellcasting';
import { wizardSpellbookSize } from '../../../logic/starting-choices';

/** Counts what the Prepared tab renders for a character whose picks are complete (collapse-unselected metrics). */
function countRendered(base: Partial<Character>, classId: string) {
  const blank: Character = { ...createCharacter('Caster'), ...base };
  const cantrips = spellsForClass(classId).filter((s) => s.level === 0).slice(0, cantripsKnown(blank)).map((s) => s.id);
  const leveled = spellsForClass(classId).filter((s) => s.level >= 1 && s.level <= 3);
  const prepared = leveled.slice(0, preparedCount(blank)).map((s) => s.id);
  const spellbook = classId === 'wizard' ? leveled.slice(0, wizardSpellbookSize(5)).map((s) => s.id) : undefined;
  const character: Character = {
    ...blank,
    spellcasting: {
      byClass: {
        [classId]: {
          cantrips,
          prepared: spellbook ? spellbook.slice(0, preparedCount(blank)) : prepared,
          ...(spellbook ? { spellbook } : {}),
        },
      },
    },
  };
  const { container, unmount } = render(<SpellsPage character={character} subTab="prepared" onChange={() => {}} />);
  const checkboxes = container.querySelectorAll('input[type="checkbox"]').length;
  const pickRows = container.querySelectorAll('ul[aria-label="Spell choices"] > li, ul[aria-label="More spell choices"] > li').length;
  unmount();
  return { checkboxes, pickRows };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

// Counts before the change (all six lists rendered in full), taken at the unchanged base e01dbb8.
const BEFORE = { cleric: { checkboxes: 71, pickRows: 62 }, wizard: { checkboxes: 144, pickRows: 136 } };

describe('Spells > Prepared: rendered counts (collapse-unselected metrics)', () => {
  it('renders far fewer pick rows for a Cleric 5 and a Wizard 5 whose picks are complete', () => {
    const cleric = countRendered({ level: 5, classes: [{ id: 'cleric', level: 5 }] }, 'cleric');
    const wizard = countRendered({ level: 5, classes: [{ id: 'wizard', level: 5 }] }, 'wizard');
    expect(cleric.checkboxes).toBeLessThan(BEFORE.cleric.checkboxes / 2);
    expect(cleric.pickRows).toBeLessThan(BEFORE.cleric.pickRows / 2);
    expect(wizard.checkboxes).toBeLessThan(BEFORE.wizard.checkboxes / 2);
    expect(wizard.pickRows).toBeLessThan(BEFORE.wizard.pickRows / 2);
    // Exact after counts, kept as a record of the saving: Cleric 5 -> 18 and 13; Wizard 5 -> 29 and 27.
    expect(cleric).toEqual({ checkboxes: 18, pickRows: 13 });
    expect(wizard).toEqual({ checkboxes: 29, pickRows: 27 });
  });
});