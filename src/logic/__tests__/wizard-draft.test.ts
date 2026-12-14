import { describe, it, expect } from 'vitest';
import { cartCopper, shopCatalog, startingBudgetCopper } from '../starting-equipment';
import {
  WIZARD_DRAFT_KEY,
  clearWizardDraft,
  draftHasProgress,
  isWizardDraft,
  loadWizardDraft,
  resolveDraftStep,
  sanitizeWizardDraft,
  saveWizardDraft,
  type WizardDraft,
} from '../wizard-draft';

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

const draft = (overrides: Partial<WizardDraft> = {}): WizardDraft => ({
  v: 1,
  savedAt: 1700000000000,
  step: 2,
  furthest: 3,
  name: 'Tess',
  classId: 'fighter',
  backgroundId: 'soldier',
  allocation: { str: 2, dex: 1 },
  speciesId: 'dwarf',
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
  details: { age: '40', eyes: 'Grey' },
  equipmentChoice: 'A',
  classOption: 'A',
  classPicks: {},
  cart: { 'gear:rope': 1 },
  trinketRoll: 12,
  ...overrides,
});

describe('wizard draft', () => {
  it('round-trips through storage', () => {
    const s = memoryStorage();
    saveWizardDraft(draft(), s);
    expect(loadWizardDraft(s)).toEqual(draft());
    clearWizardDraft(s);
    expect(loadWizardDraft(s)).toBeNull();
  });

  it('discards corrupt JSON, other versions and unknown content', () => {
    const s = memoryStorage();
    s.setItem(WIZARD_DRAFT_KEY, '{not json');
    expect(loadWizardDraft(s)).toBeNull();
    expect(isWizardDraft({ ...draft(), v: 2 })).toBe(false);
    expect(isWizardDraft(draft({ classId: 'necromancer' }))).toBe(false);
    expect(isWizardDraft(draft({ speciesId: 'kender' }))).toBe(false);
    expect(isWizardDraft(draft({ trinketRoll: 101 }))).toBe(false);
    expect(isWizardDraft(draft({ chosenLanguages: [1 as unknown as string] }))).toBe(false);
    expect(isWizardDraft(draft({ classId: '', backgroundId: '', speciesId: '' }))).toBe(true);
  });

  it('counts a draft as progress once it has a class or a name', () => {
    expect(draftHasProgress(draft({ classId: '', name: '  ' }))).toBe(false);
    expect(draftHasProgress(draft({ classId: '', name: 'Tess' }))).toBe(true);
    expect(draftHasProgress(draft({ name: '' }))).toBe(true);
  });
});

describe('resolveDraftStep', () => {
  // The current step list for a Fighter (Class Features, no Spells) and a Wizard (Spells, no Class Features).
  const fighter = ['class', 'background', 'species', 'skills', 'abilities', 'features', 'equipment', 'details', 'review'];
  const wizard = ['class', 'background', 'species', 'skills', 'abilities', 'equipment', 'spells', 'details', 'review'];
  const casterWithFeatures = ['class', 'background', 'species', 'skills', 'abilities', 'features', 'equipment', 'spells', 'details', 'review'];

  it('maps a legacy numeric step (no ids) from the old order to the same step now', () => {
    // Old Fighter order: class, background, species, skills, features, abilities, details, equipment, review.
    expect(resolveDraftStep(draft({ step: 7, furthest: 7 }), fighter)).toEqual({ step: 6, furthest: 6 }); // equipment
    expect(resolveDraftStep(draft({ step: 4, furthest: 6 }), fighter)).toEqual({ step: 5, furthest: 7 }); // features, details
    expect(resolveDraftStep(draft({ step: 8, furthest: 8 }), fighter)).toEqual({ step: 8, furthest: 8 }); // review
  });
  it('uses saved step ids when present', () => {
    const d = draft({ step: 99, furthest: 99, stepId: 'equipment', furthestId: 'details' });
    expect(resolveDraftStep(d, fighter)).toEqual({ step: 6, furthest: 7 });
  });
  it('resumes a draft saved with Equipment before Class Features on the same named steps', () => {
    // The order before Class Features moved ahead of Equipment: ids were saved, so nothing is guessed.
    const d = draft({ step: 5, furthest: 6, stepId: 'equipment', furthestId: 'features' });
    expect(resolveDraftStep(d, fighter)).toEqual({ step: 6, furthest: 5 });
    const cleric = draft({ step: 6, furthest: 7, stepId: 'equipment', furthestId: 'spells' });
    expect(resolveDraftStep(cleric, casterWithFeatures)).toEqual({ step: 6, furthest: 7 });
  });
  it('translates a legacy draft for a class with Spells and no Class Features', () => {
    // Old Wizard order: ..., skills(3), abilities(4), spells(5), details(6), equipment(7), review(8).
    expect(resolveDraftStep(draft({ classId: 'wizard', step: 7, furthest: 8 }), wizard)).toEqual({ step: 5, furthest: 8 });
  });
  it('clamps an id the class no longer has and an index past the end', () => {
    expect(resolveDraftStep(draft({ stepId: 'spells', furthestId: 'review' }), fighter)).toEqual({ step: 2, furthest: 8 });
    expect(resolveDraftStep(draft({ step: 50, furthest: 50 }), wizard)).toEqual({ step: 8, furthest: 8 });
  });
});

describe('wizard draft step ids', () => {
  it('accepts drafts without the id fields and rejects non-string ids', () => {
    expect(isWizardDraft(draft())).toBe(true);
    expect(isWizardDraft(draft({ stepId: 'equipment', furthestId: 'review' }))).toBe(true);
    expect(isWizardDraft({ ...draft(), stepId: 3 })).toBe(false);
    expect(isWizardDraft({ ...draft(), furthestId: 3 })).toBe(false);
  });
});

describe('sanitizeWizardDraft (resume validation)', () => {
  // Soldier grants Athletics + Intimidation, so a Fighter's own picks must avoid them.
  const valid = (over: Partial<WizardDraft> = {}) => draft({ skillChoices: ['history', 'survival'], ...over });

  it('returns a valid draft unchanged', () => {
    expect(sanitizeWizardDraft(valid())).toEqual(valid());
  });

  it('keeps an old draft that has no optional fields', () => {
    const old = valid();
    expect('features' in old).toBe(false);
    expect(sanitizeWizardDraft(old)).toEqual(old);
  });

  it('clamps an unknown classOption to A', () => {
    expect(sanitizeWizardDraft(valid({ classOption: 'Z' })).classOption).toBe('A');
    expect(sanitizeWizardDraft(valid({ classId: '', classOption: 'B' })).classOption).toBe('A');
  });

  it('keeps a classOption the class offers', () => {
    expect(sanitizeWizardDraft(valid({ classOption: 'B' })).classOption).toBe('B');
  });

  it('drops assignment indexes outside the pool and repeated ones', () => {
    const out = sanitizeWizardDraft(
      valid({
        arrayAssignment: { str: 0, dex: 6, con: -1, int: 0, wis: 1.5, cha: 5 },
        rolledPool: [15, 14, 13],
        rolledAssignment: { str: 2, dex: 3, con: 2 },
      }),
    );
    expect(out.arrayAssignment).toEqual({ str: 0, cha: 5 });
    expect(out.rolledAssignment).toEqual({ str: 2 });
  });

  it('treats every rolled index as invalid when no roll was stored', () => {
    expect(sanitizeWizardDraft(valid({ rolledPool: null, rolledAssignment: { str: 0 } })).rolledAssignment).toEqual({});
  });

  it('trims an overspent cart to the starting gold and drops bad quantities', () => {
    const out = sanitizeWizardDraft(valid({ cart: { 'gear:rope': 1, 'gear:bad': -2, 'gear:half': 0.5 } }));
    expect(out.cart).toEqual({ 'gear:rope': 1 });
    const key = shopCatalog().find((e) => e.costGp > 0)!.key;
    const huge = sanitizeWizardDraft(valid({ cart: { [key]: 100000 } }));
    expect(cartCopper(huge.cart)).toBeLessThanOrEqual(startingBudgetCopper(0, 0) + 100 * 100);
    expect(huge.cart[key]).toBeLessThan(100000);
  });

  it('drops class skill picks the background now grants, or the class list lacks', () => {
    const out = sanitizeWizardDraft(valid({ skillChoices: ['athletics', 'history', 'arcana', 'history', 'survival'] }));
    // Athletics: Soldier background. Arcana: not a Fighter skill. History repeated. Count capped at 2.
    expect(out.skillChoices).toEqual(['history', 'survival']);
  });

  it('drops a species skill choice the background grants', () => {
    const out = sanitizeWizardDraft(
      valid({ speciesId: 'human', speciesChoices: { skillfulSkill: 'athletics', size: 'medium' } }),
    );
    expect(out.speciesChoices).toEqual({ size: 'medium' });
  });

  it('survives a malformed but well-typed draft', () => {
    const out = sanitizeWizardDraft(
      valid({
        classOption: '',
        arrayAssignment: { str: Number.MAX_SAFE_INTEGER },
        rolledPool: [],
        rolledAssignment: { str: 0 },
        cart: { '': 3 },
        skillChoices: ['not-a-skill' as never],
      }),
    );
    expect(out.classOption).toBe('A');
    expect(out.arrayAssignment).toEqual({});
    expect(out.rolledAssignment).toEqual({});
    expect(out.skillChoices).toEqual([]);
  });
});

describe('Origin feat picks in a draft (FEAT-005)', () => {
  const valid = (d: Partial<WizardDraft> = {}) => draft(d);

  it('an older draft without origin picks is still a draft and sanitises to itself', () => {
    const old = valid();
    expect('origin' in old).toBe(false);
    expect(isWizardDraft(JSON.parse(JSON.stringify(old)))).toBe(true);
    const out = sanitizeWizardDraft(old);
    expect(out.origin).toBeUndefined();
    expect({ ...out, origin: undefined }).toEqual({ ...old, origin: undefined, cart: out.cart, skillChoices: out.skillChoices });
  });

  it('rejects a malformed origin block', () => {
    expect(isWizardDraft({ ...valid(), origin: 'x' })).toBe(false);
    expect(isWizardDraft({ ...valid(), origin: { versatileFeat: 3 } })).toBe(false);
    expect(isWizardDraft({ ...valid(), origin: { backgroundPicks: { skills: [1] } } })).toBe(false);
    expect(isWizardDraft({ ...valid(), origin: { versatileFeat: 'alert', versatilePicks: { tools: ['Lute'] } } })).toBe(true);
  });

  it('keeps good picks and drops what the draft can no longer hold', () => {
    const scribe = sanitizeWizardDraft(
      valid({
        backgroundId: 'scribe',
        allocation: { dex: 2, int: 1 },
        toolProficiency: '',
        skillChoices: [],
        origin: { backgroundPicks: { skills: ['stealth', 'investigation', 'nope'], tools: ["Thieves' Tools", 'Lute', 'Drum'] } },
      }),
    );
    // Investigation is the Scribe's own skill and 'nope' is no skill; three picks at most.
    expect(scribe.origin?.backgroundPicks).toEqual({ skills: ['stealth'], tools: ["Thieves' Tools", 'Lute'] });
  });

  it('only a Human keeps a Versatile feat, and not the background feat unless it is Repeatable', () => {
    const human = valid({ speciesId: 'human', speciesChoices: { size: 'medium', skillfulSkill: 'stealth' }, backgroundId: 'guard' });
    expect(sanitizeWizardDraft({ ...human, origin: { versatileFeat: 'alert' } }).origin).toBeUndefined();
    expect(sanitizeWizardDraft({ ...human, origin: { versatileFeat: 'tough' } }).origin?.versatileFeat).toBe('tough');
    expect(sanitizeWizardDraft({ ...human, speciesId: 'dwarf', speciesChoices: {}, origin: { versatileFeat: 'tough' } }).origin).toBeUndefined();
    // Crafter's picks must come from the Fast Crafting table.
    const crafter = sanitizeWizardDraft({ ...human, origin: { versatileFeat: 'crafter', versatilePicks: { tools: ["Smith's Tools", "Thieves' Tools"] } } });
    expect(crafter.origin?.versatilePicks).toEqual({ tools: ["Smith's Tools"] });
  });

  it('a class skill that duplicates an Origin feat pick is dropped', () => {
    const out = sanitizeWizardDraft(
      valid({
        classId: 'fighter',
        backgroundId: 'scribe',
        allocation: { dex: 2, int: 1 },
        skillChoices: ['athletics', 'acrobatics'],
        origin: { backgroundPicks: { skills: ['athletics'] } },
      }),
    );
    expect(out.skillChoices).toEqual(['acrobatics']);
  });
});

describe('Magic Initiate picks in a draft (FEAT-007)', () => {
  it('keeps list spells and the ability, drops off-list or extra picks, and rejects a malformed block', () => {
    const sage = draft({ backgroundId: 'sage', allocation: { int: 2, con: 1 } });
    expect(isWizardDraft({ ...sage, origin: { backgroundPicks: { spells: { cantrips: [1] } } } })).toBe(false);
    const out = sanitizeWizardDraft({
      ...sage,
      origin: {
        backgroundPicks: {
          // Guidance is not a Wizard cantrip; a third cantrip and a second level 1 spell are dropped.
          spells: { cantrips: ['guidance', 'fire-bolt', 'light', 'mage-hand'], level1: ['magic-missile', 'shield'], ability: 'int' },
        },
      },
    });
    expect(out.origin?.backgroundPicks).toEqual({ spells: { cantrips: ['fire-bolt'], level1: ['magic-missile'], ability: 'int' } });
  });

  it('an older Acolyte draft with no spell picks sanitises to itself', () => {
    const old = draft({ backgroundId: 'acolyte', allocation: { int: 2, wis: 1 } });
    expect(sanitizeWizardDraft(old).origin).toBeUndefined();
  });
});

describe('Pact of the Tome picks in a draft (FEAT-008)', () => {
  it('an older Warlock draft without a Tome block is unchanged and still a draft', () => {
    const old = draft({ classId: 'warlock', spellPicks: { cantrips: ['eldritch-blast'], prepared: ['hex'] } });
    expect(isWizardDraft(old)).toBe(true);
    expect(sanitizeWizardDraft(old).spellPicks).toEqual({ cantrips: ['eldritch-blast'], prepared: ['hex'] });
  });

  it('keeps cantrips and Ritual spells, drops anything else, and rejects a malformed block', () => {
    const w = draft({ classId: 'warlock' });
    expect(isWizardDraft({ ...w, spellPicks: { pactTome: { cantrips: [1] } } })).toBe(false);
    const out = sanitizeWizardDraft({
      ...w,
      spellPicks: { pactTome: { cantrips: ['guidance', 'bless', 'light', 'druidcraft', 'mending'], rituals: ['alarm', 'bless', 'detect-magic', 'identify'] } },
    });
    expect(out.spellPicks.pactTome).toEqual({ cantrips: ['guidance', 'light', 'druidcraft'], rituals: ['alarm', 'detect-magic'] });
  });

  it('only a Warlock keeps a Tome block', () => {
    const out = sanitizeWizardDraft(draft({ classId: 'cleric', spellPicks: { pactTome: { cantrips: ['guidance'] } } }));
    expect(out.spellPicks).toEqual({});
  });
});

describe('roll variant in the draft (FLOW-12)', () => {
  it('loads an older draft with no roll block unchanged', () => {
    const old = draft({ abilityMethod: 'roll', rolledPool: [15, 14, 13, 12, 10, 8] });
    expect(isWizardDraft(old)).toBe(true);
    expect('roll' in sanitizeWizardDraft(old)).toBe(false);
    const storage = memoryStorage();
    saveWizardDraft(old, storage);
    expect(loadWizardDraft(storage)).toEqual(old);
  });

  it('keeps a valid roll block through save, load and sanitize', () => {
    const roll = { variant: '3d6-twelve-keep-six', info: { kind: 'twelve' as const, rolls: [10, 11, 12, 13, 14, 15, 9, 8, 7, 6, 5, 4] } };
    const withRoll = draft({ abilityMethod: 'roll', rolledPool: [15, 14, 13, 12, 11, 10], roll });
    const storage = memoryStorage();
    saveWizardDraft(withRoll, storage);
    expect(sanitizeWizardDraft(loadWizardDraft(storage)!).roll).toEqual(roll);
  });

  it('drops an unknown variant or malformed grid instead of resuming with it', () => {
    const bad = draft({ roll: { variant: 'nonsense' } });
    expect(isWizardDraft(bad)).toBe(true);
    expect(sanitizeWizardDraft(bad).roll).toBeUndefined();
    const badGrid = draft({ roll: { variant: 'grid-3d6', gridCells: [1, 2, 3], gridLineId: 'row-1' } });
    expect(sanitizeWizardDraft(badGrid).roll).toEqual({ variant: 'grid-3d6' });
    expect(isWizardDraft({ ...draft(), roll: 'x' })).toBe(false);
  });
});

describe('starting equipment house rules in drafts', () => {
  const wiz = (overrides: Partial<WizardDraft> = {}) =>
    draft({ classId: 'wizard', backgroundId: 'acolyte', classOption: 'A', equipmentChoice: 'A', classPicks: {}, cart: {}, ...overrides });

  it('loads an old draft with neither new field unchanged (merge on, nothing sold)', () => {
    const old = wiz({ cart: { 'equipment:rope': 3 } });
    expect(old.startRules).toBeUndefined();
    expect(isWizardDraft(old)).toBe(true);
    const clean = sanitizeWizardDraft(old);
    expect(clean.cart).toEqual({ 'equipment:rope': 3 });
    expect(clean.sellBack).toBeUndefined();
  });

  it('rejects a malformed rules block', () => {
    expect(isWizardDraft({ ...wiz(), startRules: { mergeDuplicates: 'yes' } })).toBe(false);
    expect(isWizardDraft({ ...wiz(), sellBack: { 'class|weapon:dagger': 'x' } })).toBe(false);
  });

  it('counts the duplicate refund in the purse when trimming the cart', () => {
    // Wizard A 5 GP + Acolyte 8 GP + 1 GP refund for the dropped Robe = 14 GP of 1 GP Ropes.
    expect(sanitizeWizardDraft(wiz({ cart: { 'equipment:rope': 14 } })).cart).toEqual({ 'equipment:rope': 14 });
    const off = sanitizeWizardDraft(wiz({ cart: { 'equipment:rope': 14 }, startRules: { mergeDuplicates: false } }));
    expect(off.cart).toEqual({ 'equipment:rope': 13 });
  });

  it('keeps sell-backs only while sell back is on, clamped to what exists', () => {
    const on = sanitizeWizardDraft(wiz({ startRules: { sellBack: true }, sellBack: { 'class|weapon:dagger': 9, 'class|weapon:gone': 1 } }));
    expect(on.sellBack).toEqual({ 'class|weapon:dagger': 2 });
    // Two Daggers sold = +4 GP of purse, so 18 GP of purchases fit.
    expect(sanitizeWizardDraft(wiz({ startRules: { sellBack: true }, sellBack: { 'class|weapon:dagger': 2 }, cart: { 'equipment:rope': 18 } })).cart).toEqual({ 'equipment:rope': 18 });
    const off = sanitizeWizardDraft(wiz({ sellBack: { 'class|weapon:dagger': 2 } }));
    expect(off.sellBack).toEqual({});
  });
});