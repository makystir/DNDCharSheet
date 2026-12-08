import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import App from '../../../App';
import { _resetDbForTests, createCharacter, saveCharacter } from '../../../storage/character-store';
import { indexedDB } from 'fake-indexeddb';
import { pendingChoices, pendingChoiceCount } from '../../../logic/pending-choices';
import type { Character } from '../../../types/character';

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
    req.onblocked = () => resolve();
  });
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
    await seed({ level: 1, classes: [{ id: 'barbarian', level: 1 }] });
    render(<App />);
    const tab = await screen.findByRole('button', { name: /^Level Up/ });
    expect(within(tab).queryByTestId('nav-badge')).toBeNull();
    expect(tab).not.toHaveAccessibleName(/choice/);
  });
});

describe('pendingChoices', () => {
  it('total equals the sum of its parts', () => {
    const c: Character = { ...createCharacter('x'), level: 5, classes: [{ id: 'wizard', level: 5 }] };
    const p = pendingChoices(c);
    const sum =
      p.unfilledFightingStyles.length +
      p.unfilledFeatLevels.length +
      p.subclassDue.length +
      (p.hpCountsAsOwed ? p.unrecordedHpLevels.length : 0) +
      (p.expertise.remaining > 0 ? 1 : 0) +
      (p.languagePicks.remaining > 0 ? 1 : 0) +
      p.pendingClassChoiceCount +
      p.pendingMulticlassCount +
      p.spellPicks.length +
      (p.illegalSpells.length > 0 ? 1 : 0);
    expect(p.total).toBe(sum);
    expect(pendingChoiceCount(c)).toBe(sum);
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
