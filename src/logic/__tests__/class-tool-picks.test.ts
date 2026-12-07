import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { ClassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { pendingCreationChoices, sanitizeClassChoices } from '../class-choices';
import { classProficiencies } from '../classes';
import { classToolPickNames } from '../class-choice-effects';
import { prefillMonkToolPick } from '../creation-features';
import { toolProficiencyList } from '../tool-proficiencies';
import { backgroundToolDisplayName, backgroundToolName } from '../backgrounds';
import { getBackground } from '../../data/backgrounds';

const make = (id: ClassId, choices?: Character['classChoices'], extraClasses: Character['classes'] = []): Character =>
  ({
    ...createCharacter('T'),
    level: 1,
    classes: [{ id, level: 1 }, ...(extraClasses ?? [])],
    ...(choices ? { classChoices: choices } : {}),
  }) as Character;

describe('Bard instruments and Monk tool (PHB 2024 Core Bard / Core Monk Traits)', () => {
  it('owes 3 instruments to a Bard and 1 tool to a Monk until picked', () => {
    const bard = pendingCreationChoices(make('bard')).find((s) => s.key === 'bard.instruments');
    expect(bard).toMatchObject({ owed: 3, chosen: 0, remaining: 3 });
    const monk = pendingCreationChoices(make('monk')).find((s) => s.key === 'monk.tool');
    expect(monk).toMatchObject({ owed: 1, chosen: 0, remaining: 1 });
  });

  it('owes nothing once the picks are made', () => {
    const bard = make('bard', { 'bard.instruments': ['lute', 'flute', 'drum'] });
    expect(pendingCreationChoices(bard)).toEqual([]);
    expect(pendingCreationChoices(make('monk', { 'monk.tool': ['lute'] }))).toEqual([]);
    expect(pendingCreationChoices(make('monk', { 'monk.tool': ['smiths-tools'] }))).toEqual([]);
  });

  it('does not count a repeat or an unknown tool', () => {
    const bard = pendingCreationChoices(make('bard', { 'bard.instruments': ['lute', 'lute', 'kazoo'] }))[0];
    expect(bard.chosen).toBe(1);
    expect(bard.remaining).toBe(2);
    expect(bard.invalid).toEqual(['kazoo']);
    // A Monk may not take a tool outside Artisan's Tools and Musical Instruments.
    const monk = pendingCreationChoices(make('monk', { 'monk.tool': ["thieves-tools"] }))[0];
    expect(monk.remaining).toBe(1);
  });

  it('is a grant of the initial class only', () => {
    // A Bard who multiclassed in from another class picks one instrument (bard.multiclassInstrument).
    const c = { ...make('fighter'), classes: [{ id: 'fighter', level: 1 }, { id: 'bard', level: 1 }] } as Character;
    expect(pendingCreationChoices(c)).toEqual([]);
  });

  it('lists the named picks in the Tools row and drops the descriptive sentence', () => {
    const before = classProficiencies(make('bard')).tools;
    expect(before).toEqual(['Three Musical Instruments of your choice']);
    const after = classProficiencies(make('bard', { 'bard.instruments': ['lute', 'flute', 'drum'] })).tools;
    expect(after).toEqual(['Lute', 'Flute', 'Drum']);
    expect(classProficiencies(make('monk')).tools).toEqual(["One type of Artisan's Tools or Musical Instrument"]);
    expect(classProficiencies(make('monk', { 'monk.tool': ['smiths-tools'] })).tools).toEqual(["Smith's Tools"]);
    expect(classToolPickNames(make('monk', { 'monk.tool': ['viol'] }), 'monk')).toEqual(['Viol']);
    expect(classToolPickNames(make('bard', { 'bard.instruments': ['lute'] }), 'monk')).toEqual([]);
  });

  it('the sanitiser keeps the new keys', () => {
    expect(sanitizeClassChoices({ 'bard.instruments': ['lute'], 'monk.tool': ['viol'], 'x.y': ['a'] })).toEqual({
      'bard.instruments': ['lute'],
      'monk.tool': ['viol'],
    });
  });
});

describe('prefillMonkToolPick (PHB 2024 Core Monk Traits L4493)', () => {
  const entry = "Artisan's Tools or Musical Instrument";
  const feats = (id?: string) => (id ? { classChoices: { 'monk.tool': [id] } } : {});

  it('fills the equipment pick from the tool proficiency', () => {
    expect(prefillMonkToolPick('monk', feats('lute'), feats(), {})).toEqual({ [entry]: 'Lute' });
  });

  it('follows a changed proficiency but keeps a pick the player made by hand', () => {
    const filled = prefillMonkToolPick('monk', feats('lute'), feats(), {});
    expect(prefillMonkToolPick('monk', feats('viol'), feats('lute'), filled)).toEqual({ [entry]: 'Viol' });
    expect(prefillMonkToolPick('monk', feats('viol'), feats('lute'), { [entry]: 'Drum' })).toEqual({ [entry]: 'Drum' });
    expect(prefillMonkToolPick('monk', feats(), feats('lute'), filled)).toEqual({});
  });

  it('does nothing for another class', () => {
    const picks = {};
    expect(prefillMonkToolPick('bard', feats('lute'), feats(), picks)).toBe(picks);
  });
});

describe('the Tools row (BG-08, FLOW-22)', () => {
  it('stores a fixed background tool by display name and reads an old id as that name', () => {
    const acolyte = getBackground('acolyte');
    if (!acolyte) throw new Error('acolyte');
    expect(backgroundToolName(acolyte, acolyte.tool.id)).toBe("Calligrapher's Supplies");
    expect(backgroundToolName(acolyte, 'anything')).toBe('anything');
    expect(backgroundToolName(acolyte, undefined)).toBeUndefined();
    expect(backgroundToolDisplayName('calligraphers-supplies')).toBe("Calligrapher's Supplies");
    expect(backgroundToolDisplayName("Smith's Tools")).toBe("Smith's Tools");
  });

  it('lists class, background and feat tools once each', () => {
    const c = {
      ...make('rogue'),
      backgroundSelection: { id: 'scribe', toolProficiency: 'calligraphers-supplies' },
      advancement: {
        feats: [
          {
            featId: 'skilled',
            level: 0,
            choices: { skills: ['investigation', 'perception'], tools: ['calligraphers-supplies', "Smith's Tools"] },
          },
        ],
      },
    } as Character;
    expect(toolProficiencyList(c)).toEqual(["Thieves' Tools", "Calligrapher's Supplies", "Smith's Tools"]);
  });
});
