import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON, exportToJSON } from '../../storage/export-import';
import { validateSharedPayload } from '../share-validate';
import type { Character } from '../../types/character';
import {
  applySkillSwap,
  applySubclassSwap,
  payRetrainingGold,
  retrainingEnabled,
  skillSwapOptions,
  subclassSwapPreview,
} from '../retraining';

function fighter(overrides: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Tester'),
    level: 5,
    classes: [{ id: 'fighter', level: 5, subclassId: 'champion', skillChoices: ['athletics', 'perception'] }],
    houseRules: { retraining: true },
    coins: { pp: 0, gp: 500, ep: 0, sp: 3, cp: 0 },
    ...overrides,
  } as Character;
}

describe('retraining rule flag (old saves and share codes)', () => {
  it('is off when absent and offers nothing', () => {
    const c = fighter({ houseRules: undefined });
    expect(retrainingEnabled(c)).toBe(false);
    expect(skillSwapOptions(c)).toEqual([]);
    expect(subclassSwapPreview(c, 0, 'battleMaster')).toBeNull();
  });

  it('an old save without the flag imports unchanged', () => {
    const old = { ...createCharacter('Old'), houseRules: { variantEncumbrance: true } };
    const result = importFromJSON(JSON.stringify(old));
    expect(result.success).toBe(true);
    expect(result.character?.houseRules).toEqual({ variantEncumbrance: true });
    expect(retrainingEnabled(result.character as Character)).toBe(false);
  });

  it('an old share payload without the flag loads unchanged, and the flag survives export', () => {
    const old = { ...createCharacter('Old'), houseRules: { rolledHp: true } };
    const shared = validateSharedPayload(JSON.stringify(old));
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.houseRules).toEqual({ rolledHp: true });
    const again = importFromJSON(exportToJSON(fighter()));
    expect(again.character?.houseRules?.retraining).toBe(true);
  });

  it('a save without formerSubclasses loads and prices a first swap', () => {
    expect(fighter().advancement?.formerSubclasses).toBeUndefined();
    expect(subclassSwapPreview(fighter(), 0, 'battleMaster')?.returning).toBe(false);
  });
});

describe('skill swap (Tasha 2020, Changing a Skill)', () => {
  it('offers class-list skills the character is not already proficient in', () => {
    const options = skillSwapOptions(fighter());
    expect(options.map((o) => o.current)).toEqual(['athletics', 'perception']);
    const replacements = options[0].replacements;
    expect(replacements).toContain('history');
    expect(replacements).not.toContain('athletics');
    expect(replacements).not.toContain('perception');
    expect(replacements).not.toContain('arcana'); // not on the Fighter list
  });

  it('replaces the pick and leaves the rest alone', () => {
    const next = applySkillSwap(fighter(), 0, 'athletics', 'history');
    expect(next.classes?.[0].skillChoices).toEqual(['history', 'perception']);
  });

  it('refuses a replacement the class does not offer', () => {
    const c = fighter();
    expect(applySkillSwap(c, 0, 'athletics', 'arcana')).toBe(c);
  });
});

describe('subclass swap (Tasha 2020, Changing Your Subclass)', () => {
  it('prices days at 2 x class level and gold at 100 gp x class level', () => {
    const p = subclassSwapPreview(fighter(), 0, 'battleMaster');
    expect(p?.days.total).toBe(10);
    expect(p?.gp.total).toBe(500);
    expect(p?.days.components.reduce((n, c) => n + c.value, 0)).toBe(10);
    expect(p?.gp.components.reduce((n, c) => n + c.value, 0)).toBe(500);
  });

  it('returns null for the current subclass, an unknown one, or before the subclass level', () => {
    expect(subclassSwapPreview(fighter(), 0, 'champion')).toBeNull();
    expect(subclassSwapPreview(fighter(), 0, 'nope')).toBeNull();
    const low = fighter({ level: 2, classes: [{ id: 'fighter', level: 2 }] });
    expect(subclassSwapPreview(low, 0, 'battleMaster')).toBeNull();
  });

  it('swaps through the subclass path, logs it and charges no coins', () => {
    const c = fighter();
    const next = applySubclassSwap(c, 0, 'battleMaster', 123);
    expect(next.classes?.[0].subclassId).toBe('battleMaster');
    expect(next.coins).toEqual(c.coins);
    expect(next.advancement?.formerSubclasses).toEqual(['champion']);
    expect(next.advancement?.log?.at(-1)).toMatchObject({ kind: 'subclass', timestamp: 123 });
  });

  it('returning to a former subclass costs no gold and half the time', () => {
    const away = applySubclassSwap(fighter(), 0, 'battleMaster', 1);
    const p = subclassSwapPreview(away, 0, 'champion');
    expect(p?.returning).toBe(true);
    expect(p?.days.total).toBe(5);
    expect(p?.gp.total).toBe(0);
    expect(p?.days.components.reduce((n, c) => n + c.value, 0)).toBe(5);
    expect(p?.gp.components.reduce((n, c) => n + c.value, 0)).toBe(0);
  });

  it('does nothing when the rule is off', () => {
    const c = fighter({ houseRules: {} });
    expect(applySubclassSwap(c, 0, 'battleMaster', 1)).toBe(c);
  });
});

describe('paying the gold', () => {
  it('takes gold only, never converting other coins', () => {
    const paid = payRetrainingGold(fighter(), 500);
    expect(paid.ok).toBe(true);
    if (paid.ok) expect(paid.character.coins).toEqual({ pp: 0, gp: 0, ep: 0, sp: 3, cp: 0 });
  });

  it('refuses when there is not enough gold', () => {
    const paid = payRetrainingGold(fighter(), 501);
    expect(paid).toEqual({ ok: false, have: 500 });
  });
});
