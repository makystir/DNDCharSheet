import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import App from '../../../App';
import { _resetDbForTests, createCharacter, saveCharacter } from '../../../storage/character-store';
import { indexedDB } from 'fake-indexeddb';
import { pendingChoices, pendingChoiceCount, choiceCountBreakdown } from '../../../logic/pending-choices';
import { characterCompleteness } from '../../../logic/completeness';
import type { Character } from '../../../types/character';
import { COMPLETE_ORIGIN } from '../../../test-utils/complete-origin';

/**
 * The Advancement tab shows a count badge of the choices the character owes, from
 * the same source as the Advancement page's "Choices Pending (N)" heading.
 */
async function seed(overrides: Partial<Character>) {
  _resetDbForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('dnd-char-sheet');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    // A previous test's late-opening connection blocks the delete. Close it and wait
    // for the delete to finish, so the old character cannot survive into this test.
    req.onblocked = () => _resetDbForTests();
  });
  _resetDbForTests();
  await saveCharacter({ ...createCharacter('Badge'), ...overrides });
}

beforeEach(() => {
  history.replaceState(null, '', '#');
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  history.replaceState(null, '', '#');
});

describe('Advancement tab choices badge', () => {
  it('shows the owed-choice count, announced in the tab name', async () => {
    const owing: Partial<Character> = { level: 4, classes: [{ id: 'fighter', level: 4 }] };
    const expected = pendingChoiceCount({ ...createCharacter('x'), ...owing });
    expect(expected).toBeGreaterThan(0);
    await seed(owing);
    render(<App />);
    await screen.findByRole('heading', { name: 'Personal Details' });
    const tab = await screen.findByRole('button', {
      name: `Level Up, ${expected} ${expected === 1 ? 'choice' : 'choices'} to make`,
    });
    expect(within(tab).getByTestId('nav-badge')).toHaveTextContent(String(expected));
  });

  it('shows no badge when nothing is owed', async () => {
    const complete: Partial<Character> = {
      ...COMPLETE_ORIGIN,
      level: 1,
      classes: [{ id: 'barbarian', level: 1, skillChoices: ['athletics', 'perception'] }],
      weaponMasteries: ['greataxe', 'handaxe'],
    };
    expect(pendingChoiceCount({ ...createCharacter('x'), ...complete })).toBe(0);
    await seed(complete);
    render(<App />);
    // Wait for the character to load: before that the tab never has a badge.
    await screen.findByRole('heading', { name: 'Personal Details' });
    const tab = await screen.findByRole('button', { name: /^Level Up/ });
    expect(within(tab).queryByTestId('nav-badge')).toBeNull();
    expect(tab).not.toHaveAccessibleName(/choice/);
  });
});

describe('pendingChoices', () => {
  it('total, the badge count and the model agree (user decision 5)', () => {
    const c: Character = { ...createCharacter('x'), level: 5, classes: [{ id: 'wizard', level: 5 }] };
    const count = characterCompleteness(c).filter((i) => i.countsInBadge).length;
    expect(count).toBeGreaterThan(0);
    expect(pendingChoices(c).total).toBe(count);
    expect(pendingChoiceCount(c)).toBe(count);
  });

  it('the count breakdown lists every area, including zeros, and sums to the badge number', () => {
    const c: Character = { ...createCharacter('x'), level: 5, classes: [{ id: 'wizard', level: 5 }] };
    const breakdown = choiceCountBreakdown(c);
    expect(breakdown.total).toBe(pendingChoiceCount(c));
    expect(breakdown.components).toHaveLength(6);
    expect(breakdown.components.reduce((sum, part) => sum + part.value, 0)).toBe(breakdown.total);
  });
  it('the Level Up badge number equals the number of countsInBadge items for several characters', () => {
    const skills = ['athletics', 'perception'] as const;
    const characters: Character[] = [
      { ...createCharacter('a'), level: 1, classes: [{ id: 'fighter', level: 1 }] },
      { ...createCharacter('b'), level: 4, classes: [{ id: 'fighter', level: 4, skillChoices: [...skills] }] },
      { ...createCharacter('c'), level: 6, classes: [{ id: 'rogue', level: 6 }] },
      { ...createCharacter('d'), level: 3, classes: [{ id: 'fighter', level: 1 }, { id: 'wizard', level: 2 }] },
      { ...createCharacter('e'), level: 11, classes: [{ id: 'warlock', level: 11 }] },
      { ...createCharacter('f'), level: 10, classes: [{ id: 'barbarian', level: 10 }], houseRules: { rolledHp: true } },
    ];
    for (const c of characters) {
      const items = characterCompleteness(c);
      expect(pendingChoiceCount(c), c.name).toBe(items.filter((i) => i.countsInBadge).length);
      expect(items.filter((i) => i.severity === 'info').every((i) => !i.countsInBadge), c.name).toBe(true);
    }
  });

  it('class skills and Weapon Mastery growth now count (AS-06, AS-07)', () => {
    const base: Character = {
      ...createCharacter('x'),
      ...COMPLETE_ORIGIN,
      level: 1,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }],
      weaponMasteries: ['greatsword', 'longsword', 'handaxe'],
      advancement: { feats: [{ featId: 'archery', level: 0, grantedBy: 'fighter' }] },
    };
    expect(pendingChoiceCount(base)).toBe(0);
    expect(pendingChoiceCount({ ...base, classes: [{ id: 'fighter', level: 1 }] })).toBe(1);
    const lvl4: Character = { ...base, level: 4, classes: [{ id: 'fighter', level: 4, skillChoices: ['athletics', 'perception'] }] };
    // A fourth mastery, the level 4 feat slot and the Fighter subclass (due at level 3) are owed.
    const owed = characterCompleteness(lvl4).filter((i) => i.countsInBadge).map((i) => i.id).sort();
    expect(owed).toEqual(['mastery', 'slot:feat:4:fighter', 'subclass:fighter']);
    expect(pendingChoiceCount(lvl4)).toBe(3);
  });
  it('an imported level 5 Fighter with no HP records has no HP badge item unless rolled HP is on (AS-11)', () => {
    const imported: Character = {
      ...createCharacter('x'),
      level: 5,
      classes: [{ id: 'fighter', level: 5, subclassId: 'champion' }],
    };
    const fixed = pendingChoices(imported);
    expect(fixed.unrecordedHpLevels).toEqual([2, 3, 4, 5]);
    expect(fixed.hpCountsAsOwed).toBe(false);
    const rolled = pendingChoices({ ...imported, houseRules: { rolledHp: true } });
    expect(rolled.hpCountsAsOwed).toBe(true);
    expect(rolled.total).toBe(fixed.total + 4);
  });

  it('the Level Up badge leaves out unrecorded HP levels for that Fighter', async () => {
    const imported: Partial<Character> = {
      level: 5,
      classes: [{ id: 'fighter', level: 5, subclassId: 'champion' }],
    };
    const expected = pendingChoiceCount({ ...createCharacter('x'), ...imported });
    await seed(imported);
    render(<App />);
    await screen.findByRole('heading', { name: 'Personal Details' });
    const tab = await screen.findByRole('button', { name: /^Level Up/ });
    if (expected === 0) {
      expect(within(tab).queryByTestId('nav-badge')).toBeNull();
    } else {
      expect(within(tab).getByTestId('nav-badge')).toHaveTextContent(String(expected));
    }
  });
});
