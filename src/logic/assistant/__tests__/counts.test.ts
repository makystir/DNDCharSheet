import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { SPECIES_LIST } from '../../../data/species';
import { BACKGROUND_LIST } from '../../../data/backgrounds';
import { createSeededRng } from '../../random';
import { generateRandomCharacter } from '../../personal-details-generation';
import { pendingChoiceCount } from '../../pending-choices';
import { COMPLETE_ORIGIN } from '../../../test-utils/complete-origin';
import { getSuggestions } from '../engine';
import { visibleSuggestions } from '../visible';
import { assistantOwedBreakdown, assistantOwedCount, assistantTriggerCount } from '../counts';
import type { Suggestion } from '../types';

/** Q5 of the nudge audit: the trigger count leaves out info notes and backup advice; the owed figure counts what is owed and not snoozed. */
const bare = (classId: string, level: number, extra: Partial<Character> = {}): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
  ...extra,
});

describe('Assistant trigger count and owed figure', () => {
  it('a character with nothing owed shows no count even with info notes and backup advice', () => {
    const c = generateRandomCharacter(createSeededRng(7), { classId: 'fighter', speciesId: SPECIES_LIST[0].id, backgroundId: BACKGROUND_LIST[0].id });
    const all = getSuggestions(c, { inCombat: false, lastBackupAt: null, now: 1_000_000 });
    expect(pendingChoiceCount(c)).toBe(0);
    expect(all.some((s) => s.urgency === 'info')).toBe(true); // the backup advice
    expect(assistantTriggerCount(all)).toBe(0);
    expect(assistantOwedCount(all)).toBe(0);
  });
  it('info items (Proficiency Bonus heads-up, fixed Hit Points) are not counted, owed items are', () => {
    const c = bare('fighter', 4, { ...COMPLETE_ORIGIN });
    const all = getSuggestions(c, { inCombat: false });
    expect(all.map((s) => s.id)).toEqual(expect.arrayContaining(['missing:pb-next', 'missing:hp-unrecorded']));
    const owedItems = all.filter((s) => s.severity === 'required' || s.severity === 'recommended');
    expect(owedItems.length).toBe(pendingChoiceCount(c));
    expect(assistantOwedCount(all)).toBe(pendingChoiceCount(c));
    expect(assistantTriggerCount(all)).toBe(all.filter((s) => s.urgency !== 'info').length);
    expect(assistantTriggerCount(all)).toBeLessThan(all.length);
  });
  it('snoozed items are not owed, and the breakdown adds up', () => {
    const c = bare('fighter', 4, { ...COMPLETE_ORIGIN });
    const all = getSuggestions(c, { inCombat: false });
    const first = all.find((s) => s.severity === 'required' || s.severity === 'recommended')!;
    const now = 5_000;
    const visible = visibleSuggestions(all, { dismissed: [], snoozedUntil: { [first.id]: now + 1000 } }, now);
    expect(assistantOwedCount(visible)).toBe(assistantOwedCount(all) - 1);
    const breakdown = assistantOwedBreakdown(visible);
    expect(breakdown.components.map((x) => x.label)).toEqual(['Required', 'Recommended']);
    expect(breakdown.components.reduce((n, x) => n + x.value, 0)).toBe(breakdown.total);
    expect(breakdown.total).toBe(assistantOwedCount(visible));
  });
  it('other urgent suggestions still count in the trigger but are not owed', () => {
    const urgent: Suggestion = {
      id: 'combat:death-saves',
      title: 'Death saves',
      rationale: '',
      category: 'combat',
      urgency: 'critical',
      action: { kind: 'navigate', page: 'combat' },
    };
    expect(assistantTriggerCount([urgent])).toBe(1);
    expect(assistantOwedCount([urgent])).toBe(0);
  });
});