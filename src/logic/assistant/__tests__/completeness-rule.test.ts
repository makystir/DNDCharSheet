import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { pendingChoiceCount } from '../../pending-choices';
import { CLASS_KEYS } from '../../__tests__/completeness-expected';
import { getSuggestions } from '../engine';
import { visibleSuggestions } from '../visible';

/**
 * Count agreement (plan decision 5). For a character that only has completeness
 * suggestions (no combat, rest, encumbrance or backup input), the number of
 * `missing:` suggestions that are not info equals the Level Up badge
 * (`pendingChoiceCount`).
 *
 * The two numbers can differ only through snooze or dismiss (they reduce the
 * Assistant count, never the badge) and through non-completeness Assistant rules
 * (death saves, broken Concentration, encumbrance, rest, backup), which never
 * count in the badge. That is the only reading under which both are "all
 * countsInBadge items".
 */
const LEVELS = [1, 2, 3, 4, 5, 9, 13, 17, 20];

const bare = (classId: string, level: number, extra: Partial<Character> = {}): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
  ...extra,
});

const badgeSuggestions = (c: Character) =>
  getSuggestions(c, { inCombat: false }).filter((s) => s.id.startsWith('missing:') && s.urgency !== 'info');

describe('Assistant count agrees with the Level Up badge', () => {
  for (const classId of CLASS_KEYS) {
    it(`${classId}: missing: non-info suggestions equal pendingChoiceCount`, () => {
      for (const level of LEVELS) {
        const c = bare(classId, level);
        expect(badgeSuggestions(c).length, `${classId} ${level}`).toBe(pendingChoiceCount(c));
        const rolled = bare(classId, level, { houseRules: { rolledHp: true } } as Partial<Character>);
        expect(badgeSuggestions(rolled).length, `${classId} ${level} rolled HP`).toBe(pendingChoiceCount(rolled));
        const xp = bare(classId, level, { advancement: { leveling: { mode: 'xp', xp: 355000 } } } as Partial<Character>);
        expect(badgeSuggestions(xp).length, `${classId} ${level} xp`).toBe(pendingChoiceCount(xp));
      }
    });
  }

  it('snoozing reduces only the Assistant count, not the badge', () => {
    const c = bare('fighter', 4);
    const all = getSuggestions(c, { inCombat: false });
    const first = all.find((s) => s.id.startsWith('missing:') && s.urgency !== 'info');
    expect(first).toBeDefined();
    const now = 1_000;
    const visible = visibleSuggestions(all, { dismissed: [], snoozedUntil: { [first!.id]: now + 86_400_000 } }, now);
    expect(visible.length).toBe(all.length - 1);
    expect(pendingChoiceCount(c)).toBe(badgeSuggestions(c).length);
  });
});
describe('Dangling-state suggestions (AS-16)', () => {
  const overAttuned = (): Character => ({
    ...bare('fighter', 1),
    inventory: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, kind: 'equipment' as const, name: `Ring ${n}`, quantity: 1, attuned: true })),
  });

  it('is an info suggestion that can be dismissed, with a one-tap link to the Attunement card', () => {
    const s = getSuggestions(overAttuned(), { inCombat: false }).find((x) => x.id === 'missing:dangling:attunement-over-limit');
    expect(s).toBeDefined();
    expect(s).toMatchObject({ urgency: 'info', dismissible: true, citation: expect.stringContaining('p.217') });
    expect(s?.action).toMatchObject({ kind: 'navigate', page: 'inventory', anchor: 'attunement' });
    expect(s?.stateKey).toContain('4|3');
  });

  it('comes back as a different state when a fifth item is attuned', () => {
    const five = overAttuned();
    five.inventory = [...(five.inventory ?? []), { id: 'r5', kind: 'equipment', name: 'Ring 5', quantity: 1, attuned: true }];
    const a = getSuggestions(overAttuned(), { inCombat: false }).find((x) => x.id === 'missing:dangling:attunement-over-limit');
    const b = getSuggestions(five, { inCombat: false }).find((x) => x.id === 'missing:dangling:attunement-over-limit');
    expect(a?.stateKey).not.toBe(b?.stateKey);
  });

  it('never adds to the Level Up badge', () => {
    expect(pendingChoiceCount(overAttuned())).toBe(pendingChoiceCount(bare('fighter', 1)));
  });
});

describe('constant state keys (G-20)', () => {
  it('the fixed Hit Points note keeps one stateKey however many levels are unrecorded', () => {
    const key = (level: number) =>
      getSuggestions(bare('fighter', level), { inCombat: false }).find((x) => x.id === 'missing:hp-unrecorded')?.stateKey;
    expect(key(3)).toBeTruthy();
    expect(key(3)).toBe(key(6));
  });
  it('a counted owed item is keyed by have and need, so a snooze lapses when the need grows', () => {
    const key = (level: number) =>
      getSuggestions(bare('wizard', level), { inCombat: false }).find((x) => x.id === 'missing:spells:prepared:wizard')?.stateKey;
    expect(key(1)).toMatch(/\|0\/\d+$/);
    expect(key(1)).not.toBe(key(2));
  });
});