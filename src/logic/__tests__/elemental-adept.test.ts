import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { applyFeat, storedFeats } from '../feats';
import { characterCompleteness } from '../completeness';
import { characterDuplicateFlags, featSelectionConflicts } from '../proficiency-granted';
import { sanitizeFeatChoices } from '../origin-feats';
import { applyElementalAdeptType, elementalAdeptOptions, elementalAdeptTypeOf } from '../elemental-adept';
// PHB 2024 "Elemental Adept" (Docs/PlayersHandbook.md L8678-8688): choose acid, cold, fire, lightning or thunder;
// repeatable with a different damage type each time.
const ts = 1;
const wizard = (level: number, over: Partial<Character> = {}): Character => ({
  ...createCharacter('Pip'),
  level,
  classes: [{ id: 'wizard', level }],
  abilities: { str: 10, dex: 12, con: 14, int: 16, wis: 10, cha: 10 },
  species: { id: 'dwarf' } as never,
  ...over,
});
const EA = (level: number, damageType?: string): FeatSelection => ({
  featId: 'elemental-adept',
  level,
  abilityIncreases: { int: 1 },
  ...(damageType ? { choices: { damageType } } : {}),
});
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('elemental-adept:'));
describe('applyElementalAdeptType', () => {
  it('records a valid type on the feat copy', () => {
    const c = applyFeat(wizard(4), EA(4), ts);
    const next = applyElementalAdeptType(c, { level: 4 }, 'fire');
    expect(next).not.toBe(c);
    expect(elementalAdeptTypeOf(storedFeats(next)[0])).toBe('fire');
  });
  it('refuses a type another copy holds, and names that copy', () => {
    const c = applyFeat(applyFeat(wizard(8), EA(4, 'fire'), ts), EA(8), ts);
    expect(applyElementalAdeptType(c, { level: 8 }, 'fire')).toBe(c);
    expect(elementalAdeptOptions(c, 8).find((o) => o.type === 'fire')?.blockedBy).toMatch(/Elemental Adept feat \(level 4\)/);
    expect(elementalAdeptOptions(c, 8).find((o) => o.type === 'cold')?.blockedBy).toBeUndefined();
    expect(featSelectionConflicts(c, EA(8, 'fire'))).toEqual([
      { kind: 'damage-type', item: 'fire', source: 'your Elemental Adept feat (level 4)' },
    ]);
    expect(applyFeat(c, { ...EA(12, 'fire') }, ts)).toBe(c);
    expect(applyElementalAdeptType(c, { level: 8 }, 'cold')).not.toBe(c);
  });
  it('refuses the wrong slot level, a missing feat, an unknown type and a second pick for the same copy', () => {
    const c = applyFeat(wizard(8), EA(8), ts);
    expect(applyElementalAdeptType(c, { level: 4 }, 'fire')).toBe(c);
    expect(applyElementalAdeptType(c, { level: 0 }, 'fire')).toBe(c);
    expect(applyElementalAdeptType(c, { level: 8 }, 'force')).toBe(c);
    const low = applyFeat(wizard(4), EA(4), ts);
    const chosen = applyElementalAdeptType(low, { level: 4 }, 'acid');
    expect(applyElementalAdeptType(chosen, { level: 4 }, 'cold')).toBe(chosen);
    const none = wizard(8);
    expect(applyElementalAdeptType(none, { level: 8 }, 'fire')).toBe(none);
  });
  it('applyFeat refuses an unknown type', () => {
    const c = wizard(4);
    expect(applyFeat(c, EA(4, 'force'), ts)).toBe(c);
  });
});
describe('completeness', () => {
  it('owes one required item per copy without a type, none once chosen', () => {
    const c = applyFeat(wizard(4), EA(4), ts);
    expect(owed(c)).toHaveLength(1);
    expect(owed(c)[0]).toMatchObject({ id: 'elemental-adept:4', severity: 'required', have: 0, need: 1, countsInBadge: true, fix: { anchor: 'elemental-adept-type' } });
    expect(owed(applyElementalAdeptType(c, { level: 4 }, 'thunder'))).toHaveLength(0);
  });
});
describe('duplicates on a saved character', () => {
  it('flags two copies with the same type without removing either', () => {
    const c = wizard(8, { advancement: { feats: [EA(4, 'fire'), EA(8, 'fire')] } } as never);
    const flags = characterDuplicateFlags(c).filter((f) => f.kind === 'damage-type');
    expect(flags).toHaveLength(1);
    expect(storedFeats(c)).toHaveLength(2);
  });
});
describe('backward compatibility', () => {
  it('sanitizes the type and drops an unknown one', () => {
    expect(sanitizeFeatChoices({ damageType: 'cold' })).toEqual({ damageType: 'cold' });
    expect(sanitizeFeatChoices({ damageType: 'force' })).toBeUndefined();
  });
  it('an old save with the feat and no type loads unchanged and owes the pick; the type round-trips through export', () => {
    const old = applyFeat(wizard(4), EA(4), ts);
    const back = importFromJSON(JSON.stringify(old));
    expect(back.success).toBe(true);
    expect(storedFeats(back.character!)[0].choices).toBeUndefined();
    expect(owed(back.character!)).toHaveLength(1);
    const chosen = applyElementalAdeptType(applyFeat(wizard(4), EA(4), ts), { level: 4 }, 'cold');
    const again = importFromJSON(JSON.stringify(chosen));
    expect(storedFeats(again.character!)[0].choices?.damageType).toBe('cold');
  });
});