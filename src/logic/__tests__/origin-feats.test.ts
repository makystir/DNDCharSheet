import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { applyBackground } from '../backgrounds';
import { applyFeat, characterFeats, featGrantedSkills, featGrantedTools, storedFeats } from '../feats';
import {
  backgroundFeatOwnChoices,
  originFeatHasPicks,
  originFeatNeeds,
  originFeatProgress,
  sanitizeFeatChoices,
  sanitizeVersatile,
  versatileFeatAllowed,
  versatileFeatOptions,
  versatileSelection,
} from '../origin-feats';
import { validateSharedPayload } from '../share-validate';

function human(extra: Record<string, unknown> = {}): Character {
  return { ...createCharacter('Hu'), species: { id: 'human', ...extra } } as Character;
}

describe('origin feat picks (PHB 2024 ch.5 Origin feats)', () => {
  it('knows what Crafter, Musician and Skilled ask for', () => {
    expect(originFeatNeeds('crafter')).toMatchObject({ tools: 3, skillsOrTools: 0 });
    expect(originFeatNeeds('crafter').toolOptions).toHaveLength(8);
    expect(originFeatNeeds('musician')).toMatchObject({ tools: 3 });
    expect(originFeatNeeds('musician').toolOptions).toHaveLength(10);
    expect(originFeatNeeds('skilled')).toMatchObject({ skillsOrTools: 3, tools: 0 });
    expect(originFeatNeeds('magic-initiate-wizard').spellList).toBe('wizard');
    expect(originFeatNeeds('alert').spellList).toBeUndefined();
    expect(originFeatHasPicks('alert')).toBe(false);
    expect(originFeatHasPicks('skilled')).toBe(true);
  });

  it('counts picks made against picks owed', () => {
    expect(originFeatProgress('crafter', undefined)).toEqual({ have: 0, need: 3 });
    expect(originFeatProgress('crafter', { tools: ["Smith's Tools", "Mason's Tools"] })).toEqual({ have: 2, need: 3 });
    // A tool outside the Fast Crafting table does not count for Crafter.
    expect(originFeatProgress('crafter', { tools: ["Thieves' Tools"] })).toEqual({ have: 0, need: 3 });
    expect(originFeatProgress('skilled', { skills: ['stealth'], tools: ["Thieves' Tools"] })).toEqual({ have: 2, need: 3 });
    expect(originFeatProgress('alert', undefined)).toEqual({ have: 0, need: 0 });
  });

  it('applies the Repeatable rule to Human Versatile (PHB L8364)', () => {
    expect(versatileFeatAllowed('alert', 'alert')).toBe(false);
    expect(versatileFeatAllowed('alert', 'tough')).toBe(true);
    // Skilled is Repeatable (L8536); Magic Initiate is a different catalog entry per spell list (L8518).
    expect(versatileFeatAllowed('skilled', 'skilled')).toBe(true);
    expect(versatileFeatAllowed('magic-initiate-cleric', 'magic-initiate-wizard')).toBe(true);
    expect(versatileFeatAllowed('magic-initiate-cleric', 'magic-initiate-cleric')).toBe(false);
    // Only Origin feats qualify.
    expect(versatileFeatAllowed('grappler', undefined)).toBe(false);
    expect(versatileFeatOptions().every((f) => f.category === 'origin')).toBe(true);
  });
});

describe('Human Versatile on the character', () => {
  it('shows up in characterFeats but is never written to advancement.feats', () => {
    const c = human({ versatileFeat: 'tough' });
    expect(characterFeats(c).map((f) => f.featId)).toEqual(['tough']);
    expect(storedFeats(c)).toEqual([]);
    const after = applyFeat(c, { featId: 'alert', level: 0 }, 1);
    expect(storedFeats(after).map((f) => f.featId)).toEqual(['alert']);
    expect(characterFeats(after).map((f) => f.featId)).toEqual(['alert', 'tough']);
  });

  it('is ignored for a non-Human, an unknown feat and a non-Origin feat', () => {
    expect(versatileSelection({ id: 'elf', versatileFeat: 'tough' } as Character['species'])).toBeUndefined();
    expect(versatileSelection({ id: 'human', versatileFeat: 'nope' } as Character['species'])).toBeUndefined();
    expect(versatileSelection({ id: 'human', versatileFeat: 'grappler' } as Character['species'])).toBeUndefined();
    expect(versatileSelection({ id: 'human' })).toBeUndefined();
  });

  it('grants Skilled skills and tools from the species', () => {
    const c = human({
      versatileFeat: 'skilled',
      versatileFeatChoices: { skills: ['stealth', 'arcana'], tools: ["Thieves' Tools"] },
    });
    expect(featGrantedSkills(c)).toEqual({ stealth: 'Skilled (feat)', arcana: 'Skilled (feat)' });
    expect(featGrantedTools(c)).toEqual({ "Thieves' Tools": 'Skilled (feat)' });
  });
});

describe('a background feat with picks', () => {
  const base = (): Character => ({ ...createCharacter('Sc'), level: 1 }) as Character;

  it('keeps the background skills and tool out of the feat-only readers', () => {
    const c = applyBackground(
      base(),
      'scribe',
      {
        abilityAllocation: [
          { ability: 'dex', amount: 2 },
          { ability: 'int', amount: 1 },
        ],
        toolProficiency: "Calligrapher's Supplies",
        equipmentChoice: 'B',
        featChoices: { skills: ['stealth'], tools: ["Thieves' Tools", "Smith's Tools"] },
      },
      1,
    );
    const level0 = storedFeats(c).find((f) => f.level === 0);
    expect(level0?.choices?.skills).toEqual(['investigation', 'perception', 'stealth']);
    expect(level0?.choices?.tools).toEqual(["Calligrapher's Supplies", "Thieves' Tools", "Smith's Tools"]);
    expect(backgroundFeatOwnChoices(c)).toEqual({ skills: ['stealth'], tools: ["Thieves' Tools", "Smith's Tools"] });
    expect(featGrantedSkills(c)).toEqual({ stealth: 'Skilled (feat)' });
    expect(featGrantedTools(c)).toEqual({ "Thieves' Tools": 'Skilled (feat)', "Smith's Tools": 'Skilled (feat)' });
  });

  it('a background with no picks keeps the old shape (skills + tool only)', () => {
    const c = applyBackground(
      base(),
      'acolyte',
      { abilityAllocation: [{ ability: 'wis', amount: 2 }, { ability: 'int', amount: 1 }], equipmentChoice: 'B' },
      1,
    );
    expect(storedFeats(c)[0].choices?.skills).toEqual(['insight', 'religion']);
    expect(featGrantedSkills(c)).toEqual({});
    expect(backgroundFeatOwnChoices(c)).toBeUndefined();
  });
});

describe('old saves, drafts and share codes load unchanged', () => {
  const oldSave = {
    ...createCharacter('Old Human'),
    species: { id: 'human', size: 'medium', skillfulSkill: 'stealth' },
    advancement: { feats: [{ featId: 'alert', level: 0, choices: { skills: ['insight', 'religion'], tools: ['calligraphers-supplies'] } }] },
    backgroundSelection: { id: 'acolyte', toolProficiency: 'calligraphers-supplies' },
  };

  it('sanitizeVersatile leaves a species without Versatile fields alone', () => {
    const species = { id: 'human', size: 'medium', skillfulSkill: 'stealth' };
    const copy = structuredClone(species);
    sanitizeVersatile(species);
    expect(species).toEqual(copy);
  });

  it('sanitizeVersatile drops an unusable feat and keeps a good one', () => {
    const bad: Record<string, unknown> = { id: 'human', versatileFeat: 'grappler', versatileFeatChoices: { tools: ['x'] } };
    sanitizeVersatile(bad);
    expect(bad).toEqual({ id: 'human' });
    const good: Record<string, unknown> = {
      id: 'human',
      versatileFeat: 'skilled',
      versatileFeatChoices: { skills: ['stealth', 'not-a-skill'], tools: ['A', 'A', 5], extra: 1 },
    };
    sanitizeVersatile(good);
    expect(good).toEqual({ id: 'human', versatileFeat: 'skilled', versatileFeatChoices: { skills: ['stealth'], tools: ['A'] } });
  });

  it('sanitizeFeatChoices rejects wrong shapes', () => {
    expect(sanitizeFeatChoices('x')).toBeUndefined();
    expect(sanitizeFeatChoices([])).toBeUndefined();
    expect(sanitizeFeatChoices({ skills: 'stealth' })).toBeUndefined();
  });

  it('an import and a share code of an old save keep the species and feats as they were', () => {
    const json = JSON.stringify(oldSave);
    const imported = importFromJSON(json);
    expect(imported.success).toBe(true);
    expect(imported.character?.species).toEqual(oldSave.species);
    expect(imported.character?.advancement?.feats).toEqual(oldSave.advancement.feats);
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) {
      expect(shared.character.species).toEqual(oldSave.species);
      expect(shared.character.advancement?.feats).toEqual(oldSave.advancement.feats);
    }
  });

  it('a share code with a bogus Versatile feat loses only that field', () => {
    const json = JSON.stringify({ ...oldSave, species: { ...oldSave.species, versatileFeat: 'wat' } });
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.species).toEqual(oldSave.species);
  });
});
