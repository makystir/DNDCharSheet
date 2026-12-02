import { describe, it, expect } from 'vitest';
import { MONSTER_MANUAL_2024_LIST } from '../../data/monster-manual-2024';
import type { DmCombatant, DmEncounter } from '../../types/dm';
import {
  addCombatants,
  addEffect,
  applyInitiativeScores,
  combatantFromMonsterManual,
  combatantsMissingInitiative,
  createEncounter,
  customCombatant,
  duplicateCombatant,
  duplicateEncounter,
  initiativeScoreFor,
  isBloodied,
  isInLair,
  nextTurn,
  removeCombatant,
  removeEffect,
  resetAbilities,
  restoreAbility,
  rollInitiatives,
  rollRecharge,
  setActsAfter,
  setInLair,
  setOngoing,
  setReactionUsed,
  sortByInitiative,
  spendAbility,
  startEncounter,
  toggleLairUsed,
} from '../dm-encounter';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { saveEncounter } from '../dm-encounter';
import { parseDmData, sanitizeDmData } from '../dm-sanitize';
import { combatantFromLibrary, builtInMonsters } from '../dm-library';

const entry = (name: string) => MONSTER_MANUAL_2024_LIST.find((e) => e.name === name)!;

function running(list: DmCombatant[]): DmEncounter {
  const enc = addCombatants(createEncounter('e', 'T', 1), list);
  const started = startEncounter(enc);
  if (!started.ok) throw new Error(started.error);
  return started.encounter;
}

const mon = (id: string, init: number, name = id): DmCombatant => ({ ...customCombatant(id, { name, ac: 10, hpMax: 10, initiativeMod: 0 }), initiative: init });
const get = (enc: DmEncounter, id: string) => enc.combatants.find((c) => c.id === id)!;

describe('limited-use abilities (O02)', () => {
  const aboleth = () => ({ ...combatantFromMonsterManual(entry('Aboleth'), 'a'), initiative: 10 });

  it('are copied from the stat block when a combatant is built', () => {
    const c = combatantFromMonsterManual(entry('Aboleth'), 'a');
    expect(c.abilities?.find((a) => a.name === 'Legendary Resistance')).toMatchObject({ kind: 'uses', max: 3, maxLair: 4, used: 0 });
  });

  it('come through the library for a built-in monster and a custom monster', () => {
    const lib = builtInMonsters().find((m) => m.key === 'monster-manual:Aboleth')!;
    expect(combatantFromLibrary(lib, 'x')?.abilities?.length).toBeGreaterThan(0);
    const custom = {
      ...lib,
      key: 'custom:z',
      origin: 'custom' as const,
      traits: [{ name: 'Legendary Resistance (2/Day)', description: '' }],
      actions: [{ name: 'Fire Breath (Recharge 5-6)', description: '' }],
    };
    const c = combatantFromLibrary(custom, 'y')!;
    expect(c.abilities?.map((a) => a.kind)).toEqual(['uses', 'recharge']);
  });

  it('spends and restores uses within the maximum', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [aboleth()]);
    const lr = get(enc, 'a').abilities!.find((a) => a.name === 'Legendary Resistance')!;
    for (let i = 0; i < 5; i++) enc = spendAbility(enc, 'a', lr.id);
    expect(get(enc, 'a').abilities!.find((a) => a.id === lr.id)!.used).toBe(3);
    enc = restoreAbility(enc, 'a', lr.id);
    expect(get(enc, 'a').abilities!.find((a) => a.id === lr.id)!.used).toBe(2);
    enc = resetAbilities(enc, 'a');
    expect(get(enc, 'a').abilities!.every((a) => a.used === 0)).toBe(true);
  });

  it('switches to the in-lair count while the creature is in its lair', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [aboleth()]);
    const lr = get(enc, 'a').abilities!.find((a) => a.name === 'Legendary Resistance')!;
    for (let i = 0; i < 4; i++) enc = spendAbility(enc, 'a', lr.id);
    expect(get(enc, 'a').abilities!.find((a) => a.id === lr.id)!.used).toBe(3);
    enc = setInLair(enc, 'a', true);
    expect(isInLair(get(enc, 'a'))).toBe(true);
    expect(get(enc, 'a').legendary?.max).toBe(4);
    enc = spendAbility(enc, 'a', lr.id);
    expect(get(enc, 'a').abilities!.find((a) => a.id === lr.id)!.used).toBe(4);
  });

  it('keeps an in-lair flag for a creature with no in-lair legendary count', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [mon('m', 5)]);
    enc = setInLair(enc, 'm', true);
    expect(isInLair(get(enc, 'm'))).toBe(true);
    enc = setInLair(enc, 'm', false);
    expect(get(enc, 'm').inLair).toBeUndefined();
  });

  it('rolls recharge with an injected RNG and recharges only within the range', () => {
    const source = MONSTER_MANUAL_2024_LIST.find((x) => x.actions.some((a) => a.recharge === '5-6'))!;
    let enc = addCombatants(createEncounter('e', 'T', 1), [{ ...combatantFromMonsterManual(source, 'd'), initiative: 3 }]);
    const r = get(enc, 'd').abilities!.find((a) => a.kind === 'recharge')!;
    expect(rollRecharge(enc, 'd', r.id, () => 0)).toBeUndefined(); // not spent yet
    enc = spendAbility(enc, 'd', r.id);
    expect(get(enc, 'd').abilities!.find((a) => a.id === r.id)!.available).toBe(false);
    const miss = rollRecharge(enc, 'd', r.id, () => 0.5)!; // 1 + floor(0.5 * 6) = 4
    expect(miss.result).toEqual({ roll: 4, recharged: false });
    expect(get(miss.encounter, 'd').abilities!.find((a) => a.id === r.id)!.available).toBe(false);
    const hit = rollRecharge(enc, 'd', r.id, () => 0.84)!; // 1 + floor(0.84 * 6) = 6
    expect(hit.result).toEqual({ roll: 6, recharged: true });
    expect(get(hit.encounter, 'd').abilities!.find((a) => a.id === r.id)!.available).toBe(true);
  });

  it('reminds the DM to roll recharge at the start of that creature turn', () => {
    const source = MONSTER_MANUAL_2024_LIST.find((x) => x.actions.some((a) => a.recharge === '5-6'))!;
    const dragon = { ...combatantFromMonsterManual(source, 'd'), initiative: 5 };
    let enc = running([mon('p', 9), dragon]);
    const r = get(enc, 'd').abilities!.find((a) => a.kind === 'recharge')!;
    enc = spendAbility(enc, 'd', r.id);
    enc = nextTurn(enc);
    expect(enc.log.some((l) => l.includes('roll recharge') && l.includes(r.name))).toBe(true);
  });

  it('resets in a duplicate and in a copied encounter', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [aboleth()]);
    const lr = get(enc, 'a').abilities!.find((a) => a.name === 'Legendary Resistance')!;
    enc = spendAbility(enc, 'a', lr.id);
    let n = 0;
    const dup = duplicateCombatant(enc, 'a', () => `n${++n}`);
    expect(dup.combatants[1].abilities!.every((a) => a.used === 0)).toBe(true);
    const copy = duplicateEncounter(enc, () => `c${++n}`, 5);
    expect(copy.combatants[0].abilities!.every((a) => a.used === 0)).toBe(true);
  });
});

describe('effect timers, reactions, bloodied, ongoing (O07)', () => {
  it('counts an effect down at each new round and removes it at 0', () => {
    let enc = running([mon('a', 10), mon('b', 5)]);
    enc = addEffect(enc, 'b', "Hunter's Mark", 2);
    enc = nextTurn(nextTurn(enc)); // new round 2
    expect(get(enc, 'b').effects?.[0].rounds).toBe(1);
    enc = nextTurn(nextTurn(enc)); // new round 3
    expect(get(enc, 'b').effects).toEqual([]);
    expect(enc.log.some((l) => l.includes('has run out'))).toBe(true);
  });

  it('keeps an open-ended effect until removed', () => {
    let enc = running([mon('a', 10)]);
    enc = addEffect(enc, 'a', 'Blessed');
    const id = get(enc, 'a').effects![0].id;
    enc = nextTurn(nextTurn(enc));
    expect(get(enc, 'a').effects).toHaveLength(1);
    enc = removeEffect(enc, 'a', id);
    expect(get(enc, 'a').effects).toBeUndefined();
  });

  it('ignores an empty label', () => {
    const enc = running([mon('a', 10)]);
    expect(addEffect(enc, 'a', '   ', 2)).toBe(enc);
  });

  it('clears Reaction used at the start of that combatant turn', () => {
    let enc = running([mon('a', 10), mon('b', 5)]);
    enc = setReactionUsed(enc, 'a', true);
    expect(get(enc, 'a').reactionUsed).toBe(true);
    enc = nextTurn(enc); // b
    expect(get(enc, 'a').reactionUsed).toBe(true);
    enc = nextTurn(enc); // a again
    expect(get(enc, 'a').reactionUsed).toBeUndefined();
  });

  it('is Bloodied at half its Hit Points or fewer, but not when dead or above half', () => {
    const c = customCombatant('x', { name: 'X', ac: 10, hpMax: 10, initiativeMod: 0 });
    expect(isBloodied(c)).toBe(false);
    expect(isBloodied({ ...c, hp: { ...c.hp, hp: 6 } })).toBe(false);
    expect(isBloodied({ ...c, hp: { ...c.hp, hp: 5 } })).toBe(true);
    expect(isBloodied({ ...c, hp: { ...c.hp, hp: 0 } })).toBe(true);
    expect(isBloodied({ ...c, hp: { ...c.hp, hp: 0, dead: true } })).toBe(false);
  });

  it('logs the ongoing reminder when that turn starts and never applies it', () => {
    let enc = running([mon('a', 10), mon('b', 5)]);
    enc = setOngoing(enc, 'b', ' 1d6 acid ');
    expect(get(enc, 'b').ongoing).toBe('1d6 acid');
    const hp = get(enc, 'b').hp.hp;
    enc = nextTurn(enc); // b
    expect(enc.log.some((l) => l.includes('ongoing effect: 1d6 acid'))).toBe(true);
    expect(get(enc, 'b').hp.hp).toBe(hp);
    enc = setOngoing(enc, 'b', '');
    expect(get(enc, 'b').ongoing).toBeUndefined();
  });
});

describe('Initiative scores (optional rule, DMG 2024)', () => {
  it('is 10 plus the modifier, +5 with Advantage and -5 with Disadvantage', () => {
    expect(initiativeScoreFor(3)).toBe(13);
    expect(initiativeScoreFor(3, 'advantage')).toBe(18);
    expect(initiativeScoreFor(-1, 'disadvantage')).toBe(4);
  });

  it('fills missing Initiative with the score, with -5 for a surprised combatant', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [
      customCombatant('a', { name: 'A', ac: 10, hpMax: 5, initiativeMod: 2 }),
      { ...customCombatant('b', { name: 'B', ac: 10, hpMax: 5, initiativeMod: 2 }), surprised: true },
      { ...customCombatant('c', { name: 'C', ac: 10, hpMax: 5, initiativeMod: 0 }), initiative: 20 },
    ]);
    enc = applyInitiativeScores(enc);
    expect(get(enc, 'a').initiative).toBe(12);
    expect(get(enc, 'b').initiative).toBe(7);
    expect(get(enc, 'c').initiative).toBe(20);
  });
});

describe('"acts after" link', () => {
  it('places the follower directly after its anchor when sorting', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [mon('a', 20), mon('b', 15), mon('s', 1, 'Summon'), mon('c', 5)]);
    enc = setActsAfter(enc, 's', 'b');
    expect(get(enc, 's').initiative).toBe(15);
    enc = sortByInitiative(enc);
    expect(enc.combatants.map((c) => c.id)).toEqual(['a', 'b', 's', 'c']);
  });

  it('keeps several followers of one anchor in their order', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [mon('a', 20), mon('s1', 1), mon('s2', 1)]);
    enc = setActsAfter(setActsAfter(enc, 's1', 'a'), 's2', 'a');
    expect(sortByInitiative(enc).combatants.map((c) => c.id)).toEqual(['a', 's1', 's2']);
  });

  it('does not need its own Initiative roll and is skipped by the roller', () => {
    const base = addCombatants(createEncounter('e', 'T', 1), [mon('a', 20), { ...mon('s', 0), initiative: null }]);
    const linked = setActsAfter(base, 's', 'a');
    expect(combatantsMissingInitiative(linked)).toEqual([]);
    const rolled = rollInitiatives({ ...linked, combatants: linked.combatants.map((c) => (c.id === 's' ? { ...c, initiative: 3 } : c)) }, () => 0.5, { reroll: true });
    expect(get(rolled, 's').initiative).toBe(3);
  });

  it('refuses a link to itself or a cycle, and unlinks when the anchor is removed', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [mon('a', 20), mon('b', 10)]);
    expect(setActsAfter(enc, 'a', 'a')).toBe(enc);
    enc = setActsAfter(enc, 'b', 'a');
    expect(setActsAfter(enc, 'a', 'b')).toBe(enc);
    enc = removeCombatant(enc, 'a');
    expect(get(enc, 'b').actsAfterId).toBeUndefined();
  });

  it('is remapped in a copied encounter', () => {
    let enc = addCombatants(createEncounter('e', 'T', 1), [mon('a', 20), mon('s', 1)]);
    enc = setActsAfter(enc, 's', 'a');
    let n = 0;
    const copy = duplicateEncounter(enc, () => `n${++n}`, 1);
    expect(copy.combatants[1].actsAfterId).toBe(copy.combatants[0].id);
  });
});

describe('lair action ticks (O14)', () => {
  it('toggles a tick and clears every tick when a new round begins', () => {
    let enc = running([mon('a', 10), mon('b', 5)]);
    enc = toggleLairUsed(enc, 'a', 1);
    enc = toggleLairUsed(enc, 'a', 0);
    expect(get(enc, 'a').lairUsed).toEqual([0, 1]);
    enc = toggleLairUsed(enc, 'a', 0);
    expect(get(enc, 'a').lairUsed).toEqual([1]);
    enc = nextTurn(enc); // b: same round
    expect(get(enc, 'a').lairUsed).toEqual([1]);
    enc = nextTurn(enc); // new round
    expect(get(enc, 'a').lairUsed).toBeUndefined();
  });
});

describe('saved data (older saves load unchanged)', () => {
  it('loads an encounter saved without any of the new fields', () => {
    let data = createCampaign(emptyDmData(), { id: 'c', name: 'Old', now: 1 });
    const enc = addCombatants(createEncounter('e', 'T', 1), [mon('a', 10)]);
    data = saveEncounter(data, 'c', enc, 2);
    const clean = sanitizeDmData(JSON.parse(JSON.stringify(data)));
    const c = clean.campaigns[0].encounters[0].combatants[0];
    for (const k of ['abilities', 'effects', 'reactionUsed', 'ongoing', 'actsAfterId', 'lairUsed', 'inLair'] as const) expect(c[k]).toBeUndefined();
    expect(clean.campaigns[0].encounters[0].chase).toBeUndefined();
    expect(c).toEqual(enc.combatants[0]);
  });

  it('round-trips the new fields and drops junk', () => {
    let data = createCampaign(emptyDmData(), { id: 'c', name: 'New', now: 1 });
    let enc = addCombatants(createEncounter('e', 'T', 1), [{ ...combatantFromMonsterManual(entry('Aboleth'), 'a'), initiative: 4 }, mon('s', 4)]);
    enc = setActsAfter(addEffect(setOngoing(setReactionUsed(enc, 'a', true), 'a', 'burn'), 'a', 'Mark', 3), 's', 'a');
    enc = toggleLairUsed(setInLair(enc, 'a', true), 'a', 0);
    data = saveEncounter(data, 'c', enc, 2);
    const back = sanitizeDmData(JSON.parse(JSON.stringify(data)));
    expect(back.campaigns[0].encounters[0].combatants).toEqual(enc.combatants);
    const junk = JSON.parse(JSON.stringify(data));
    const jc = junk.campaigns[0].encounters[0].combatants;
    jc[0].abilities = [{ id: 'x', name: 'Bad', kind: 'nope' }, 7, { id: 'u', name: 'Ok', kind: 'uses', max: 500, used: -4 }];
    jc[0].effects = [{ id: 'e', label: '' }, { id: 'f', label: 'Fine', rounds: -2 }];
    jc[1].actsAfterId = 'ghost';
    jc[0].lairUsed = [0, 0, -1, 'a', 3];
    const cleaned = sanitizeDmData(junk).campaigns[0].encounters[0].combatants;
    expect(cleaned[0].abilities).toEqual([{ id: 'u', name: 'Ok', kind: 'uses', max: 99, used: 0 }]);
    expect(cleaned[0].effects).toEqual([{ id: 'f', label: 'Fine' }]);
    expect(cleaned[1].actsAfterId).toBeUndefined();
    expect(cleaned[0].lairUsed).toEqual([0, 3]);
  });

  it('passes the import path too', () => {
    const data = createCampaign(emptyDmData(), { id: 'c', name: 'X', now: 1 });
    expect(parseDmData(JSON.stringify(data)).ok).toBe(true);
  });
});
