import { describe, expect, it } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import { validateSharedPayload } from '../share-validate';
import { getSpell } from '../../data/spells';
import { applyFeat, storedFeats } from '../feats';
import { characterCompleteness } from '../completeness';
import { grantedSpellSources } from '../granted-spells';
import { characterResources } from '../resources';
import { canCastAsRitual } from '../cast-spell';
import { characterDuplicateFlags, proficienciesAlreadyGranted } from '../proficiency-granted';
import { featSpellOptions, featSpellRule, readFeatSpellPicks } from '../feat-spell-rules';
import { applyFeatSpellPicks, featSpellPicksLocked, pendingFeatSpellPicks } from '../feat-spell-picks';

// PHB 2024 chapter 5 "Feat List": Magic Initiate (L8506), Fey-Touched (L8690), Shadow-Touched (L8914), Ritual Caster (L8884).
const ts = 1;

function fighter(level: number, over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Pip'),
    level,
    classes: [{ id: 'fighter', level }],
    abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 14 },
    species: { id: 'dwarf' } as never,
    ...over,
  };
}

const ids = (featId: string, kind: 'cantrip' | 'level1') => featSpellOptions(featSpellRule(featId)!, kind).map((s) => s.id);
const take = (c: Character, selection: FeatSelection): Character => applyFeat(c, selection, ts);
const FEY: FeatSelection = { featId: 'fey-touched', level: 4, abilityIncreases: { cha: 1 } };
const items = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('feat-spells:'));

describe('feat spell rules', () => {
  it('offers only the schools, lists and Ritual tag the feats name', () => {
    expect(ids('fey-touched', 'level1').every((id) => ['divination', 'enchantment'].includes(getSpell(id)!.school))).toBe(true);
    expect(ids('shadow-touched', 'level1').every((id) => ['illusion', 'necromancy'].includes(getSpell(id)!.school))).toBe(true);
    expect(ids('ritual-caster', 'level1').length).toBeGreaterThan(0);
    expect(ids('ritual-caster', 'level1').every((id) => getSpell(id)!.ritual === true && getSpell(id)!.level === 1)).toBe(true);
    expect(ids('magic-initiate-druid', 'cantrip')).toContain('druidcraft');
    expect(ids('magic-initiate-druid', 'cantrip')).not.toContain('fire-bolt');
  });
});

describe('applyFeatSpellPicks', () => {
  it('saves a valid Fey-Touched pick and shows it with Misty Step, the increased ability and two free-cast trackers', () => {
    const [pick] = ids('fey-touched', 'level1');
    const c = take(fighter(4), FEY);
    expect(items(c)).toHaveLength(1);
    const saved = applyFeatSpellPicks(c, FEY, { cantrips: [], level1: [pick] });
    expect(saved).not.toBe(c);
    expect(readFeatSpellPicks(storedFeats(saved)[0]).level1).toEqual([pick]);
    const source = grantedSpellSources(saved).find((s) => s.originId === 'fey-touched')!;
    expect(source.ability).toBe('cha');
    expect(source.spells).toEqual([pick, 'misty-step']);
    const trackers = characterResources(saved).map((r) => r.id);
    for (const free of source.freeCasts) expect(trackers).toContain(free.resource);
    expect(source.freeCasts.map((f) => f.spellId)).toEqual([pick, 'misty-step']);
  });

  it('refuses a spell of the wrong level, school or count, and an ability the feat does not offer', () => {
    const c = take(fighter(4), FEY);
    const [pick] = ids('fey-touched', 'level1');
    expect(applyFeatSpellPicks(c, FEY, { cantrips: [], level1: ['burning-hands'] })).toBe(c);
    expect(applyFeatSpellPicks(c, FEY, { cantrips: ['guidance'], level1: [pick] })).toBe(c);
    expect(applyFeatSpellPicks(c, FEY, { cantrips: [], level1: [pick, ids('fey-touched', 'level1')[1]] })).toBe(c);
    expect(applyFeatSpellPicks(c, FEY, { cantrips: [], level1: [pick], ability: 'cha' })).toBe(c);
    expect(applyFeatSpellPicks(c, { featId: 'fey-touched', level: 8 }, { cantrips: [], level1: [pick] })).toBe(c);
  });

  it('refuses a spell another source grants, naming the source (the same spell under two abilities is not allowed)', () => {
    const highElf = fighter(4, { species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int' } as never });
    const c = take(highElf, FEY);
    // High Elf grants Detect Magic (Divination, level 1) from level 3 (PHB 2024 p.190).
    expect(proficienciesAlreadyGranted(c, 'spell')['detect-magic']).toMatch(/Elf/);
    expect(applyFeatSpellPicks(c, FEY, { cantrips: [], level1: ['detect-magic'] })).toBe(c);
    const other = ids('fey-touched', 'level1').find((id) => id !== 'detect-magic')!;
    expect(applyFeatSpellPicks(c, FEY, { cantrips: [], level1: [other] })).not.toBe(c);
  });

  it('saves Magic Initiate in a feat slot (two cantrips, one level 1 spell, the ability) and refuses a repeat across copies', () => {
    const mi = (list: string): FeatSelection => ({ featId: `magic-initiate-${list}`, level: 4 });
    const c1 = take(fighter(8), mi('cleric'));
    expect(items(c1)[0]).toMatchObject({ have: 0, need: 4 });
    const done = applyFeatSpellPicks(c1, mi('cleric'), { cantrips: ['guidance', 'sacred-flame'], level1: ['bless'], ability: 'wis' });
    expect(items(done)).toHaveLength(0);
    const source = grantedSpellSources(done).find((s) => s.originId === 'magic-initiate-cleric')!;
    expect(source).toMatchObject({ ability: 'wis', cantrips: ['guidance', 'sacred-flame'], spells: ['bless'] });
    // A second copy needs a different list (L8518) and cannot repeat Guidance, even under another ability.
    const c2 = take({ ...done }, { ...mi('druid'), level: 8 });
    expect(applyFeatSpellPicks(c2, { featId: 'magic-initiate-druid', level: 8 }, { cantrips: ['guidance', 'druidcraft'], level1: ['goodberry'], ability: 'int' })).toBe(c2);
    expect(applyFeatSpellPicks(c2, { featId: 'magic-initiate-druid', level: 8 }, { cantrips: ['thorn-whip', 'druidcraft'], level1: ['goodberry'], ability: 'int' })).not.toBe(c2);
  });

  it('applyFeat refuses a feat whose spell picks are illegal or duplicate another source', () => {
    const c = fighter(4);
    expect(take(c, { ...FEY, choices: { spells: { cantrips: [], level1: ['burning-hands'] } } })).toBe(c);
    expect(take(c, { ...FEY, choices: { spells: { cantrips: [], level1: [ids('fey-touched', 'level1')[0]] } } })).not.toBe(c);
  });

  it('Ritual Caster takes Proficiency Bonus spells and owes one more when the bonus rises', () => {
    const RC: FeatSelection = { featId: 'ritual-caster', level: 4, abilityIncreases: { wis: 1 } };
    const rituals = ids('ritual-caster', 'level1');
    const c = take(fighter(4), RC);
    expect(items(c)[0]).toMatchObject({ have: 0, need: 2 });
    const two = applyFeatSpellPicks(c, RC, { cantrips: [], level1: rituals.slice(0, 2) });
    expect(items(two)).toHaveLength(0);
    expect(applyFeatSpellPicks(two, RC, { cantrips: [], level1: rituals.slice(0, 3) })).toBe(two);
    const grown = { ...two, level: 5 };
    expect(pendingFeatSpellPicks(grown)[0]).toMatchObject({ have: 2, need: 3 });
    const three = applyFeatSpellPicks(grown, RC, { cantrips: [], level1: rituals.slice(0, 3) });
    expect(readFeatSpellPicks(storedFeats(three)[0]).level1).toEqual(rituals.slice(0, 3));
    expect(grantedSpellSources(three).find((s) => s.originId === 'ritual-caster')?.ability).toBe('wis');
    // The feat's spells are always prepared, so a non-caster can cast them as Rituals (PHB 2024 "Rituals").
    expect(canCastAsRitual(three, rituals[0])).toBe(true);
    expect(canCastAsRitual(c, rituals[0])).toBe(false);
  });

  it('locks a complete Fey-Touched pick until the retraining house rule is on; Magic Initiate stays changeable', () => {
    const [a, b] = ids('fey-touched', 'level1');
    const saved = applyFeatSpellPicks(take(fighter(4), FEY), FEY, { cantrips: [], level1: [a] });
    expect(featSpellPicksLocked(saved, storedFeats(saved)[0])).toBe(true);
    expect(applyFeatSpellPicks(saved, FEY, { cantrips: [], level1: [b] })).toBe(saved);
    const retraining = { ...saved, houseRules: { retraining: true } };
    expect(readFeatSpellPicks(storedFeats(applyFeatSpellPicks(retraining, FEY, { cantrips: [], level1: [b] }))[0]).level1).toEqual([b]);
    const mi: FeatSelection = { featId: 'magic-initiate-wizard', level: 4 };
    const full = applyFeatSpellPicks(take(fighter(4), mi), mi, { cantrips: ['fire-bolt', 'light'], level1: ['sleep'], ability: 'int' });
    expect(featSpellPicksLocked(full, storedFeats(full)[0])).toBe(false);
    expect(applyFeatSpellPicks(full, mi, { cantrips: ['fire-bolt', 'mage-hand'], level1: ['sleep'], ability: 'int' })).not.toBe(full);
  });
});

describe('completeness row and saved data', () => {
  it('golden: a Shadow-Touched slot feat owes its spell until it is picked, one-tap fix on the Spells page', () => {
    const ST: FeatSelection = { featId: 'shadow-touched', level: 4, abilityIncreases: { int: 1 } };
    const before = take(fighter(4), ST);
    expect(items(before)).toMatchObject([{ id: 'feat-spells:4:shadow-touched', severity: 'required', area: 'spells', have: 0, need: 1, countsInBadge: true, fix: { page: 'spells', anchor: 'feat-spell-picks' } }]);
    const after = applyFeatSpellPicks(before, ST, { cantrips: [], level1: [ids('shadow-touched', 'level1')[0]] });
    expect(items(after)).toHaveLength(0);
    expect(grantedSpellSources(after).find((s) => s.originId === 'shadow-touched')?.spells).toContain('invisibility');
  });

  it('Telekinetic and Telepathic show their fixed spell with the increased ability and need no pick', () => {
    const c = take(take(fighter(8), { featId: 'telekinetic', level: 4, abilityIncreases: { int: 1 } }), { featId: 'telepathic', level: 8, abilityIncreases: { wis: 1 } });
    expect(items(c)).toHaveLength(0);
    const sources = grantedSpellSources(c);
    expect(sources.find((s) => s.originId === 'telekinetic')).toMatchObject({ cantrips: ['mage-hand'], ability: 'int' });
    const telepathic = sources.find((s) => s.originId === 'telepathic')!;
    expect(telepathic).toMatchObject({ spells: ['detect-thoughts'], ability: 'wis' });
    expect(characterResources(c).map((r) => r.id)).toContain(telepathic.freeCasts[0].resource);
  });

  it('an old save with the feat and no spell picks loads, owes the pick, and a garbled pick block does not crash', () => {
    const old = { ...fighter(4), advancement: { feats: [FEY] } } as Character;
    const json = JSON.stringify(old);
    const imported = importFromJSON(json);
    expect(imported.success).toBe(true);
    const loaded = imported.character as Character;
    expect(loaded.advancement?.feats).toEqual([FEY]);
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    expect(items(loaded)).toHaveLength(1);
    expect(grantedSpellSources(loaded).find((s) => s.originId === 'fey-touched')?.spells).toEqual(['misty-step']);
    const garbled = { ...old, advancement: { feats: [{ ...FEY, choices: { spells: { cantrips: 'x', level1: [7, 'nope', 'burning-hands'], ability: 'str' } } }] } } as unknown as Character;
    expect(() => characterCompleteness(garbled)).not.toThrow();
    expect(() => characterDuplicateFlags(garbled)).not.toThrow();
    expect(items(garbled)).toHaveLength(1);
  });
});
