import { describe, it, expect } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { ARTISANS_TOOLS, MUSICAL_INSTRUMENTS } from '../../data/class-options';
import { applyBackground } from '../backgrounds';
import { knownLanguages } from '../languages';
import { toolProficiencyList } from '../tool-proficiencies';
import { effectiveSkillTraining } from '../skills';
import { masteryChoices, chooseWeaponMastery } from '../weapon-mastery';
import { findDuplicatePicks, grantedReason, proficienciesAlreadyGranted, removedPickText } from '../proficiency-granted';
import { reconcileWizardDuplicates } from '../wizard-duplicates';
import { EMPTY_ORIGIN_PICKS, INSTRUMENT_NAMES, TOOL_NAMES } from '../origin-feats';

// One source of truth per proficiency type: every source below is named in words, and the picker that
// edits a source leaves its own picks out. The PHB prints no "pick another" rule (it only says the
// Proficiency Bonus is never added twice), so preventing duplicates is the wizard audit decision (Q2).

const ts = 1;
const allocation = [{ ability: 'str' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];

/** A level 1 character of a class with a background applied (the wizard's own build path). */
function build(classId: string, backgroundId: string, over: Partial<Character> = {}, featChoices?: Parameters<typeof applyBackground>[2]['featChoices'], tool?: string): Character {
  const base: Character = { ...createCharacter('Pip'), level: 1, classes: [{ id: classId as never, level: 1 }], species: { id: 'dwarf' } as never, ...over };
  return applyBackground(base, backgroundId as never, { abilityAllocation: allocation, equipmentChoice: 'A', ...(tool ? { toolProficiency: tool } : {}), ...(featChoices ? { featChoices } : {}) }, ts);
}

const lute = MUSICAL_INSTRUMENTS[0];
const flute = MUSICAL_INSTRUMENTS[1];
const drum = MUSICAL_INSTRUMENTS[2];
const smith = ARTISANS_TOOLS[0];

describe('skills', () => {
  it('names the background, the Skilled picks of both feats and the class picks, and leaves out the editor\'s own source', () => {
    const c = build('fighter', 'charlatan', {
      species: { id: 'human', versatileFeat: 'skilled', versatileFeatChoices: { skills: ['arcana', 'nature'], tools: [`Thieves' Tools`] } } as never,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics'] }],
    }, { skills: ['history'], tools: ["Smith's Tools"] });
    const all = proficienciesAlreadyGranted(c, 'skill');
    expect(all.deception).toBe('your Charlatan background');
    expect(all.history).toMatch(/Skilled/);
    expect(all.arcana).toMatch(/Skilled/);
    expect(all.athletics).toBe('your class skill picks');
    expect(proficienciesAlreadyGranted(c, 'skill', ['versatile-feat']).arcana).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'skill', ['background-feat']).history).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'skill', ['class-skills']).athletics).toBeUndefined();
  });

  it('counts a skill granted by a class feature choice and lets that choice ignore itself', () => {
    const c = build('bard', 'sage', { classes: [{ id: 'bard', level: 3, subclassId: 'lore' } as never], classChoices: { 'bard.loreSkills': ['arcana', 'stealth', 'perception'] } });
    expect(proficienciesAlreadyGranted(c, 'skill').stealth).toMatch(/Bonus Proficiencies/);
    expect(proficienciesAlreadyGranted(c, 'skill', ['class-choice:bard.loreSkills']).stealth).toBeUndefined();
    // the background still grants Arcana
    expect(proficienciesAlreadyGranted(c, 'skill', ['class-choice:bard.loreSkills']).arcana).toBe('your Sage background');
  });
});

describe('tools', () => {
  it("names the fixed class tool (Rogue's Thieves' Tools) and the Herbalism Kit of a Druid", () => {
    expect(grantedReason(proficienciesAlreadyGranted(build('rogue', 'soldier'), 'tool'), "Thieves' Tools")).toBe('your Rogue class');
    expect(grantedReason(proficienciesAlreadyGranted(build('druid', 'soldier'), 'tool'), 'Herbalism Kit')).toBe('your Druid class');
  });

  it('names a fixed background tool and drops it when the background picker edits it', () => {
    const c = build('fighter', 'criminal', {}, undefined, 'thieves-tools');
    expect(grantedReason(proficienciesAlreadyGranted(c, 'tool'), "Thieves' Tools")).toBe('your Criminal background');
    expect(grantedReason(proficienciesAlreadyGranted(c, 'tool', ['background-tool']), "Thieves' Tools")).toBeUndefined();
  });

  it('names the chosen background tool and the Musician picks, each ignoring itself', () => {
    const c = build('fighter', 'entertainer', {}, { tools: [flute.name, drum.name, MUSICAL_INSTRUMENTS[3].name] }, lute.name);
    const all = proficienciesAlreadyGranted(c, 'tool');
    expect(grantedReason(all, lute.name)).toBe('your Entertainer background');
    expect(grantedReason(all, flute.name)).toMatch(/Musician feat picks \(background\)/);
    expect(grantedReason(proficienciesAlreadyGranted(c, 'tool', ['background-feat']), flute.name)).toBeUndefined();
    expect(grantedReason(proficienciesAlreadyGranted(c, 'tool', ['background-tool']), lute.name)).toBeUndefined();
  });

  it('names the Human Versatile Crafter picks and the Bard and Monk class picks', () => {
    const human = build('fighter', 'soldier', { species: { id: 'human', versatileFeat: 'crafter', versatileFeatChoices: { tools: ["Mason's Tools", "Potter's Tools", "Tinker's Tools"] } } as never });
    expect(grantedReason(proficienciesAlreadyGranted(human, 'tool'), "Mason's Tools")).toMatch(/Crafter feat picks \(Versatile\)/);
    expect(grantedReason(proficienciesAlreadyGranted(human, 'tool', ['versatile-feat']), "Mason's Tools")).toBeUndefined();
    const bard = build('bard', 'soldier', { classChoices: { 'bard.instruments': [lute.id, flute.id, drum.id] } });
    expect(grantedReason(proficienciesAlreadyGranted(bard, 'tool'), flute.name)).toBe('your Bard tool pick');
    expect(grantedReason(proficienciesAlreadyGranted(bard, 'tool', ['class-choice:bard.instruments']), flute.name)).toBeUndefined();
    const monk = build('monk', 'soldier', { classChoices: { 'monk.tool': [smith.id] } });
    expect(grantedReason(proficienciesAlreadyGranted(monk, 'tool'), smith.name)).toBe('your Monk tool pick');
  });

  it('lists a tool granted twice (Criminal and Rogue) once on the sheet', () => {
    const c = build('rogue', 'criminal', {}, undefined, 'thieves-tools');
    const names = toolProficiencyList(c).filter((t) => t === "Thieves' Tools");
    expect(names).toHaveLength(1);
  });
});

describe('languages', () => {
  it('always holds Common and names the creation and feature picks', () => {
    const c = build('rogue', 'soldier', { languages: { chosen: ['elvish', 'dwarvish'], granted: ['goblin'] } });
    const all = proficienciesAlreadyGranted(c, 'language');
    expect(all.common).toMatch(/Common/);
    expect(all['thieves-cant']).toBe('your class features');
    expect(all.elvish).toBe('your two chosen languages');
    expect(all.goblin).toBe('your class feature language picks');
    expect(proficienciesAlreadyGranted(c, 'language', ['creation-languages']).elvish).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'language', ['feature-languages']).goblin).toBeUndefined();
  });

  it('counts each known language once', () => {
    const c = build('rogue', 'soldier', { languages: { chosen: ['elvish', 'dwarvish'], granted: ['elvish'] } });
    const known = knownLanguages(c);
    expect(known.filter((l) => l === 'elvish')).toHaveLength(1);
    expect(known.filter((l) => l === 'common')).toHaveLength(1);
  });
});

describe('spells', () => {
  it('names species, Magic Initiate (background and Versatile), class, always-prepared and Book of Shadows spells', () => {
    const c = build(
      'warlock',
      'acolyte',
      {
        species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', versatileFeat: undefined } as never,
        spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast'], prepared: ['hex'] } }, pactTome: { cantrips: ['guidance'], rituals: ['alarm'] } } as never,
        classChoices: { 'warlock.invocations': ['pact-of-the-tome'] },
      },
      { spells: { cantrips: ['light', 'thaumaturgy'], level1: ['bless'], ability: 'wis' } },
    );
    const all = proficienciesAlreadyGranted(c, 'spell');
    expect(all.prestidigitation).toMatch(/Elf/);
    expect(all.light).toMatch(/Magic Initiate/);
    expect(all.bless).toMatch(/Magic Initiate/);
    expect(all['eldritch-blast']).toBe('your Warlock spells');
    expect(all.guidance).toBe('your Pact of the Tome picks');
    expect(proficienciesAlreadyGranted(c, 'spell', ['pact-tome']).guidance).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'spell', ['background-feat']).light).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'spell', ['class-spells:warlock'])['eldritch-blast']).toBeUndefined();
    expect(proficienciesAlreadyGranted(c, 'spell', ['species-spells']).prestidigitation).toBeUndefined();
  });

  it('names the Human Versatile Magic Initiate picks', () => {
    const c = build('fighter', 'soldier', {
      species: { id: 'human', versatileFeat: 'magic-initiate-wizard', versatileFeatChoices: { spells: { cantrips: ['fire-bolt', 'mage-hand'], level1: ['shield'], ability: 'int' } } } as never,
    });
    expect(proficienciesAlreadyGranted(c, 'spell')['fire-bolt']).toMatch(/Magic Initiate \(Wizard\) feat picks \(Versatile\)/);
    expect(proficienciesAlreadyGranted(c, 'spell', ['versatile-feat'])['fire-bolt']).toBeUndefined();
  });
});

describe('weapon mastery and feats (already prevented elsewhere)', () => {
  it('stores a weapon mastery kind once and rejects a second pick of the same kind', () => {
    const c = build('fighter', 'soldier');
    const first = chooseWeaponMastery(c, 'longsword');
    expect(first.ok).toBe(true);
    const again = chooseWeaponMastery(first.character, 'longsword');
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('already-chosen');
    expect(masteryChoices(first.character).chosen).toEqual(['longsword']);
  });
});

describe('findDuplicatePicks', () => {
  it('removes the later pick and names the earlier source', () => {
    const r = findDuplicatePicks('tool', [
      { id: 'fixed', label: 'your Criminal background', items: ["Thieves' Tools"], fixed: true },
      { id: 'musician', label: 'your Musician feat picks (background)', items: ["thieves' tools", 'Lute'] },
    ]);
    expect(r.kept.musician).toEqual(['Lute']);
    expect(r.removed).toEqual([
      { kind: 'tool', item: "thieves' tools", from: 'musician', fromLabel: 'your Musician feat picks (background)', grantedBy: 'your Criminal background' },
    ]);
    expect(removedPickText(r.removed[0])).toMatch(/was removed from your Musician feat picks \(background\) because your Criminal background already grants it/);
  });

  it('keeps fixed grants even when two fixed sources overlap, and returns the same arrays when nothing changes', () => {
    const items = ['a'];
    const r = findDuplicatePicks('language', [
      { id: 'one', label: 'x', items: ['elvish'], fixed: true },
      { id: 'two', label: 'y', items: ['elvish'], fixed: true },
      { id: 'three', label: 'z', items },
    ]);
    expect(r.removed).toHaveLength(0);
    expect(r.kept.three).toBe(items);
  });
});

describe('reconcileWizardDuplicates (a change makes an existing pick a duplicate)', () => {
  const base = (preview: Character, over: Partial<Parameters<typeof reconcileWizardDuplicates>[0]> = {}) => ({
    preview,
    classId: preview.classes?.[0]?.id ?? 'fighter',
    toolProficiency: '',
    originPicks: EMPTY_ORIGIN_PICKS,
    versatilePicks: EMPTY_ORIGIN_PICKS,
    features: {},
    chosenLanguages: [] as string[],
    grantedLanguages: [] as string[],
    spellPicks: {},
    skillChoices: [],
    speciesChoices: {},
    ...over,
  });

  it('returns nothing when there is no duplicate', () => {
    expect(reconcileWizardDuplicates(base(build('fighter', 'soldier')))).toBeUndefined();
  });

  it('removes a Versatile tool pick that the new background grants', () => {
    const preview = build('fighter', 'criminal', { species: { id: 'human', versatileFeat: 'crafter', versatileFeatChoices: { tools: ["Thieves' Tools", "Mason's Tools"] } } as never });
    const r = reconcileWizardDuplicates(base(preview, { versatilePicks: { skills: [], tools: ["Thieves' Tools", "Mason's Tools"] } }));
    expect(r?.versatilePicks.tools).toEqual(["Mason's Tools"]);
    expect(r?.removed[0].grantedBy).toBe('your Criminal background');
  });

  it('removes a Bard instrument pick that Musician already grants', () => {
    const preview = build('bard', 'entertainer', { classChoices: { 'bard.instruments': [lute.id, flute.id, drum.id] } }, { tools: [flute.name, MUSICAL_INSTRUMENTS[3].name, MUSICAL_INSTRUMENTS[4].name] }, MUSICAL_INSTRUMENTS[5].name);
    const r = reconcileWizardDuplicates(
      base(preview, { toolProficiency: MUSICAL_INSTRUMENTS[5].name, originPicks: { skills: [], tools: [flute.name, MUSICAL_INSTRUMENTS[3].name, MUSICAL_INSTRUMENTS[4].name] }, features: { classChoices: { 'bard.instruments': [lute.id, flute.id, drum.id] } } }),
    );
    // The class pick is earlier in the order of authority, so the feat pick loses.
    expect(r?.originPicks.tools).not.toContain(flute.name);
    expect(r?.features.classChoices?.['bard.instruments']).toEqual([lute.id, flute.id, drum.id]);
  });

  it('removes a Skilled skill that the background now grants', () => {
    const preview = build('fighter', 'soldier', {}, { skills: ['athletics', 'arcana'] });
    const r = reconcileWizardDuplicates(base(preview, { originPicks: { skills: ['athletics', 'arcana'], tools: [] } }));
    expect(r?.originPicks.skills).toEqual(['arcana']);
  });

  it('removes a feature language that the creation languages already hold', () => {
    const preview = build('rogue', 'soldier', { languages: { chosen: ['elvish', 'dwarvish'], granted: ['elvish'] } });
    const r = reconcileWizardDuplicates(base(preview, { chosenLanguages: ['elvish', 'dwarvish'], grantedLanguages: ['elvish'] }));
    expect(r?.grantedLanguages).toEqual([]);
    expect(r?.chosenLanguages).toEqual(['elvish', 'dwarvish']);
  });

  it('removes a class cantrip that Magic Initiate already grants, and a Book of Shadows pick the class holds', () => {
    const preview = build(
      'warlock',
      'acolyte',
      { spellcasting: { byClass: { warlock: { cantrips: ['light', 'eldritch-blast'] } }, pactTome: { cantrips: ['eldritch-blast'], rituals: [] } } as never },
      { spells: { cantrips: ['light', 'guidance'], level1: ['bless'], ability: 'wis' } },
    );
    const r = reconcileWizardDuplicates(
      base(preview, {
        originPicks: { skills: [], tools: [], spells: { cantrips: ['light', 'guidance'], level1: ['bless'], ability: 'wis' } },
        spellPicks: { cantrips: ['light', 'eldritch-blast'], pactTome: { cantrips: ['eldritch-blast'], rituals: [] } },
      }),
    );
    expect(r?.spellPicks.cantrips).toEqual(['eldritch-blast']);
    expect(r?.spellPicks.pactTome?.cantrips).toEqual([]);
    expect(r?.removed.map((x) => x.item)).toEqual(expect.arrayContaining(['Light', 'Eldritch Blast']));
  });
});

describe('a built character counts a proficiency once', () => {
  it('has a skill proficient once even when two sources named it', () => {
    const c = build('fighter', 'soldier', { classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'perception'] }] });
    // Athletics is a Soldier background skill and a class pick: still one proficiency, bonus added once.
    expect(effectiveSkillTraining(c, 'athletics').proficient).toBe(true);
    const skills = Object.entries(c.skills ?? {}).filter(([, v]) => (v as { proficient?: boolean }).proficient);
    expect(new Set(skills.map(([k]) => k)).size).toBe(skills.length);
  });
});

describe('names agree across the sources, so a duplicate is found', () => {
  it('uses the same tool names in the class options, the background pickers and the feat pickers', () => {
    for (const t of MUSICAL_INSTRUMENTS) expect(INSTRUMENT_NAMES, t.name).toContain(t.name);
    for (const t of [...ARTISANS_TOOLS, ...MUSICAL_INSTRUMENTS]) expect(TOOL_NAMES, t.name).toContain(t.name);
  });
});

describe('old saves', () => {
  it('reads a bare character with no origin, species, class or spell data', () => {
    const bare = createCharacter('Old');
    expect(proficienciesAlreadyGranted(bare, 'skill')).toEqual({});
    expect(proficienciesAlreadyGranted(bare, 'tool')).toEqual({});
    expect(Object.keys(proficienciesAlreadyGranted(bare, 'language'))).toEqual(['common']);
    expect(proficienciesAlreadyGranted(bare, 'spell')).toEqual({});
  });
});