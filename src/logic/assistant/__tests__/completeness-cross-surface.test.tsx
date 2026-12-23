// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { characterCompleteness } from '../../completeness';
import { SPELL_CATALOG } from '../../../data/spells';
import { pendingChoiceCount } from '../../pending-choices';
import { COMPLETE_ORIGIN } from '../../../test-utils/complete-origin';
import { CLASS_KEYS } from '../../__tests__/completeness-expected';
import { getSuggestions } from '../engine';
import { visibleSuggestions } from '../visible';
import { dismissStore, SNOOZE_DURATION_MS } from '../../../components/assistant/dismissStore';
import { AssistantProvider } from '../../../components/assistant/AssistantContext';
import { useAssistantContext } from '../../../components/assistant/assistantContextValue';
import { AssistantPanel } from '../../../components/assistant/AssistantPanel';

/**
 * Cross-surface property tests (d) and (e) of the assistant-fixes plan.
 * (d) the Assistant and the completeness model list the same items, one to one.
 * (e) delivery rules: info dismissals lapse when the state changes, snoozed
 *     required items return after 24 h, required items have no Dismiss button.
 */
const bare = (classId: string, level: number, extra: Partial<Character> = {}): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
  ...extra,
});

const missingIds = (c: Character): string[] =>
  getSuggestions(c, { inCombat: false })
    .filter((s) => s.id.startsWith('missing:'))
    .map((s) => s.id);

describe('(d) every missing: suggestion maps to one model item and back', () => {
  for (const classId of CLASS_KEYS) {
    it(`${classId}, several levels`, () => {
      for (const level of [1, 2, 3, 5, 9, 13, 20]) {
        const c = bare(classId, level);
        const expected = characterCompleteness(c).map((i) => `missing:${i.id}`);
        const actual = missingIds(c);
        expect(new Set(actual).size, `${classId} ${level} unique`).toBe(actual.length);
        expect([...actual].sort(), `${classId} ${level}`).toEqual([...expected].sort());
      }
    });
  }
});

describe('(e) delivery rules', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('a dismissed info item stays hidden until its stateKey changes', () => {
    // The Proficiency Bonus heads-up reports the two bonuses; at level 8 it reports different ones.
    const at3 = bare('fighter', 4);
    const at4 = bare('fighter', 8);
    const info3 = getSuggestions(at3, { inCombat: false }).find((s) => s.id === 'missing:pb-next');
    expect(info3?.dismissible).toBe(true);
    expect(info3?.stateKey).toBeTruthy();
    dismissStore.dismiss('c1', info3!.id, info3!.stateKey);
    const record = dismissStore.read('c1');
    expect(visibleSuggestions(getSuggestions(at3, { inCombat: false }), record, 0).map((s) => s.id)).not.toContain(info3!.id);
    // One more unrecorded level: the state it reports changed, so it returns.
    const later = visibleSuggestions(getSuggestions(at4, { inCombat: false }), record, 0).map((s) => s.id);
    expect(later).toContain('missing:pb-next');
  });

  it('a snoozed required item reappears after 24 hours', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const c = bare('fighter', 4);
    const required = getSuggestions(c, { inCombat: false }).find((s) => s.id === 'missing:mastery');
    expect(required?.dismissible).toBe(false);
    dismissStore.snooze('c1', required!.id, Date.now());
    const record = dismissStore.read('c1');
    const ids = (now: number) => visibleSuggestions(getSuggestions(c, { inCombat: false }), record, now).map((s) => s.id);
    expect(ids(Date.now())).not.toContain('missing:mastery');
    vi.advanceTimersByTime(SNOOZE_DURATION_MS - 1);
    expect(ids(Date.now())).not.toContain('missing:mastery');
    vi.advanceTimersByTime(1);
    expect(ids(Date.now())).toContain('missing:mastery');
  });

  it('required items have no Dismiss button in the rendered panel', () => {
    const c = bare('fighter', 4);
    const required = getSuggestions(c, { inCombat: false }).filter((s) => s.id.startsWith('missing:') && s.dismissible === false);
    expect(required.length).toBeGreaterThan(0);
    function Opener() {
      const { open } = useAssistantContext();
      return (
        <button type="button" data-testid="open-trigger" onClick={open}>
          open
        </button>
      );
    }
    render(
      <AssistantProvider>
        <Opener />
        <AssistantPanel suggestions={required.slice(0, 3)} onAction={vi.fn()} onDismiss={vi.fn()} onSnooze={vi.fn()} />
      </AssistantProvider>,
    );
    act(() => {
      fireEvent.click(screen.getByTestId('open-trigger'));
    });
    for (const more of screen.getAllByRole('button', { name: /^More:/ })) fireEvent.click(more);
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Remind me later' }).length).toBe(Math.min(3, required.length));
  });
});
/**
 * Group 1 of the assistant nudge audit: the new model items (foundations, slot feat picks, background abilities, over-allocation,
 * duplicates, multiclass prerequisites) reach the Assistant one to one, and the badge counts exactly the non-info ones.
 */
const wizardBook = (n: number) => SPELL_CATALOG.filter((s) => s.level === 1 && (s.classes as readonly string[]).includes('wizard')).slice(0, n).map((s) => s.id);
const GROUP_ONE_SCENARIOS: Record<string, () => Character> = {
  'a blank sheet (G-01)': () => createCharacter('Blank'),
  'too many prepared spells and Metamagic options (G-04)': () =>
    bare('wizard', 1, {
      ...COMPLETE_ORIGIN,
      spellcasting: { byClass: { wizard: { spellbook: wizardBook(9), prepared: wizardBook(9) } } },
    }),
  'a doubled class skill and a doubled feat (G-11)': () => ({
    ...bare('fighter', 8, { ...COMPLETE_ORIGIN }),
    classes: [{ id: 'fighter', level: 8, skillChoices: ['stealth', 'athletics'] }],
    advancement: { feats: [{ featId: 'alert', level: 4, abilityIncreases: {} }, { featId: 'alert', level: 8, abilityIncreases: {} }] },
  }),
  'a multiclass character below 13 in a primary ability (G-15)': () => ({
    ...bare('fighter', 2, { ...COMPLETE_ORIGIN }),
    classes: [{ id: 'fighter', level: 1 }, { id: 'wizard', level: 1 }],
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  }),
  'a slot feat with no picks (G-02)': () =>
    bare('fighter', 4, { ...COMPLETE_ORIGIN, advancement: { feats: [{ featId: 'ability-score-improvement', level: 4 }] } }),
  'a background with no ability split (G-03)': () => bare('fighter', 1, { ...COMPLETE_ORIGIN, backgroundSelection: { id: 'criminal', abilities: [], equipmentChoice: 'B' } }),
};
describe('(f) group 1 items agree across the model, the badge and the Assistant', () => {
  for (const [name, build] of Object.entries(GROUP_ONE_SCENARIOS)) {
    it(name, () => {
      const c = build();
      const items = characterCompleteness(c);
      expect(items.length).toBeGreaterThan(0);
      expect([...missingIds(c)].sort()).toEqual(items.map((i) => `missing:${i.id}`).sort());
      expect(pendingChoiceCount(c)).toBe(items.filter((i) => i.severity !== 'info').length);
      const suggestions = getSuggestions(c, { inCombat: false }).filter((s) => s.id.startsWith('missing:'));
      for (const item of items) {
        const s = suggestions.find((x) => x.id === `missing:${item.id}`);
        expect(s?.dismissible, item.id).toBe(item.severity === 'info');
        expect(s?.action).toMatchObject({ kind: 'navigate', page: item.fix.page });
      }
    });
  }
});
