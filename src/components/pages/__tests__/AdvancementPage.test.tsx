import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { AdvancementPage } from '../AdvancementPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { COMPLETE_ORIGIN } from '../../../test-utils/complete-origin';

// The rarely used cards sit in the folded "More" area; most tests here read them, so start it open.
beforeEach(() => localStorage.setItem('dnd-collapse-adv-more', 'true'));
afterEach(() => localStorage.clear());

/**
 * Component tests for the Advancement tab (Stage A6a). They assert the UI wires
 * the pure advancement logic correctly; the rules themselves are covered by the
 * logic + golden suites. No rule is recomputed in a test.
 */

/** Stateful harness so onChange-driven updates persist across renders. */
function renderStateful(overrides: Partial<Character> = {}, now: () => number = () => 1000) {
  const onChange = vi.fn();
  let latest: Character = { ...createCharacter('Tester'), ...overrides };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <AdvancementPage
        character={character}
        now={now}
        onChange={(next) => {
          onChange(next);
          latest = next;
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
  return { onChange, get: () => latest };
}

/** A level-4 Fighter (d10) with Con 14 (+2). */
function fighter4(): Partial<Character> {
  return {
    level: 4,
    classes: [{ id: 'fighter', level: 4 }],
    abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
  };
}

describe('AdvancementPage — level & mode', () => {
  it('shows the level read-only with Proficiency Bonus (no raw level editor)', () => {
    renderStateful(fighter4());
    expect(screen.getByTestId('adv-level')).toHaveTextContent('4');
    expect(screen.queryByRole('spinbutton', { name: 'Level' })).toBeNull();
    // PB at level 4 is +2 (shown as a CalculatedValue trigger displaying "+2").
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('disables Undo last level-up at level 1', () => {
    renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    expect(screen.getByRole('button', { name: 'Undo last level-up' })).toBeDisabled();
  });

  it('undoes a level-up only after the confirmation, which lists what goes', () => {
    const { get } = renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    fireEvent.click(screen.getByRole('button', { name: 'Level up (fixed HP)' }));
    expect(get().level).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Undo last level-up' }));
    const dialog = screen.getByRole('dialog', { name: 'Undo last level-up' });
    expect(dialog).toHaveTextContent('from level 2 to 1 (Fighter 2 to 1)');
    expect(within(dialog).getByTestId('level-undo-removals')).toHaveTextContent('Hit points gained at level 2 (fixed value)');
    // Cancel keeps everything.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(get().level).toBe(2);
    // Confirm applies it.
    fireEvent.click(screen.getByRole('button', { name: 'Undo last level-up' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Undo last level-up' })).getByRole('button', { name: 'Undo level-up' }));
    expect(get().level).toBe(1);
    expect(get().classes?.[0].level).toBe(1);
    expect(get().advancement?.levels ?? []).toEqual([]);
  });

  it('links a chosen subclass to Class & Features to change it', () => {
    renderStateful({ level: 3, classes: [{ id: 'fighter', level: 3, subclassId: 'champion' }] });
    const list = screen.getByTestId('adv-subclasses');
    expect(list).toHaveTextContent('Fighter subclass Champion');
    expect(within(list).getByRole('link', { name: 'Change on Class & Features' })).toHaveAttribute('href', '#character/build');
  });

  it('defaults to milestone mode (no XP controls shown)', () => {
    renderStateful(fighter4());
    expect(screen.getByRole('tab', { name: 'Milestone' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText('Experience Points')).not.toBeInTheDocument();
  });

  it('switching to XP mode reveals the XP entry and permitted level', () => {
    const { get } = renderStateful(fighter4());
    fireEvent.click(screen.getByRole('tab', { name: 'XP' }));
    expect(get().advancement?.leveling?.mode).toBe('xp');
    expect(screen.getByLabelText('Experience Points')).toBeInTheDocument();
  });
});

describe('AdvancementPage — XP permits, never auto-levels', () => {
  it('milestone mode permits a level-up regardless of XP', () => {
    renderStateful(fighter4());
    // The fixed-HP level-up button is enabled under milestone.
    expect(screen.getByRole('button', { name: 'Level up (fixed HP)' })).not.toBeDisabled();
  });

  it('XP mode blocks level-up below the next threshold and permits it once met', () => {
    // Level 4 → level 5 needs 6500 XP total (PHB). Start just below.
    const { get } = renderStateful({
      ...fighter4(),
      advancement: { leveling: { mode: 'xp', xp: 6499 } },
    });
    expect(screen.getByRole('button', { name: 'Level up (fixed HP)' })).toBeDisabled();
    // Raise XP to the threshold.
    fireEvent.change(screen.getByLabelText('Experience Points'), { target: { value: '6500' } });
    expect(get().advancement?.leveling?.xp).toBe(6500);
    expect(screen.getByRole('button', { name: 'Level up (fixed HP)' })).not.toBeDisabled();
    // Crossing the threshold does NOT auto-level: level stays 4 until applied.
    expect(get().level).toBe(4);
  });

  it('applying a level-up advances exactly one level and logs it', () => {
    const { get } = renderStateful(fighter4(), () => 2000);
    fireEvent.click(screen.getByRole('button', { name: 'Level up (fixed HP)' }));
    expect(get().level).toBe(5);
    const log = get().advancement?.log ?? [];
    expect(log.some((e) => e.kind === 'level-up' && e.level === 5)).toBe(true);
    expect(log.some((e) => e.kind === 'hp' && e.level === 5)).toBe(true);
  });
});

describe('AdvancementPage — per-level HP choice + breakdown', () => {
  it('shows the HP max as a CalculatedValue and records a fixed choice', () => {
    const { get } = renderStateful(fighter4());
    // Fighter d10, levels 1-4 fixed: 10 + 3*6 = 28 Hit-Dice; + Con 2*4 = 8 → 36.
    const hpTrigger = screen.getByRole('button', { name: /Hit Point maximum:/ });
    expect(hpTrigger).toHaveTextContent('36');
    // Record a fixed HP choice for the current level.
    fireEvent.click(screen.getByRole('button', { name: 'Take fixed value' }));
    const rec = (get().advancement?.levels ?? []).find((l) => l.level === 4);
    expect(rec?.hp).toEqual({ mode: 'fixed', value: 6 }); // d10 fixed = 6
  });

  it('records a rolled HP choice for the CURRENT level without leveling up (milestone)', () => {
    // Regression for B1: in milestone mode a level-up is always permitted, but
    // the Hit Points card's "Roll the Hit Die" button must RE-RECORD the current
    // level's HP (a correction), NOT advance the character a level.
    const { get } = renderStateful(fighter4());
    // Open the current-level roller from the Hit Points card.
    fireEvent.click(screen.getByRole('button', { name: 'Roll the Hit Die' }));
    fireEvent.click(screen.getByRole('button', { name: /Roll d10/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Record HP' }));
    // Level is unchanged; the roll is recorded against the CURRENT level (4).
    expect(get().level).toBe(4);
    const rec = (get().advancement?.levels ?? []).find((l) => l.level === 4);
    expect(rec?.hp?.mode).toBe('rolled');
    expect(rec?.hp?.value).toBeGreaterThanOrEqual(1);
    expect(rec?.hp?.value).toBeLessThanOrEqual(10);
    // No level-5 record was created.
    expect((get().advancement?.levels ?? []).some((l) => l.level === 5)).toBe(false);
  });

  it('records a rolled HP choice via the Hit-Die dialog on level-up', () => {
    const { get } = renderStateful(fighter4());
    // Under milestone a level-up is permitted, so rolling HP applies the level-up
    // and records the roll for the NEW level (5). Open the roller, resolve the
    // auto-roll, then record.
    fireEvent.click(screen.getByRole('button', { name: 'Level up (roll HP)' }));
    fireEvent.click(screen.getByRole('button', { name: /Roll d10/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Record HP' }));
    expect(get().level).toBe(5);
    const rec = (get().advancement?.levels ?? []).find((l) => l.level === 5);
    expect(rec?.hp?.mode).toBe('rolled');
    expect(rec?.hp?.value).toBeGreaterThanOrEqual(1);
    expect(rec?.hp?.value).toBeLessThanOrEqual(10);
  });
});

describe('AdvancementPage — next-level preview flags', () => {
  it('flags the subclass choice at level 3 (Fighter at level 2)', () => {
    renderStateful({ level: 2, classes: [{ id: 'fighter', level: 2 }] });
    expect(within(screen.getByText(/Advancing to level 3/).closest('div')!).getByText('Choose a subclass')).toBeInTheDocument();
  });

  it('flags a feat slot opening at level 4 (Fighter at level 3)', () => {
    renderStateful({ level: 3, classes: [{ id: 'fighter', level: 3 }] });
    expect(screen.getByRole('button', { name: /A feat slot opens/ })).toBeInTheDocument();
  });

  it('flags a Proficiency Bonus change at level 5 (character at level 4)', () => {
    renderStateful(fighter4());
    expect(screen.getByText(/Proficiency Bonus rises to \+3/)).toBeInTheDocument();
  });
});

describe('AdvancementPage — choices pending', () => {
  it('shows an UNFILLED feat slot as a pending choice (A6b)', () => {
    // Fighter level 4 has one asi-marker (level 4); with no feat taken it is a
    // pending choice. (The slot itself is filled via the Feats section — A6b.)
    renderStateful(fighter4());
    expect(screen.getByText(/Feat not chosen for level 4/)).toBeInTheDocument();
  });

  it('drops the feat from To do once a feat fills the slot (A6b)', () => {
    renderStateful({
      ...fighter4(),
      advancement: {
        feats: [{ featId: 'ability-score-improvement', level: 4, abilityIncreases: { str: 2 } }],
      },
    });
    expect(screen.queryByText(/Feat not chosen for level 4/)).not.toBeInTheDocument();
  });

  it('flags the subclass as pending at or above the subclass level', () => {
    renderStateful({ level: 3, classes: [{ id: 'fighter', level: 3 }] });
    expect(screen.getByText(/Subclass not chosen/)).toBeInTheDocument();
  });
});

describe('AdvancementPage — audit log', () => {
  it('records level-ups and HP choices, and clears via the confirm dialog', () => {
    const { get } = renderStateful(fighter4(), () => 3000);
    // Level up to generate log entries.
    fireEvent.click(screen.getByRole('button', { name: 'Level up (fixed HP)' }));
    // Open the log entries.
    fireEvent.click(screen.getByRole('button', { name: /Show entries/ }));
    const list = screen.getByRole('list', { name: 'Level history entries' });
    expect(within(list).getByText(/Advanced to level 5/)).toBeInTheDocument();
    expect(within(list).getByText(/HP \+/)).toBeInTheDocument();
    // Clear the log: open the confirm (trigger ends with an ellipsis), then
    // confirm in the dialog.
    fireEvent.click(screen.getByRole('button', { name: /Clear log…/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear log' }));
    expect(get().advancement?.log).toBeUndefined();
  });
});

describe('AdvancementPage — multiclass add-a-class (M4)', () => {
  /** A level-4 Fighter with Dex 14 (so a Dex-based class prereq is met). */
  function fighterDex(): Partial<Character> {
    return {
      level: 4,
      classes: [{ id: 'fighter', level: 4 }],
      abilities: { str: 10, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
    };
  }

  it('renders the add-a-class control with the current build', () => {
    renderStateful(fighterDex());
    expect(screen.getByLabelText('New class to add a level in')).toBeInTheDocument();
    expect(screen.getByTestId('mc-current-build')).toHaveTextContent('Fighter 4');
  });

  it('disables a prereq-failing class when the house rule is off', () => {
    renderStateful(fighterDex());
    const select = screen.getByLabelText('New class to add a level in');
    // Wizard needs Int 13; the Fighter has Int 10, so it fails and is disabled.
    const wizardOption = within(select).getByRole('option', { name: /Wizard/ }) as HTMLOptionElement;
    expect(wizardOption.disabled).toBe(true);
    // Rogue needs Dex 13; Dex 14 meets it, so it is NOT disabled.
    const rogueOption = within(select).getByRole('option', { name: /Rogue/ }) as HTMLOptionElement;
    expect(rogueOption.disabled).toBe(false);
  });

  it('makes a prereq-failing class selectable-with-warning when the house rule is on', () => {
    const { get } = renderStateful({
      ...fighterDex(),
      houseRules: { allowIllegalMulticlass: true },
    });
    const select = screen.getByLabelText('New class to add a level in');
    const wizardOption = within(select).getByRole('option', { name: /Wizard/ }) as HTMLOptionElement;
    // Now selectable, and labelled as a house-rule option.
    expect(wizardOption.disabled).toBe(false);
    expect(wizardOption.textContent).toMatch(/optional rule/);
    // Selecting it surfaces the warning note and a preview of the resulting build.
    fireEvent.change(select, { target: { value: 'wizard' } });
    expect(screen.getByText(/does not meet the multiclass prerequisite/)).toBeInTheDocument();
    expect(screen.getByTestId('mc-result-build')).toHaveTextContent('Fighter 4 / Wizard 1');
    // Apply the level: the new class is appended at level 1 and the total rises.
    fireEvent.click(screen.getByRole('button', { name: 'Add level (fixed HP)' }));
    expect(get().classes).toEqual([
      { id: 'fighter', level: 4 },
      { id: 'wizard', level: 1 },
    ]);
    expect(get().level).toBe(5);
  });

  it('adds a level in a prereq-met NEW class and appends it at level 1', () => {
    const { get } = renderStateful(fighterDex(), () => 4000);
    const select = screen.getByLabelText('New class to add a level in');
    // Rogue (Dex 14 meets the prereq) is selectable.
    fireEvent.change(select, { target: { value: 'rogue' } });
    expect(screen.getByTestId('mc-result-build')).toHaveTextContent('Fighter 4 / Rogue 1');
    fireEvent.click(screen.getByRole('button', { name: 'Add level (fixed HP)' }));
    expect(get().classes).toEqual([
      { id: 'fighter', level: 4 },
      { id: 'rogue', level: 1 },
    ]);
    expect(get().level).toBe(5);
    // A level-up log entry names the multiclass.
    const log = get().advancement?.log ?? [];
    expect(log.some((e) => e.kind === 'level-up' && /Rogue/.test(e.detail))).toBe(true);
  });

  /** A Fighter 5 / Wizard 1 multiclass build (d10 / d6), Dex & Int 14. */
  function fighterWizard(): Partial<Character> {
    return {
      level: 6,
      classes: [
        { id: 'fighter', level: 5 },
        { id: 'wizard', level: 1 },
      ],
      abilities: { str: 10, dex: 14, con: 14, int: 14, wis: 10, cha: 10 },
    };
  }

  it('offers a class-to-advance picker for a multiclass character and advances the chosen held class', () => {
    const { get } = renderStateful(fighterWizard(), () => 5000);
    // The picker lists both held classes; the main Level-up button advances the
    // one selected, NOT always the primary.
    const picker = screen.getByLabelText('Class to advance');
    fireEvent.change(picker, { target: { value: 'wizard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Level up (fixed HP)' }));
    expect(get().classes).toEqual([
      { id: 'fighter', level: 5 },
      { id: 'wizard', level: 2 }, // the SECONDARY class gained the level
    ]);
    expect(get().level).toBe(7);
    const log = get().advancement?.log ?? [];
    expect(log.some((e) => e.kind === 'level-up' && /Wizard/.test(e.detail))).toBe(true);
  });

  it('offers fixed HP only for a multiclass level-up (no roll-HP button)', () => {
    renderStateful(fighterWizard());
    // Multiclass HP max is fixed-only until M5, so no roll-HP button is shown for
    // the level-up action or the add-a-class control.
    expect(screen.getByRole('button', { name: 'Level up (fixed HP)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Level up (roll HP)' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add level (roll HP)' })).not.toBeInTheDocument();
  });
});

describe('AdvancementPage Expertise', () => {
  it('lists owed Expertise in To do and records picks on the skill', () => {
    const { get } = renderStateful({
      level: 1,
      classes: [{ id: 'rogue', level: 1 }],
      skills: { stealth: { proficient: true }, perception: { proficient: true } },
    });
    const pending = screen.getByTestId('pending-expertise');
    expect(pending).toHaveTextContent('Choose 2 more Expertise skills');
    fireEvent.click(within(pending).getByRole('checkbox', { name: 'Stealth' }));
    expect(get().skills?.stealth?.expertise).toBe(true);
    expect(screen.getByTestId('pending-expertise')).toHaveTextContent('Choose 1 more Expertise skill ');
    fireEvent.click(within(screen.getByTestId('pending-expertise')).getByRole('checkbox', { name: 'Perception' }));
    expect(screen.queryByTestId('pending-expertise')).toBeNull();
  });

  it('shows a non-blocking note when more Expertise is marked than granted', () => {
    renderStateful({
      level: 1,
      classes: [{ id: 'rogue', level: 1 }],
      skills: {
        stealth: { proficient: true, expertise: true },
        perception: { proficient: true, expertise: true },
        insight: { proficient: true, expertise: true },
      },
    });
    expect(screen.queryByTestId('pending-expertise')).toBeNull();
    expect(screen.getByTestId('expertise-over-note')).toBeInTheDocument();
  });
});
describe('AdvancementPage class-feature choices', () => {
  it('counts owed class choices in To do and shows the Class Choices card', () => {
    renderStateful({ ...COMPLETE_ORIGIN, level: 2, classes: [{ id: 'sorcerer', level: 2, skillChoices: ['arcana', 'deception'] }] });
    expect(screen.getByRole('heading', { name: /To do \(3\)/ })).toBeInTheDocument(); // Metamagic + Sorcerer cantrips + prepared spells (Spells page); unrecorded HP uses the fixed value (AS-11)
    expect(screen.getByRole('heading', { name: /Class Choices \(1\)/ })).toBeInTheDocument();
    const item = screen.getByTestId('pending-choice-sorcerer.metamagic');
    fireEvent.click(within(item).getByRole('checkbox', { name: 'Careful Spell' }));
    fireEvent.click(within(screen.getByTestId('pending-choice-sorcerer.metamagic')).getByRole('checkbox', { name: 'Quickened Spell' }));
    expect(screen.queryByTestId('pending-choice-sorcerer.metamagic')).toBeNull();
    expect(screen.getByRole('heading', { name: /To do \(2\)/ })).toBeInTheDocument();
  });
});

describe('AdvancementPage spell legality', () => {
  it('lists spell picks that are not on the class list as a pending item', () => {
    renderStateful({
      level: 1,
      classes: [{ id: 'cleric', level: 1 }],
      spellcasting: { byClass: { cleric: { cantrips: ['sacred-flame'], prepared: ['fireball'] } } },
    });
    const item = screen.getByTestId('pending-illegal-spells');
    expect(item).toHaveTextContent('1 selected spell is not on your class');
    expect(item).toHaveTextContent('Fireball');
  });

  it('shows no illegal-spell item when every pick is on the class list', () => {
    renderStateful({
      level: 1,
      classes: [{ id: 'cleric', level: 1 }],
      spellcasting: { byClass: { cleric: { cantrips: ['sacred-flame'], prepared: ['bless'] } } },
    });
    expect(screen.queryByTestId('pending-illegal-spells')).toBeNull();
  });
});

describe('AdvancementPage - Progression Advisor subclass link', () => {
  it('links the "Choose a subclass" suggestion to Class & Features', () => {
    renderStateful({ level: 3, classes: [{ id: 'fighter', level: 3 }] });
    const advisor = screen.getByRole('list', { name: 'Advisor suggestions' });
    expect(within(advisor).getByText('Choose a Fighter subclass')).toBeInTheDocument();
    expect(within(advisor).getByRole('link', { name: 'Choose on Class & Features' })).toHaveAttribute(
      'href',
      '#character/build',
    );
  });

  it('shows no subclass link once a subclass is chosen', () => {
    renderStateful({
      level: 3,
      classes: [{ id: 'fighter', level: 3, subclassId: 'champion' }],
    });
    // No subclass suggestion or pending row (the card may still link class skills to the same page).
    expect(screen.queryByText('Choose a Fighter subclass')).toBeNull();
    expect(screen.queryByText(/Subclass not chosen/)).toBeNull();
  });
});

describe('AdvancementPage - jump bar', () => {
  const jump = () => within(screen.getByRole('navigation', { name: 'Advancement sections' }));

  it('links Level, Hit Points, Next level and Feats, each to an existing section', () => {
    renderStateful(fighter4());
    const expected: Array<[string, string]> = [
      ['Level', 'adv-section-level'],
      ['Hit Points', 'adv-section-hp'],
      ['Next level', 'adv-section-next-level'],
      ['Feats', 'adv-section-feats'],
    ];
    for (const [name, id] of expected) {
      expect(jump().getByRole('link', { name })).toBeInTheDocument();
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it('shows the Choices link only when the character has class choices, and it targets the Class Choices card', () => {
    renderStateful(fighter4());
    expect(jump().queryByRole('link', { name: 'Choices' })).toBeNull();
    expect(document.getElementById('adv-section-class-choices')).toBeNull();
  });

  it('shows the Choices link for a Sorcerer with Metamagic choices and scrolls to the card', () => {
    renderStateful({ level: 2, classes: [{ id: 'sorcerer', level: 2 }] });
    const link = jump().getByRole('link', { name: 'Choices' });
    const target = document.getElementById('adv-section-class-choices')!;
    expect(target).not.toBeNull();
    const scroll = vi.fn();
    target.scrollIntoView = scroll;
    fireEvent.click(link);
    expect(scroll).toHaveBeenCalled();
  });
});

describe('AdvancementPage - Progression Advisor action links', () => {
  const advisor = () => screen.getByRole('list', { name: 'Advisor suggestions' });

  it('links an open feat slot to the Feats section and scrolls and focuses it', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4, subclassId: 'champion' }] });
    const link = within(advisor()).getByRole('link', { name: 'Choose in Feats & ASIs' });
    const target = document.getElementById('adv-section-feats')!;
    expect(target).not.toBeNull();
    const scroll = vi.fn();
    target.scrollIntoView = scroll;
    fireEvent.click(link);
    expect(scroll).toHaveBeenCalled();
    expect(document.activeElement).toBe(target);
  });

  it('links "You can level up" to the Next level section', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4, subclassId: 'champion' }] });
    const link = screen.getAllByRole('link', { name: 'Go to Next level' })[0];
    const target = document.getElementById('adv-section-next-level')!;
    expect(target).not.toBeNull();
    fireEvent.click(link);
    expect(document.activeElement).toBe(target);
  });

  it('has no link on the informational Proficiency Bonus note', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4, subclassId: 'champion' }] });
    const item = within(advisor()).getByText(/raises your Proficiency Bonus|Next level raises/).closest('li')!;
    expect(within(item).queryByRole('link')).toBeNull();
  });

  it('every suggestion that names an action has a link', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4 }] });
    const items = within(advisor()).getAllByRole('listitem');
    for (const li of items) {
      const informational = /Proficiency Bonus/.test(li.textContent ?? '');
      expect(within(li).queryAllByRole('link').length > 0, li.textContent ?? '').toBe(!informational);
    }
  });
});

describe('AdvancementPage - layout', () => {
  it('has one combined Level and experience card that holds the Next level section', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4, subclassId: 'champion' }] });
    // No separate "Next level" section heading; it is a sub-heading inside the card.
    expect(screen.queryByRole('heading', { level: 3, name: 'Next level' })).toBeNull();
    const sub = screen.getByRole('heading', { level: 4, name: 'Next level' });
    const card = screen.getByRole('heading', { name: /Level and experience/ }).closest('div[class*="card"]')!;
    expect(card.contains(sub)).toBe(true);
    // The level-up buttons live in that same card.
    expect(within(card as HTMLElement).getByRole('button', { name: /Level up \(fixed HP\)/ })).toBeInTheDocument();
  });

  it('leads with Level and experience, then the To do checklist with its heading and intro', () => {
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4 }] });
    const pending = screen.getByRole('region', { name: /^To do \(/ });
    expect(pending).toBeInTheDocument();
    expect(within(pending).getByText('Pick here, or follow the link on each item.')).toBeInTheDocument();
    const level = screen.getByRole('heading', { name: /Level and experience/ });
    const hp = screen.getByRole('heading', { name: 'Hit Points' });
    expect(level.compareDocumentPosition(pending) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pending.compareDocumentPosition(hp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('keeps a quiet To do note after Level and experience when nothing is owed', () => {
    renderStateful({
      ...COMPLETE_ORIGIN,
      level: 1,
      classes: [{ id: 'barbarian', level: 1, skillChoices: ['athletics', 'perception'] }],
      weaponMasteries: ['greataxe', 'handaxe'],
    });
    const quiet = screen.getByRole('region', { name: /^To do \(0\)/ });
    expect(within(quiet).getByText('Nothing left to pick')).toBeInTheDocument();
    expect(screen.queryByText(/Action needed/)).toBeNull();
    const level = screen.getByRole('heading', { name: /Level and experience/ });
    expect(level.compareDocumentPosition(quiet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });});

describe('AdvancementPage - combined Progression card', () => {
  it('has one Progression card with "What to do now" and "Coming up", and no separate planner', () => {
    renderStateful({ level: 2, classes: [{ id: 'fighter', level: 2 }] });
    expect(screen.queryByRole('heading', { name: 'Advancement Planner' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Progression Advisor' })).toBeNull();
    const card = screen.getByRole('heading', { level: 3, name: 'Progression' }).closest('div[class*="card"]')!;
    expect(within(card as HTMLElement).getByRole('heading', { level: 4, name: 'What to do now' })).toBeInTheDocument();
    expect(within(card as HTMLElement).getByRole('heading', { level: 4, name: 'Coming up' })).toBeInTheDocument();
  });

  it('looks ahead to the next feat slot and the subclass choice', () => {
    renderStateful({ level: 2, classes: [{ id: 'fighter', level: 2 }] });
    const ahead = screen.getByRole('list', { name: 'Coming up' });
    expect(within(ahead).getByText(/Next feat slot: level 4/)).toBeInTheDocument();
    expect(within(ahead).getByText(/Subclass choice at level 3/)).toBeInTheDocument();
  });

  it('shows no "Coming up" at the level cap', () => {
    renderStateful({ level: 20, classes: [{ id: 'fighter', level: 20, subclassId: 'champion' }] });
    expect(screen.queryByRole('heading', { level: 4, name: 'Coming up' })).toBeNull();
  });
});

describe('AdvancementPage — every pending item says where to act', () => {
  it('links a missing Fighting Style, an open feat slot and an unrecorded HP level to their cards', () => {
    renderStateful({
      level: 4,
      classes: [{ id: 'fighter', level: 4 }],
      abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
      houseRules: { rolledHp: true },
    });
    const style = screen.getByTestId('pending-fighting-style-fighter');
    expect(style).toHaveTextContent('Pick one in the Fighting Style card on this page');
    expect(within(style).getByRole('link', { name: 'Go to Fighting Style' })).toHaveAttribute('href', '#advancement');
    expect(document.getElementById('adv-section-fighting-style')).not.toBeNull();
    const feat = screen.getByTestId('pending-feat-4');
    expect(within(feat).getByRole('link', { name: 'Go to Feats' })).toBeInTheDocument();
    expect(document.getElementById('adv-section-feats')).not.toBeNull();
    const hp = screen.getByTestId('pending-hp-2');
    expect(within(hp).getByRole('link', { name: 'Go to Hit Points' })).toBeInTheDocument();
    expect(document.getElementById('adv-section-hp')).not.toBeNull();
    expect(screen.queryByTestId('hp-fixed-note')).toBeNull();
  });

  it('without rolled HP, unrecorded HP levels are an info note, not a pending item (AS-11)', () => {
    renderStateful({
      level: 5,
      classes: [{ id: 'fighter', level: 5, subclassId: 'champion' }],
    });
    expect(screen.queryByTestId('pending-hp-2')).toBeNull();
    expect(screen.getByTestId('hp-fixed-note')).toHaveTextContent(
      'Levels 2-5 use the fixed Hit Point value (PHB 2024 "Gaining a Level").',
    );
  });
});


describe('AdvancementPage - multi-level award log', () => {
  it('renders every log row of a multi-level award (one timestamp) without duplicate-key errors', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const entries = [2, 3, 4].map((level) => ({ timestamp: 1000, kind: 'level-up' as const, level, detail: `Level {level}: HP +6 (fixed)` }));
    renderStateful({ level: 4, classes: [{ id: 'fighter', level: 4 }], advancement: { log: entries } } as Partial<Character>);
    fireEvent.click(screen.getByRole('button', { name: 'Show entries' }));
    const rows = within(screen.getByLabelText('Level history entries')).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(errors.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false);
    errors.mockRestore();
  });
});
describe('AdvancementPage - More fold and the single Redeem', () => {
  it('is folded by default and holds Progression, Multiclass, Retraining (when on) and the log', () => {
    localStorage.clear();
    renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const toggle = screen.getByRole('button', { name: 'Multiclass and history' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    for (const id of ['adv-section-multiclass', 'adv-section-log']) {
      expect(document.getElementById(id)!.closest('[data-expanded="false"]')).not.toBeNull();
    }
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('adv-section-multiclass')!.closest('[data-expanded="false"]')).toBeNull();
  });
  it('has no DM code card: one line points to Quick tools, then Redeem', () => {
    renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    expect(screen.queryByLabelText('Paste a code from your DM')).toBeNull();
    expect(document.getElementById('adv-section-dm-code')).toBeNull();
    expect(screen.getByTestId('adv-redeem-pointer')).toHaveTextContent('Quick tools, then Redeem');
  });
  it('leads with Next level and Level up when nothing is to do, and keeps the leveling mode in one row', () => {
    renderStateful({
      ...COMPLETE_ORIGIN,
      level: 1,
      classes: [{ id: 'barbarian', level: 1, skillChoices: ['athletics', 'perception'] }],
      weaponMasteries: ['greataxe', 'handaxe'],
    });
    expect(screen.getByRole('region', { name: /^To do \(0\)/ })).toBeInTheDocument();
    const card = document.getElementById('adv-section-level')!;
    const next = document.getElementById('adv-section-next-level')!;
    const level = within(card).getByTestId('adv-level');
    expect(card.contains(next)).toBe(true);
    expect(next.compareDocumentPosition(level) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'How do you level?' })).toBeInTheDocument();
    expect(within(card).getByRole('tablist', { name: 'Leveling mode' })).toBeInTheDocument();
  });
  it('keeps the level row first while something is to do', () => {
    renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const card = document.getElementById('adv-section-level')!;
    const next = document.getElementById('adv-section-next-level')!;
    const level = within(card).getByTestId('adv-level');
    expect(level.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });  it('says nothing about what the app does not support, and names the log "Level history"', () => {
    renderStateful({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    expect(document.body.textContent).not.toMatch(/not yet supported|is supported|per-class rolled HP/);
    expect(screen.getByRole('button', { name: /^Level history \(\d+\)/ })).toBeInTheDocument();
  });
});
describe('AdvancementPage To do lists every badge item (FEAT-002)', () => {
  it('lists class skills and Weapon Mastery as link rows and counts them in the heading', () => {
    renderStateful({ ...COMPLETE_ORIGIN, level: 1, classes: [{ id: 'barbarian', level: 1 }] });
    // Class skills (0 of 2) and Weapon Mastery (0 of 2) have no picker on this page: each is a link row.
    const skills = screen.getByTestId('pending-other-class-skills:barbarian');
    expect(within(skills).getByRole('link', { name: 'Choose on Class & Features' })).toHaveAttribute('href', '#character/build');
    expect(screen.getByTestId('pending-other-mastery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /To do \(2\)/ })).toBeInTheDocument();
  });
});
