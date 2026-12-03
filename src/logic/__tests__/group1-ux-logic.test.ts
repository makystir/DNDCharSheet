import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character } from '../../types/character';
import { describeUndoableChange } from '../undo-summary';
import { describeCounterChange } from '../counter-announcements';
import { isIosDevice, shouldShowIosInstallHint } from '../ios-install';

const base = (over: Partial<Character> = {}): Character => ({ ...BLANK_CHARACTER, id: 'c1', name: 'Test', ...over });

describe('describeUndoableChange (UX report P9)', () => {
  it('names a Hit Point change', () => {
    expect(describeUndoableChange(base(), base({ currentHp: 3 }))).toBe('Hit points changed');
    expect(describeUndoableChange(base(), base({ tempHp: 5 }))).toBe('Hit points changed');
  });

  it('names spell slot, resource, Hit Die and condition changes', () => {
    expect(
      describeUndoableChange(base(), base({ spellcasting: { slotsExpended: { 1: 1 } } as Character['spellcasting'] })),
    ).toBe('Spell slots changed');
    expect(describeUndoableChange(base(), base({ resourcesSpent: { rage: 1 } }))).toBe('Resources changed');
    expect(describeUndoableChange(base(), base({ hitDiceSpent: 1 }))).toBe('Hit Dice changed');
    expect(describeUndoableChange(base(), base({ exhaustionLevel: 1 }))).toBe('Conditions changed');
  });

  it('joins several changes made by one edit (a rest)', () => {
    expect(describeUndoableChange(base({ currentHp: 2 }), base({ currentHp: 9, hitDiceSpent: 1 }))).toBe(
      'Hit points and Hit Dice changed',
    );
  });

  it('calls out a Long Rest', () => {
    expect(describeUndoableChange(base(), base({ lastLongRestAt: 1000 }))).toBe('Long rest taken');
  });

  it('returns null for edits that need no undo toast', () => {
    expect(describeUndoableChange(base(), base({ name: 'Renamed' }))).toBeNull();
    expect(describeUndoableChange(base(), base())).toBeNull();
  });
});

describe('describeCounterChange (UX report P35)', () => {
  it('returns null when no counter changed', () => {
    expect(describeCounterChange(base(), base({ name: 'x' }))).toBeNull();
  });

  it('announces Hit Dice spent', () => {
    expect(describeCounterChange(base(), base({ hitDiceSpent: 2 }))).toBe('Hit Dice spent: 2.');
  });
});

describe('iOS install hint (UX report P4)', () => {
  const iphone = {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    platform: 'iPhone',
    maxTouchPoints: 5,
  };
  it('detects iPhone and iPadOS-as-Macintosh', () => {
    expect(isIosDevice(iphone)).toBe(true);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
  });
  it('does not treat a desktop Mac or Android as iOS', () => {
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
  });
  it('hides the hint once installed (standalone)', () => {
    expect(shouldShowIosInstallHint({ ...iphone, standalone: false })).toBe(true);
    expect(shouldShowIosInstallHint({ ...iphone, standalone: true })).toBe(false);
  });
});
