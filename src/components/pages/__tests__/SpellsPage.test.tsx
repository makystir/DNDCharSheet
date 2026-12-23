import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SpellsPage } from '../SpellsPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { spellsForClass } from '../../../data/spells';
import { openMoreChoices } from '../../../test-utils/render-helpers';

/**
 * Renders SpellsPage with a stateful harness so onChange edits (cantrip/prepared
 * toggles, slot spend/recover, spellbook scribing) feed back into the rendered
 * character — mirroring the CombatPage test's harness.
 */
/** Spell slots start collapsed (the vitals bar already shows them), so open the section first. */
function openSlots() {
  const toggle = screen.getByRole('button', { name: 'Spell slots' });
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle);
}

function renderStatefulPage(overrides: Partial<Character> = {}) {
  const onChange = vi.fn();
  function Harness() {
    const [character, setCharacter] = useState<Character>({
      ...createCharacter('Caster'),
      ...overrides,
    });
    return (
      <SpellsPage
        character={character}
        onChange={(next) => {
          onChange(next);
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
  return { onChange };
}

// The page remembers the last-used sub-tab; start each test on the default (Summary).
beforeEach(() => {
  localStorage.clear();
});

const wizardLevel5: Partial<Character> = {
  level: 5,
  classes: [{ id: 'wizard', level: 5 }],
};

describe('SpellsPage — Summary tooltips', () => {
  it('renders DC, attack, and cap totals as CalculatedValue triggers', () => {
    renderStatefulPage(wizardLevel5);
    // Derived totals are buttons (CalculatedValue triggers) — finding 6.
    expect(screen.getByRole('button', { name: /Spell Save DC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Spell Attack Bonus/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cantrips known/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Prepared spells/ })).toBeInTheDocument();
  });
});

describe('SpellsPage — Slots tracker', () => {
  it('spends and recovers a slot, with an available-count tooltip', () => {
    const { onChange } = renderStatefulPage(wizardLevel5);
    // Available count is a CalculatedValue trigger (max + (-expended)).
    openSlots();
    expect(screen.getByRole('button', { name: /Level 1 available/ })).toBeInTheDocument();
    // Spend a level-1 slot.
    fireEvent.click(screen.getByRole('button', { name: 'Spend a Level 1 slot' }));
    expect(onChange).toHaveBeenCalled();
    const spent = onChange.mock.calls.at(-1)![0] as Character;
    expect(spent.spellcasting?.slotsExpended?.[1]).toBe(1);
  });
});

describe('SpellsPage — selection caps', () => {
  it('disables further cantrip choices once the cap is reached', () => {
    // A level-5 Wizard knows 4 cantrips (PHB 2024). Pre-fill 4, expect others off.
    const { onChange } = renderStatefulPage({
      ...wizardLevel5,
      spellcasting: {
        byClass: { wizard: { cantrips: ['fire-bolt', 'mage-hand', 'light', 'mending'] } },
      },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // The cap is met, so the other cantrips sit in a closed fold. An unchecked cantrip checkbox should be disabled at cap.
    openMoreChoices(/cantrips/);
    const rayOfFrost = screen.getByRole('checkbox', { name: /Ray of Frost/ });
    expect(rayOfFrost).toBeDisabled();
    // A chosen one stays enabled (can be unchecked).
    const fireBolt = screen.getByRole('checkbox', { name: /Fire Bolt/ });
    expect(fireBolt).not.toBeDisabled();
    fireEvent.click(fireBolt);
    expect(onChange).toHaveBeenCalled();
  });
});

describe('SpellsPage — Wizard spellbook gating', () => {
  it('prepares only from scribed spellbook spells', () => {
    renderStatefulPage({
      ...wizardLevel5,
      spellcasting: { byClass: { wizard: { spellbook: ['magic-missile'] } } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    const preparedSection = screen.getByTestId('prepared-counter').closest('div')!;
    // Only the scribed spell is offered for preparation.
    expect(within(preparedSection).getByRole('checkbox', { name: /Magic Missile/ }))
      .toBeInTheDocument();
    expect(within(preparedSection).queryByRole('checkbox', { name: /^Shield/ }))
      .not.toBeInTheDocument();
  });

  it('unscribing a prepared spell also unprepares it', () => {
    const { onChange } = renderStatefulPage({
      ...wizardLevel5,
      spellcasting: { byClass: { wizard: { spellbook: ['magic-missile'], prepared: ['magic-missile'] } } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    const spellbookSection = screen.getByText(/Spellbook:/).closest('div')!;
    const mm = within(spellbookSection).getByRole('checkbox', { name: /Magic Missile/ });
    fireEvent.click(mm); // unscribe
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.spellcasting?.byClass?.wizard?.spellbook ?? []).not.toContain('magic-missile');
    expect(next.spellcasting?.byClass?.wizard?.prepared ?? []).not.toContain('magic-missile');
  });
});

describe('SpellsPage — Arcane Trickster Mage Hand', () => {
  it('shows Mage Hand as checked and locked (cannot be unchecked)', () => {
    renderStatefulPage({
      level: 3,
      classes: [{ id: 'rogue', level: 3, subclassId: 'arcaneTrickster' }],
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Mage Hand is treated as chosen (counted against the cap) and locked.
    const mageHand = screen.getByRole('checkbox', { name: /Mage Hand.*required/i });
    expect(mageHand).toBeChecked();
    expect(mageHand).toBeDisabled();
    // The chosen-cantrip count reflects the required Mage Hand (CalculatedValue
    // trigger shows 1); the count is split across elements, so query the button.
    expect(screen.getByRole('button', { name: /Cantrips chosen/ })).toHaveTextContent('1');
  });

  it('persists Mage Hand once the user chooses another cantrip', () => {
    const { onChange } = renderStatefulPage({
      level: 3,
      classes: [{ id: 'rogue', level: 3, subclassId: 'arcaneTrickster' }],
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Choosing a different cantrip writes the effective set (incl. Mage Hand).
    fireEvent.click(screen.getByRole('checkbox', { name: /Fire Bolt/ }));
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.spellcasting?.byClass?.rogue?.cantrips).toContain('mage-hand');
    expect(next.spellcasting?.byClass?.rogue?.cantrips).toContain('fire-bolt');
  });
});

describe('SpellsPage — always-prepared feature spells', () => {
  it('renders a Ranger\'s Hunter\'s Mark as locked and outside the prepared cap', () => {
    const { onChange } = renderStatefulPage({
      level: 1,
      classes: [{ id: 'ranger', level: 1 }],
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Hunter's Mark is checked, locked, and labelled "always prepared".
    const huntersMark = screen.getByRole('checkbox', { name: /Hunter.s Mark.*always prepared/i });
    expect(huntersMark).toBeChecked();
    expect(huntersMark).toBeDisabled();
    // The always-prepared note names it.
    // The names are tooltip triggers now, so match on the paragraph's combined text.
    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && /Always prepared.*Hunter.s Mark/i.test(el.textContent ?? '')),
    ).toBeInTheDocument();
    // The discretionary prepared count excludes it (starts at 0 of the cap).
    expect(screen.getByRole('button', { name: /Prepared chosen/ })).toHaveTextContent('0');
    // Clicking the locked row does not write it into the prepared set.
    fireEvent.click(huntersMark);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a manually-stored always-prepared spell no longer consumes the cap', () => {
    // A level-1 Ranger whose stored prepared set includes Hunter's Mark: it must
    // be treated as always-prepared (locked, uncounted), freeing the full cap.
    renderStatefulPage({
      level: 1,
      classes: [{ id: 'ranger', level: 1 }],
      spellcasting: { byClass: { ranger: { prepared: ['hunter-s-mark'] } } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Still shows 0 discretionary prepared despite the stored entry.
    expect(screen.getByRole('button', { name: /Prepared chosen/ })).toHaveTextContent('0');
  });
});

describe('SpellsPage — Wizard focus options', () => {
  it('lists both Arcane Focus and Spellbook', () => {
    renderStatefulPage(wizardLevel5);
    // A prior test may have persisted a non-Summary last sub-tab; the focus
    // lives on Summary, so select it explicitly.
    fireEvent.click(screen.getByRole('tab', { name: 'Summary' }));
    expect(screen.getByText('Arcane Focus or Spellbook')).toBeInTheDocument();
  });
});

describe('SpellsPage — Bard Magical Secrets', () => {
  it('a level-10 Bard can browse Wizard-list spells (Magical Secrets)', () => {
    renderStatefulPage({ level: 10, classes: [{ id: 'bard', level: 10 }] });
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    // Fireball is a Wizard spell not on the Bard list; Magical Secrets exposes it.
    expect(screen.getByText('Fireball')).toBeInTheDocument();
  });

  it('a level-9 Bard cannot see Wizard-only spells', () => {
    renderStatefulPage({ level: 9, classes: [{ id: 'bard', level: 9 }] });
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    expect(screen.queryByText('Fireball')).not.toBeInTheDocument();
  });
});

describe('SpellsPage — multiclass (Stage M5)', () => {
  // Wizard 3 / Warlock 2: a Spellcasting class (Wizard, combined pool) AND a
  // Pact Magic class (Warlock, separate pool). Two per-class DCs (Int, Cha).
  const wizardWarlock: Partial<Character> = {
    level: 5,
    classes: [
      { id: 'wizard', level: 3 },
      { id: 'warlock', level: 2 },
    ],
    abilities: { str: 8, dex: 14, con: 13, int: 16, wis: 10, cha: 15 },
  };

  it('shows a per-class DC/attack block with two caster classes on Summary', () => {
    renderStatefulPage(wizardWarlock);
    fireEvent.click(screen.getByRole('tab', { name: 'Summary' }));
    // Two per-class Save DC triggers, one per caster class.
    expect(screen.getByRole('button', { name: /Wizard Spell Save DC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Warlock Spell Save DC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wizard Spell Attack Bonus/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Warlock Spell Attack Bonus/ })).toBeInTheDocument();
  });

  it('shows the combined Spellcasting pool AND the separate Pact Magic pool on Slots', () => {
    renderStatefulPage(wizardWarlock);
    // The combined (Wizard) pool has a level-1 available tracker.
    openSlots();
    expect(screen.getByRole('button', { name: /Level 1 available/ })).toBeInTheDocument();
    // The separate Pact Magic pool is tracked alongside it.
    expect(
      screen.getByRole('button', { name: /Pact Magic \(level \d+\) available/ }),
    ).toBeInTheDocument();
  });

  // Fighter 3 / Wizard 2: the PRIMARY class (classes[0]) is a non-caster, but
  // the Wizard is an active caster — the Prepared tab must still offer the
  // Wizard's own cantrip/prepared picker (per-class, not primary-only).
  const fighterWizard: Partial<Character> = {
    level: 5,
    classes: [
      { id: 'fighter', level: 3 },
      { id: 'wizard', level: 2 },
    ],
    abilities: { str: 15, dex: 14, con: 13, int: 16, wis: 10, cha: 8 },
  };

  it('shows the Wizard prepared/cantrip pickers for a non-caster-primary multiclass', () => {
    renderStatefulPage(fighterWizard);
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // The Wizard section is labelled and its spellbook/cantrip pickers render
    // (a Wizard scribes + prepares), not an empty primary-class picker.
    expect(screen.getByText(/Wizard — Cantrips/)).toBeInTheDocument();
    expect(screen.getByText(/Wizard — Prepared spells/)).toBeInTheDocument();
    expect(screen.getByText(/Wizard — Spellbook/)).toBeInTheDocument();
    // A Wizard cantrip is offered for selection.
    expect(screen.getByRole('checkbox', { name: /Fire Bolt/ })).toBeInTheDocument();
  });

  it('writes a per-class prepared edit under byClass[wizard]', () => {
    const { onChange } = renderStatefulPage({
      ...fighterWizard,
      spellcasting: { byClass: { wizard: { spellbook: ['magic-missile'] } } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Magic Missile appears in both the prepared picker and the spellbook; scope
    // to the Wizard Prepared spells section.
    const preparedSection = screen.getByText(/Wizard — Prepared spells/).closest('div')!;
    fireEvent.click(within(preparedSection).getByRole('checkbox', { name: /Magic Missile/ }));
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.spellcasting?.byClass?.wizard?.prepared).toContain('magic-missile');
  });

  // The combined Spell slots tracker must be sized by MAX capacity, not by
  // unexpended availability: spending the top-level slot must NOT remove its
  // tracker nor trigger the "No spell slots yet" empty state (loop-bound bug).
  const wizardSorcerer: Partial<Character> = {
    level: 4,
    classes: [
      { id: 'wizard', level: 2 },
      { id: 'sorcerer', level: 2 },
    ],
    abilities: { str: 8, dex: 14, con: 13, int: 16, wis: 10, cha: 15 },
  };

  it('keeps the combined top-slot tracker visible after it is spent', () => {
    // Combined caster level 4 → top slots are level 2. Pre-expend every level-2
    // slot so availability-based sizing would hide the row.
    renderStatefulPage({
      ...wizardSorcerer,
      spellcasting: { slotsExpended: { 2: 99 } },
    });
    // The level-2 tracker still renders (sized by max capacity) ...
    openSlots();
    expect(screen.getByRole('button', { name: /Level 2 available/ })).toBeInTheDocument();
    // ... and the pool does not collapse into the empty state.
    expect(screen.queryByText('No spell slots at your level')).not.toBeInTheDocument();
  });
});

describe('SpellsPage — Browse filtering', () => {
  it('filters the class list by level and shows an effect summary', () => {
    renderStatefulPage(wizardLevel5);
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    // Browse rows carry the short description, now a bounded slice of the real
    // PHB effect prose (catalog rebuild). Fireball's description opens with its
    // verbatim effect text.
    expect(
      screen.getByText(/A bright streak flashes from you to a point/i),
    ).toBeInTheDocument();
    // Filter to cantrips only; Fireball (level 3) should drop out.
    fireEvent.change(screen.getByLabelText('Filter by spell level'), {
      target: { value: '0' },
    });
    expect(screen.queryByText('Fireball')).not.toBeInTheDocument();
    expect(screen.getByText('Fire Bolt')).toBeInTheDocument();
  });

  it('collapses every level by default and cites where the text comes from', () => {
    renderStatefulPage(wizardLevel5);
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    const headers = screen.getAllByRole('button', { name: /^(Cantrips|Level \d) \(\d+\)$/ });
    expect(headers.length).toBeGreaterThan(1);
    for (const h of headers) expect(h).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/Player's Handbook \(2024\), Chapter 7: Spells, "Spell Descriptions"/)).toBeInTheDocument();
  });

  it('shows the full spell text, components and duration', () => {
    renderStatefulPage(wizardLevel5);
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    const row = screen.getByTestId('browse-spell-fireball');
    // The higher-level addendum is past the old 160-character snippet.
    expect(within(row).getByText('Using a Higher-Level Spell Slot.')).toBeInTheDocument();
    expect(row).toHaveTextContent('Components: V, S, M (a ball of bat guano and sulfur)');
    expect(row).toHaveTextContent('Duration: Instantaneous');
  });

  it('searches names and full text, and opens the levels that match', () => {
    renderStatefulPage(wizardLevel5);
    fireEvent.click(screen.getByRole('tab', { name: 'Add spells' }));
    const search = screen.getByRole('searchbox', { name: 'Search spells' });
    fireEvent.change(search, { target: { value: 'fireb' } });
    expect(screen.getByTestId('browse-spell-fireball')).toBeInTheDocument();
    expect(screen.queryByTestId('browse-spell-fire-bolt')).toBeNull();
    for (const h of screen.getAllByRole('button', { name: /^(Cantrips|Level \d) \(\d+\)$/ })) {
      expect(h).toHaveAttribute('aria-expanded', 'true');
    }
    // Words that only appear in the text or the material component still find it.
    fireEvent.change(search, { target: { value: 'flammable objects' } });
    expect(screen.getByTestId('browse-spell-fireball')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'bat guano' } });
    expect(screen.getByTestId('browse-spell-fireball')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'zzzz-no-such-spell' } });
    expect(screen.getByText(/No spell on your class list mentions "zzzz-no-such-spell"/)).toBeInTheDocument();
  });
});

describe('SpellsPage — class spell list legality', () => {
  const clericWithStray: Partial<Character> = {
    level: 1,
    classes: [{ id: 'cleric', level: 1 }],
    spellcasting: {
      byClass: {
        // Fireball is a Wizard/Sorcerer spell: not on the Cleric list and above level 1.
        cleric: { cantrips: ['sacred-flame', 'fire-bolt'], prepared: ['cure-wounds', 'fireball'] },
      },
    },
  };

  it('warns about picks that are not on the class list and ignores them in the counts', () => {
    renderStatefulPage(clericWithStray);
    const notice = screen.getByTestId('illegal-spells-notice');
    expect(notice).toHaveTextContent('2 selected spells are not on your class');
    expect(notice).toHaveTextContent('Fireball');
    expect(notice).toHaveTextContent('Fire Bolt');
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // Only Cure Wounds counts as prepared; Fireball is ignored.
    expect(screen.getByRole('button', { name: /Prepared chosen/ })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Cantrips chosen/ })).toHaveTextContent('1');
  });

  it('removes the illegal picks in one click and keeps the legal ones', () => {
    const { onChange } = renderStatefulPage(clericWithStray);
    fireEvent.click(screen.getByRole('button', { name: /^Remove them/ }));
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.spellcasting?.byClass?.cleric).toEqual({ cantrips: ['sacred-flame'], prepared: ['cure-wounds'] });
    expect(screen.queryByTestId('illegal-spells-notice')).toBeNull();
  });

  it('shows no notice when every pick is on the class list', () => {
    renderStatefulPage({
      level: 1,
      classes: [{ id: 'cleric', level: 1 }],
      spellcasting: { byClass: { cleric: { cantrips: ['sacred-flame'], prepared: ['bless'] } } },
    });
    expect(screen.queryByTestId('illegal-spells-notice')).toBeNull();
  });

  it('offers only Cleric-list spells in the Prepared tab', () => {
    renderStatefulPage({ level: 1, classes: [{ id: 'cleric', level: 1 }] });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    expect(screen.queryByRole('checkbox', { name: /Fireball/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Magic Missile/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /^Bless/ })).toBeInTheDocument();
  });
});

describe('SpellsPage - Wizard spellbook free allowance', () => {
  // PHB 2024 Wizard "Spellbook": six level 1 spells, plus two per Wizard level after 1.
  const level1Wizard = (n: number): Partial<Character> => ({
    level: 1,
    classes: [{ id: 'wizard', level: 1 }],
    spellcasting: {
      byClass: {
        wizard: {
          spellbook: spellsForClass('wizard')
            .filter((s) => s.level === 1)
            .slice(0, n)
            .map((s) => s.id),
        },
      },
    },
  });

  it('shows the free allowance with its breakdown and no note at the allowance', () => {
    renderStatefulPage(level1Wizard(6));
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    expect(screen.getByRole('button', { name: /^Free spellbook spells:/ })).toHaveTextContent('6');
    expect(screen.queryByTestId('spellbook-over-allowance')).toBeNull();
  });

  it('adds two free spells per Wizard level after 1', () => {
    renderStatefulPage({
      ...wizardLevel5,
      spellcasting: { byClass: { wizard: { spellbook: ['magic-missile'] } } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    // 6 + 2 x 4 = 14.
    expect(screen.getByRole('button', { name: /^Free spellbook spells:/ })).toHaveTextContent('14');
  });

  it('notes, but does not block, a spellbook over the free allowance', () => {
    renderStatefulPage(level1Wizard(8));
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    expect(screen.getByTestId('spellbook-over-allowance')).toHaveTextContent(
      /2 spells are beyond your free allowance/,
    );
    // Still free to scribe another.
    const box = screen
      .getAllByRole('checkbox', { name: /./ })
      .find((c) => !(c as HTMLInputElement).checked && !(c as HTMLInputElement).disabled);
    expect(box).toBeDefined();
  });
});

describe('SpellsPage - Summary holds slots and known spells', () => {
  it('has no Slots tab; slots are on the Summary', () => {
    renderStatefulPage(wizardLevel5);
    expect(screen.queryByRole('tab', { name: 'Slots' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Summary' })).toBeInTheDocument();
    openSlots();
    expect(screen.getByRole('button', { name: /Level 1 available/ })).toBeInTheDocument();
  });

  it('lists known cantrips and prepared spells on the Summary, with required and always-prepared tags', () => {
    renderStatefulPage({
      ...wizardLevel5,
      spellcasting: {
        byClass: {
          wizard: {
            cantrips: ['fire-bolt', 'mage-hand'],
            spellbook: ['magic-missile', 'shield'],
            prepared: ['magic-missile'],
          },
        },
      },
    });
    const cantrips = screen.getByRole('list', { name: 'Wizard cantrips' });
    expect(within(cantrips).getByText('Fire Bolt')).toBeInTheDocument();
    expect(within(cantrips).getByText('Mage Hand')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cantrips (2)' })).toBeInTheDocument();
    const prepared = screen.getByRole('list', { name: 'Wizard level 1 prepared spells' });
    expect(within(prepared).getByText('Magic Missile')).toBeInTheDocument();
    // A spell in the book but not prepared is not listed.
    expect(within(prepared).queryByText('Shield')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Prepared spells (1)' })).toBeInTheDocument();
  });

  it('shows friendly empty states and a button to the Prepared tab', () => {
    renderStatefulPage({ level: 1, classes: [{ id: 'wizard', level: 1 }] });
    expect(screen.getByText('No cantrips chosen yet.')).toBeInTheDocument();
    expect(screen.getByText('No spells prepared yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change spells on the Prepared tab' }));
    expect(screen.getByTestId('prepared-counter')).toBeInTheDocument();
  });

  it('opens an old #spells/slots link or saved Slots tab on the Summary', () => {
    localStorage.setItem('lastSubTab:spells', 'slots');
    render(
      <SpellsPage
        character={{ ...createCharacter('Caster'), ...wizardLevel5 }}
        onChange={vi.fn()}
        subTab="slots"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Summary', selected: true })).toBeInTheDocument();
    openSlots();
    expect(screen.getByRole('button', { name: /Level 1 available/ })).toBeInTheDocument();
  });});
describe('SpellsPage - counter chips and collapsed slots (simplicity pass 2 items 13 and 34)', () => {
  it('shows Prepared and Cantrips as chips with the counts as breakdowns, and the rule in a tooltip', () => {
    renderStatefulPage(wizardLevel5);
    fireEvent.click(screen.getByRole('tab', { name: 'Prepared' }));
    const prepared = screen.getByTestId('prepared-counter');
    expect(prepared).toHaveTextContent(/^Prepared\s*\d+\s*\/\s*of\s*\d+$/);
    expect(within(prepared).getByRole('button', { name: /Prepared chosen/ })).toBeInTheDocument();
    expect(within(prepared).getByRole('button', { name: /Prepared spells/ })).toBeInTheDocument();
    fireEvent.click(within(prepared).getByRole('button', { name: 'Prepared' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(/do not count/);
    expect(screen.getByTestId('cantrips-counter')).toHaveTextContent(/^Cantrips/);
    expect(document.body.textContent).not.toMatch(/Known cantrips|not counted against the cap/);
  });

  it('starts with Spell slots collapsed and opens them on request', () => {
    localStorage.clear();
    renderStatefulPage(wizardLevel5);
    const toggle = screen.getByRole('button', { name: 'Spell slots' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});
