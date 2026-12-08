import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { characterCompleteness } from '../completeness';
import { choiceStatus } from '../class-choices';
import {
  applyInvocationCantrip,
  invocationCantripOptions,
  knownWarlockCantrips,
  pendingInvocationCantrips,
} from '../invocation-params';
// PHB 2024 "Agonizing Blast" (L6908-6914), "Eldritch Spear" (L6948-6952), "Repelling Blast" (L7056-7060): one known
// Warlock cantrip per copy, a different cantrip each time.
function warlock(level: number, entries: string[], over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Pip'),
    level,
    classes: [{ id: 'warlock', level }],
    classChoices: { 'warlock.invocations': entries },
    spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast', 'chill-touch'] } } },
    ...over,
  } as Character;
}
const entries = (c: Character) => c.classChoices?.['warlock.invocations'] ?? [];
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('invocation-cantrip:'));
describe('applyInvocationCantrip', () => {
  it('adds a copy for a known Warlock cantrip', () => {
    const c = warlock(5, []);
    const next = applyInvocationCantrip(c, 'agonizing-blast', 'eldritch-blast');
    expect(entries(next)).toEqual(['agonizing-blast#eldritch-blast']);
    expect(knownWarlockCantrips(c)).toEqual(['eldritch-blast', 'chill-touch']);
  });
  it('completes a held bare copy in place', () => {
    const c = warlock(5, ['agonizing-blast', 'pact-of-the-chain']);
    const next = applyInvocationCantrip(c, 'agonizing-blast', 'chill-touch', 'agonizing-blast');
    expect(entries(next)).toEqual(['agonizing-blast#chill-touch', 'pact-of-the-chain']);
  });
  it('refuses a cantrip another copy of the same invocation names, and names that copy', () => {
    const c = warlock(5, ['agonizing-blast#eldritch-blast']);
    expect(applyInvocationCantrip(c, 'agonizing-blast', 'eldritch-blast')).toBe(c);
    expect(invocationCantripOptions(c, 'agonizing-blast').find((o) => o.id === 'eldritch-blast')?.blockedBy).toBe('your other Agonizing Blast');
    // Another invocation may name the same cantrip (the book only forbids a repeat of the same invocation).
    expect(invocationCantripOptions(c, 'eldritch-spear').find((o) => o.id === 'eldritch-blast')?.blockedBy).toBeUndefined();
  });
  it('refuses a cantrip the Warlock does not know, an invocation without a cantrip, a low level and a stranger entry', () => {
    const c = warlock(5, ['agonizing-blast']);
    expect(applyInvocationCantrip(c, 'agonizing-blast', 'fire-bolt', 'agonizing-blast')).toBe(c);
    expect(applyInvocationCantrip(c, 'armor-of-shadows', 'eldritch-blast')).toBe(c);
    const low = { ...warlock(1, []) };
    expect(applyInvocationCantrip(low, 'agonizing-blast', 'eldritch-blast')).toBe(low);
    expect(applyInvocationCantrip(c, 'agonizing-blast', 'chill-touch', 'eldritch-spear')).toBe(c);
  });
});
describe('completeness', () => {
  it('owes one item per copy without a known cantrip, none once chosen', () => {
    const c = warlock(5, ['agonizing-blast', 'repelling-blast#fire-bolt']);
    expect(pendingInvocationCantrips(c)).toEqual(['agonizing-blast', 'repelling-blast#fire-bolt']);
    expect(owed(c)).toHaveLength(2);
    expect(owed(c)[0]).toMatchObject({ severity: 'required', have: 0, need: 1, countsInBadge: true, fix: { anchor: 'class-choices' } });
    let done = applyInvocationCantrip(c, 'agonizing-blast', 'eldritch-blast', 'agonizing-blast');
    done = applyInvocationCantrip(done, 'repelling-blast', 'chill-touch', 'repelling-blast#fire-bolt');
    expect(owed(done)).toHaveLength(0);
    expect(choiceStatus(done).find((s) => s.key === 'warlock.invocations')?.invalid).toEqual([]);
  });
});
describe('backward compatibility', () => {
  it('an old save with a bare or free-text copy loads unchanged and owes the pick', () => {
    const old = warlock(5, ['agonizing-blast#some free text']);
    const back = importFromJSON(JSON.stringify(old));
    expect(back.success).toBe(true);
    expect(entries(back.character!)).toEqual(['agonizing-blast#some free text']);
    expect(owed(back.character!)).toHaveLength(1);
  });
});