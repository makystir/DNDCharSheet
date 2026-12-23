import { describe, it, expect } from 'vitest';
import { loadWizardDraft, sanitizeWizardDraft, saveWizardDraft, type WizardDraft } from '../wizard-draft';

/** Quick build (item 31) adds two optional fields to the saved wizard draft; older drafts must keep loading. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}
const base = (over: Record<string, unknown> = {}): WizardDraft =>
  ({
    v: 1,
    savedAt: 1700000000000,
    step: 0,
    furthest: 0,
    name: 'Tess',
    classId: 'fighter',
    backgroundId: 'sailor',
    allocation: {},
    speciesId: 'halfling',
    speciesChoices: {},
    chosenLanguages: [],
    grantedLanguages: [],
    toolProficiency: '',
    skillChoices: [],
    spellPicks: {},
    abilityMethod: 'standard-array',
    arrayAssignment: {},
    pointBuyScores: {},
    rolledPool: null,
    rolledAssignment: {},
    gender: 'neutral',
    alignment: '',
    details: {},
    equipmentChoice: 'A',
    classOption: 'A',
    classPicks: {},
    cart: {},
    trinketRoll: null,
    ...over,
  }) as WizardDraft;

describe('wizard draft: Quick build fields', () => {
  it('round-trips quick and quickAppliedFor', () => {
    const storage = memoryStorage();
    const marker = { classId: 'fighter', backgroundId: 'sailor', speciesId: 'halfling' };
    saveWizardDraft(base({ quick: true, quickAppliedFor: marker }), storage);
    const loaded = loadWizardDraft(storage)!;
    expect(loaded.quick).toBe(true);
    expect(loaded.quickAppliedFor).toEqual(marker);
    expect(sanitizeWizardDraft(loaded).quickAppliedFor).toEqual(marker);
  });
  it('an older draft without the fields loads and stays unchanged by sanitizing', () => {
    const storage = memoryStorage();
    saveWizardDraft(base(), storage);
    const loaded = loadWizardDraft(storage)!;
    expect(loaded).not.toBeNull();
    const clean = sanitizeWizardDraft(loaded);
    expect('quick' in clean).toBe(false);
    expect('quickAppliedFor' in clean).toBe(false);
  });
  it('bad values are dropped and the draft still loads (step by step, no applied marker)', () => {
    const storage = memoryStorage();
    saveWizardDraft(base({ quick: 'yes', quickAppliedFor: { classId: 3 } }), storage);
    const loaded = loadWizardDraft(storage);
    expect(loaded).not.toBeNull();
    const clean = sanitizeWizardDraft(loaded!);
    expect('quick' in clean).toBe(false);
    expect('quickAppliedFor' in clean).toBe(false);
  });
  it('an applied marker without quick mode is dropped', () => {
    const clean = sanitizeWizardDraft(base({ quickAppliedFor: { classId: 'fighter', backgroundId: 'sailor', speciesId: 'halfling' } }));
    expect('quickAppliedFor' in clean).toBe(false);
  });
});
