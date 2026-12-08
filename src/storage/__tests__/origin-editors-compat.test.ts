import { describe, it, expect } from 'vitest';
import { importFromJSON } from '../export-import';
import { runMigration } from '../migration';
import { validateSharedPayload } from '../../logic/share-validate';
import { decodeSharePayload, encodeSharePayload } from '../../logic/share-codec';
import { WIZARD_DRAFT_KEY, loadWizardDraft, sanitizeWizardDraft, type WizardDraft } from '../../logic/wizard-draft';
import { characterCompleteness } from '../../logic/completeness';
import { setBackgroundTool, setCreationLanguages, setVersatileFeat } from '../../logic/origin-sheet-edits';
import { BLANK_CHARACTER, CURRENT_VERSION } from '../../types/character';
import type { Character } from '../../types/character';

/**
 * FEAT-004: the sheet editors write only fields the wizard already wrote (`languages.chosen`,
 * `species.versatileFeat(Choices)`, `backgroundSelection.toolProficiency` and the level 0 feat
 * selection), so a save, a wizard draft or a share code made before the editors must load
 * unchanged and open no error.
 */
const oldHuman = (): Character => ({
  ...structuredClone(BLANK_CHARACTER),
  _v: CURRENT_VERSION,
  id: 'old',
  name: 'Older Human',
  level: 1,
  classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }],
  species: { id: 'human' },
  backgroundSelection: { id: 'artisan', abilities: [], equipmentChoice: 'B' },
});

const memoryStorage = (): Storage => {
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
};

describe('old saves load unchanged with the origin editors', () => {
  it('migration leaves a Human with no Versatile feat and no languages as it was', () => {
    const old = oldHuman();
    const result = runMigration(structuredClone(old));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.character).toEqual(old);
    expect(result.character.species?.versatileFeat).toBeUndefined();
    expect(result.character.languages).toEqual(old.languages);
  });

  it('an imported older export reports the reminders and does not throw', () => {
    const json = JSON.stringify(oldHuman());
    const imported = importFromJSON(json);
    expect(imported.success).toBe(true);
    const ids = characterCompleteness(imported.character!).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['species-versatile', 'creation-languages', 'background-tool']));
    expect(imported.character!.species?.versatileFeat).toBeUndefined();
  });

  it('a share code of an older character decodes and validates with its fields unchanged', async () => {
    const old = oldHuman();
    const encoded = await encodeSharePayload(JSON.stringify(old));
    const decoded = await decodeSharePayload(encoded);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    expect(valid.character.species).toEqual(old.species);
    expect(valid.character.backgroundSelection).toEqual(old.backgroundSelection);
  });

  it('an old wizard draft with no origin picks sanitizes and loads', () => {
    const draft: WizardDraft = {
      v: 1,
      savedAt: 1700000000000,
      step: 2,
      furthest: 3,
      name: 'Tess',
      classId: 'fighter',
      backgroundId: 'soldier',
      allocation: { str: 2, dex: 1 },
      speciesId: 'human',
      speciesChoices: {},
      chosenLanguages: ['dwarvish', 'giant'],
      grantedLanguages: [],
      toolProficiency: 'Dice Set',
      skillChoices: ['athletics'],
      spellPicks: {},
      abilityMethod: 'standard-array',
      arrayAssignment: { str: 0, dex: 2 },
      pointBuyScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
      rolledPool: null,
      rolledAssignment: {},
      gender: 'female',
      alignment: 'Lawful Good',
      details: {},
      equipmentChoice: 'A',
      classOption: 'A',
      classPicks: {},
      cart: {},
      trinketRoll: 12,
    };
    const storage = memoryStorage();
    storage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draft));
    const loaded = loadWizardDraft(storage);
    expect(loaded).not.toBeNull();
    const clean = sanitizeWizardDraft(loaded!);
    expect(clean.chosenLanguages).toEqual(['dwarvish', 'giant']);
    expect(clean.toolProficiency).toBe('Dice Set');
  });

  it('edits made by the editors survive an export and import', () => {
    let c = setVersatileFeat(oldHuman(), 'alert');
    c = setCreationLanguages(c, ['elvish', 'giant']);
    c = setBackgroundTool(c, "Smith's Tools", 1);
    const back = importFromJSON(JSON.stringify(c));
    expect(back.success).toBe(true);
    expect(back.character!.species?.versatileFeat).toBe('alert');
    expect(back.character!.languages?.chosen).toEqual(['elvish', 'giant']);
    expect(back.character!.backgroundSelection?.toolProficiency).toBe("Smith's Tools");
    const ids = characterCompleteness(back.character!).map((i) => i.id);
    expect(ids).not.toContain('species-versatile');
    expect(ids).not.toContain('creation-languages');
    expect(ids).not.toContain('background-tool');
  });
});
