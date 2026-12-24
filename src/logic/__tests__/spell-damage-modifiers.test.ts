import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { damageDiceFor, resolveSpellDamage, rollSpellDamage, singleHitPlan } from '../spell-damage-roll';
import { spellDamageModifiers } from '../spell-damage-modifiers';
import type { SubclassId } from '../../data/classes';
import type { RNG } from '../random';

const max: RNG = () => 0.999;

/** Int 18 (+4), Wis 16 (+3), Cha 18 (+4). */
function make(classes: Character['classes'], extra: Partial<Character> = {}): Character {
  const level = (classes ?? []).reduce((s, c) => s + c.level, 0);
  return {
    ...createCharacter('Tester'),
    level,
    classes,
    abilities: { str: 10, dex: 10, con: 10, int: 18, wis: 16, cha: 18 },
    ...extra,
  } as Character;
}

const warlock = (level: number, invocations: string[], subclassId?: SubclassId) =>
  make([{ id: 'warlock', level, ...(subclassId ? { subclassId } : {}) }], {
    spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast', 'chill-touch'] } } },
    classChoices: { 'warlock.invocations': invocations },
  } as Partial<Character>);

const values = (c: Character, id: string, slot = 0, level = c.level, choice?: Parameters<typeof damageDiceFor>[4]) =>
  damageDiceFor(id, slot, level, c, choice)!.hits.map((h) => h.modifiers.map((m) => m.value));

describe('Eldritch Blast beams by character level (PHB 2024 Eldritch Blast: Cantrip Upgrade)', () => {
  it.each([
    [1, 1],
    [4, 1],
    [5, 2],
    [10, 2],
    [11, 3],
    [16, 3],
    [17, 4],
    [20, 4],
  ])('level %i has %i beam(s), each a separate 1d10 Force roll', (level, beams) => {
    const plan = damageDiceFor('eldritch-blast', 0, level)!;
    expect(plan.projectiles?.count).toBe(beams);
    expect(plan.projectiles?.separateAttackRolls).toBe(true);
    expect(plan.hits).toHaveLength(beams);
    expect(plan.hits.every((h) => h.dice.join() === '1d10' && h.type === 'Force')).toBe(true);
    expect(plan.hits.map((h) => h.label)).toEqual(Array.from({ length: beams }, (_, i) => `Beam ${i + 1}`));
    expect(plan.projectiles?.breakdown.total).toBe(beams);
    expect(plan.projectiles?.breakdown.components.map((c) => c.value).reduce((a, b) => a + b, 0)).toBe(beams);
  });

  it('rolls each beam separately and sums the breakdown to the total', () => {
    const plan = damageDiceFor('eldritch-blast', 0, 11)!;
    const rolled = rollSpellDamage(plan, max);
    expect(rolled.hits).toHaveLength(3);
    expect(rolled.hits.every((h) => h.rolls.length === 1)).toBe(true);
    expect(rolled.total).toBe(30);
    expect(rolled.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(rolled.total);
  });
});

describe('Agonizing Blast (PHB 2024 L6908-6914)', () => {
  it('adds the Charisma modifier to every beam, as its own row', () => {
    const c = warlock(11, ['agonizing-blast#eldritch-blast']);
    const plan = damageDiceFor('eldritch-blast', 0, 11, c)!;
    expect(plan.hits.map((h) => h.modifiers)).toEqual(
      Array.from({ length: 3 }, () => [{ label: 'Cha mod (Agonizing Blast)', value: 4, scope: 'every-roll' }]),
    );
    expect(plan.text).toBe('3 beams: 1d10+4 Force each');
    const rolled = rollSpellDamage(plan, max);
    expect(rolled.total).toBe(3 * 14);
    expect(rolled.breakdown.components.filter((m) => m.label.includes('Agonizing Blast'))).toHaveLength(3);
    expect(rolled.breakdown.components.reduce((s, x) => s + x.value, 0)).toBe(42);
  });

  it('shows the row with 0 when the invocation is not taken, or names another cantrip', () => {
    expect(values(warlock(5, []), 'eldritch-blast', 0, 5)).toEqual([[0], [0]]);
    expect(values(warlock(5, ['agonizing-blast#chill-touch']), 'eldritch-blast', 0, 5)).toEqual([[0], [0]]);
    expect(values(warlock(5, ['agonizing-blast#chill-touch']), 'chill-touch', 0, 5)).toEqual([[4]]);
    expect(values(warlock(5, ['agonizing-blast']), 'eldritch-blast', 0, 5)).toEqual([[0], [0]]);
  });

  it('adds nothing and shows no row without a character, and none for a spell that is not a Warlock cantrip', () => {
    expect(damageDiceFor('eldritch-blast', 0, 5)!.hits.every((h) => h.modifiers.length === 0)).toBe(true);
    expect(spellDamageModifiers(warlock(5, ['agonizing-blast#eldritch-blast']), 'fireball', ['Fire']).map((m) => m.id)).toEqual(['radiant-soul']);
    expect(spellDamageModifiers(make([{ id: 'fighter', level: 5 }]), 'chill-touch', ['Necrotic'])).toEqual([]);
  });
});

describe('Potent Spellcasting (Cleric PHB 2024 L3266, Druid L3726)', () => {
  const cleric = (choice: string, level = 7) =>
    make([{ id: 'cleric', level }], { classChoices: { 'cleric.blessedStrikes': [choice] } } as Partial<Character>);
  const druid = (choice: string, level = 7) =>
    make([{ id: 'druid', level }], { classChoices: { 'druid.elementalFury': [choice] } } as Partial<Character>);

  it('Cleric adds the Wisdom modifier to a Cleric cantrip, 0 when Divine Strike was chosen or below level 7', () => {
    expect(values(cleric('potent-spellcasting'), 'sacred-flame', 0, 7)).toEqual([[3]]);
    expect(values(cleric('divine-strike'), 'sacred-flame', 0, 7)).toEqual([[0]]);
    expect(values(cleric('potent-spellcasting', 6), 'sacred-flame', 0, 6)).toEqual([[0]]);
    const label = damageDiceFor('sacred-flame', 0, 7, cleric('potent-spellcasting'))!.hits[0].modifiers[0].label;
    expect(label).toBe('Wis mod (Cleric Potent Spellcasting)');
  });

  it('Druid adds the Wisdom modifier to a Druid cantrip, 0 when Primal Strike was chosen', () => {
    expect(values(druid('potent-spellcasting'), 'produce-flame', 0, 7)).toEqual([[3]]);
    expect(values(druid('primal-strike'), 'produce-flame', 0, 7)).toEqual([[0]]);
    const label = damageDiceFor('produce-flame', 0, 7, druid('potent-spellcasting'))!.hits[0].modifiers[0].label;
    expect(label).toBe('Wis mod (Druid Potent Spellcasting)');
  });

  it('applies to a cantrip only, not to a leveled spell', () => {
    expect(values(cleric('potent-spellcasting'), 'guiding-bolt', 1, 7)).toEqual([[]]);
  });
});

describe('Empowered Evocation (PHB 2024 L7746)', () => {
  const wizard = (level: number, subclassId?: SubclassId) =>
    make([{ id: 'wizard', level, ...(subclassId ? { subclassId } : {}) }]);

  it('adds the Intelligence modifier to one damage roll of a Wizard Evocation spell', () => {
    expect(values(wizard(10, 'evoker'), 'fireball', 3, 10)).toEqual([[4]]);
    expect(damageDiceFor('fireball', 3, 10, wizard(10, 'evoker'))!.hits[0].modifiers[0].label).toBe(
      'Int mod (Empowered Evocation, one roll)',
    );
  });

  it('shows 0 for another subclass or below level 10, and no row for a spell outside Evocation', () => {
    expect(values(wizard(10, 'abjurer'), 'fireball', 3, 10)).toEqual([[0]]);
    expect(values(wizard(9, 'evoker'), 'fireball', 3, 9)).toEqual([[0]]);
    expect(values(wizard(10, 'evoker'), 'ray-of-sickness', 1, 10)).toEqual([[]]);
  });

  it('goes to one roll only when the spell has several damage rolls (Scorching Ray)', () => {
    expect(values(wizard(10, 'evoker'), 'scorching-ray', 2, 10)).toEqual([[4], [], []]);
  });
});

describe('Elemental Affinity (PHB 2024 L6677-6681)', () => {
  const sorcerer = (level: number, picked: string, subclassId: SubclassId = 'draconic') =>
    make([{ id: 'sorcerer', level, subclassId }], { classChoices: { 'sorcerer.elementalAffinity': [picked] } } as Partial<Character>);

  it('adds the Charisma modifier to one roll of a spell of the chosen type', () => {
    expect(values(sorcerer(6, 'fire'), 'fire-bolt', 0, 6)).toEqual([[4]]);
    expect(damageDiceFor('fire-bolt', 0, 6, sorcerer(6, 'fire'))!.hits[0].modifiers[0].label).toBe(
      'Cha mod (Elemental Affinity: Fire, one roll)',
    );
  });

  it('shows 0 for a spell of another type, another subclass, or below level 6', () => {
    expect(values(sorcerer(6, 'cold'), 'fire-bolt', 0, 6)).toEqual([[0]]);
    expect(values(sorcerer(6, 'fire', 'wildMagic'), 'fire-bolt', 0, 6)).toEqual([[0]]);
    expect(values(sorcerer(5, 'fire'), 'fire-bolt', 0, 5)).toEqual([[0]]);
    expect(values(make([{ id: 'fighter', level: 6 }]), 'fire-bolt', 0, 6)).toEqual([[]]);
  });

  it('shows no row for a type outside Acid, Cold, Fire, Lightning and Poison', () => {
    expect(values(sorcerer(6, 'fire'), 'vampiric-touch', 3, 6)).toEqual([[]]);
  });

  it('goes to one ray of Scorching Ray, and to the first ray rolled alone', () => {
    const plan = damageDiceFor('scorching-ray', 2, 6, sorcerer(6, 'fire'))!;
    expect(plan.hits.map((h) => h.modifiers.map((m) => m.value))).toEqual([[4], [], []]);
    expect(singleHitPlan(plan, 2, false).hits[0].modifiers.map((m) => m.value)).toEqual([4]);
    expect(singleHitPlan(plan, 2, true).hits[0].modifiers).toEqual([]);
    expect(singleHitPlan(plan, 0, false).hits[0].text).toBe('2d6+4 Fire');
  });

  it('follows the type picked for Chromatic Orb', () => {
    const c = sorcerer(6, 'fire');
    expect(values(c, 'chromatic-orb', 1, 6, { type: 'Fire' })).toEqual([[4]]);
    expect(values(c, 'chromatic-orb', 1, 6, { type: 'Cold' })).toEqual([[0]]);
    expect(values(c, 'chromatic-orb', 1, 6, { type: 'Thunder' })).toEqual([[]]);
  });
});

describe('Radiant Soul (PHB 2024 L7258-7260)', () => {
  const celestial = (level: number, subclassId: SubclassId = 'celestial') =>
    make([{ id: 'warlock', level, subclassId }], {
      spellcasting: { byClass: { warlock: { cantrips: ['eldritch-blast'] } } },
    } as Partial<Character>);

  it('adds the Charisma modifier once to a Radiant or Fire spell', () => {
    expect(values(celestial(6), 'sacred-flame', 0, 6)).toEqual([[4]]);
    expect(values(celestial(6), 'fire-bolt', 0, 6)).toEqual([[4]]);
    expect(damageDiceFor('fire-bolt', 0, 6, celestial(6))!.hits[0].modifiers[0].label).toBe(
      'Cha mod (Radiant Soul, once per turn, one target)',
    );
  });

  it('shows 0 for another patron or below level 6, and no row for other damage types', () => {
    expect(values(celestial(6, 'fiend'), 'sacred-flame', 0, 6)).toEqual([[0]]);
    expect(values(celestial(5), 'sacred-flame', 0, 5)).toEqual([[0]]);
    const soul = (id: string, slot: number) =>
      damageDiceFor(id, slot, 6, celestial(6))!.hits[0].modifiers.filter((m) => m.label.includes('Radiant Soul'));
    expect(soul('vampiric-touch', 3)).toEqual([]);
  });

  it('stacks with Elemental Affinity on the same Fire spell as separate rows', () => {
    const both = make(
      [
        { id: 'sorcerer', level: 6, subclassId: 'draconic' },
        { id: 'warlock', level: 6, subclassId: 'celestial' },
      ],
      { classChoices: { 'sorcerer.elementalAffinity': ['fire'] } } as Partial<Character>,
    );
    const rows = damageDiceFor('fire-bolt', 0, 12, both)!.hits[0].modifiers;
    expect(rows.map((r) => r.value)).toEqual([4, 4]);
    const rolled = resolveSpellDamage(damageDiceFor('fire-bolt', 0, 12, both)!, [{ diceTotal: 6 }]);
    expect(rolled.total).toBe(14);
    expect(rolled.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(14);
  });
});
