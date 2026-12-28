/**
 * Summon spell stat blocks: every number below was read from the printed PHB 2024 page images
 * (pp.279, 322-328), not from the OCR text layer.
 */
import { describe, expect, it } from 'vitest';
import { SPELL_CATALOG } from '../../data/spells';
import { CREATURE_CATALOG } from '../../data/creatures';
import { FIND_STEED_CREATURE_ID, SUMMON_SPELL_BLOCK, SUMMON_SPIRIT_BLOCKS, summonSpiritForSpell } from '../../data/summon-spirits';
import type { SummonSpiritId } from '../../data/summon-spirits';
import { resolveSummonSpirit, summonBaseLevel, summonSpellLevels, summonStatBlockModel } from '../summon-spirits';
import type { Breakdown } from '../breakdown';

const attack: Breakdown = { total: 7, components: [{ label: 'Proficiency Bonus', value: 3 }, { label: 'Wisdom modifier', value: 4 }] };
const dc: Breakdown = { total: 15, components: [{ label: 'Base', value: 8 }, { label: 'Proficiency Bonus', value: 3 }, { label: 'Wisdom modifier', value: 4 }] };

describe('every Summon spell points at its own block', () => {
  const expected: Record<string, SummonSpiritId> = {
    'summon-aberration': 'aberrant-spirit',
    'summon-beast': 'bestial-spirit',
    'summon-celestial': 'celestial-spirit',
    'summon-construct': 'construct-spirit',
    'summon-dragon': 'draconic-spirit',
    'summon-elemental': 'elemental-spirit',
    'summon-fey': 'fey-spirit',
    'summon-fiend': 'fiendish-spirit',
    'summon-undead': 'undead-spirit',
    'giant-insect': 'giant-insect',
  };
  it('maps each spell id to the expected block', () => {
    expect(SUMMON_SPELL_BLOCK).toEqual(expected);
  });
  it('the spell text names the block it uses, and the catalog has no summoning spell without a block', () => {
    const usesBlock = SPELL_CATALOG.filter((s) => /uses the .+ stat block/.test(s.effect) && !/Otherworldly Steed|Riding Horse|Animated Object/.test(s.effect)); // Find Steed, Phantom Steed and Animate Objects use other books' blocks
    for (const s of usesBlock) {
      const block = summonSpiritForSpell(s.id);
      expect(block, `${s.id} has no stat block`).toBeDefined();
      expect(s.effect, s.id).toContain(`uses the ${block!.name} stat block`);
    }
    expect(usesBlock.map((s) => s.id).sort()).toEqual(Object.keys(expected).sort());
  });
  it('no summon spell text still carries a pasted stat block', () => {
    for (const id of Object.keys(expected)) {
      const s = SPELL_CATALOG.find((x) => x.id === id)!;
      expect(s.effect, id).not.toMatch(/MOD SAVE|## /);
    }
  });
  it('Find Steed uses the Otherworldly Steed creature, which exists', () => {
    const steed = SPELL_CATALOG.find((s) => s.id === 'find-steed')!;
    expect(steed.effect).toContain('Otherworldly Steed stat block');
    expect(CREATURE_CATALOG[FIND_STEED_CREATURE_ID]).toBeDefined();
  });
  it("each block's spell level range starts at the spell's own level", () => {
    for (const b of SUMMON_SPIRIT_BLOCKS) {
      const spell = SPELL_CATALOG.find((s) => s.id === b.spellIds[0])!;
      expect(summonBaseLevel(b)).toBe(spell.level);
      expect(summonSpellLevels(b)).toEqual(Array.from({ length: 10 - spell.level }, (_, i) => spell.level + i));
    }
  });
});

interface Row {
  id: SummonSpiritId;
  variant: string;
  low: number;
  lowAc: number;
  lowHp: number;
  high: number;
  highAc: number;
  highHp: number;
  attackName: string;
  flat: number; // printed flat bonus
  dice: string;
}

// AC and HP are the printed formulas worked by hand at the lowest and a higher slot level.
const ROWS: Row[] = [
  { id: 'aberrant-spirit', variant: 'slaad', low: 4, lowAc: 15, lowHp: 40, high: 7, highAc: 18, highHp: 70, attackName: 'Claw (Slaad Only)', flat: 3, dice: '1d10' },
  { id: 'bestial-spirit', variant: 'air', low: 2, lowAc: 13, lowHp: 20, high: 5, highAc: 16, highHp: 35, attackName: 'Rend', flat: 4, dice: '1d8' },
  { id: 'bestial-spirit', variant: 'land', low: 2, lowAc: 13, lowHp: 30, high: 5, highAc: 16, highHp: 45, attackName: 'Rend', flat: 4, dice: '1d8' },
  { id: 'celestial-spirit', variant: 'avenger', low: 5, lowAc: 16, lowHp: 40, high: 9, highAc: 20, highHp: 80, attackName: 'Radiant Bow (Avenger Only)', flat: 2, dice: '2d6' },
  { id: 'celestial-spirit', variant: 'defender', low: 5, lowAc: 18, lowHp: 40, high: 9, highAc: 22, highHp: 80, attackName: 'Radiant Mace (Defender Only)', flat: 3, dice: '1d10' },
  { id: 'construct-spirit', variant: 'stone', low: 4, lowAc: 17, lowHp: 40, high: 8, highAc: 21, highHp: 100, attackName: 'Slam', flat: 4, dice: '1d8' },
  { id: 'draconic-spirit', variant: 'cold', low: 5, lowAc: 19, lowHp: 50, high: 9, highAc: 23, highHp: 90, attackName: 'Rend', flat: 4, dice: '1d6' },
  { id: 'elemental-spirit', variant: 'fire', low: 4, lowAc: 15, lowHp: 50, high: 6, highAc: 17, highHp: 70, attackName: 'Slam', flat: 4, dice: '1d10' },
  { id: 'fey-spirit', variant: 'mirthful', low: 3, lowAc: 15, lowHp: 30, high: 7, highAc: 19, highHp: 70, attackName: 'Fey Blade', flat: 3, dice: '2d6' },
  { id: 'fiendish-spirit', variant: 'demon', low: 6, lowAc: 18, lowHp: 50, high: 9, highAc: 21, highHp: 95, attackName: 'Bite (Demon Only)', flat: 3, dice: '1d12' },
  { id: 'fiendish-spirit', variant: 'devil', low: 6, lowAc: 18, lowHp: 40, high: 9, highAc: 21, highHp: 85, attackName: 'Fiery Strike (Devil Only)', flat: 3, dice: '2d6' },
  { id: 'fiendish-spirit', variant: 'yugoloth', low: 6, lowAc: 18, lowHp: 60, high: 9, highAc: 21, highHp: 105, attackName: 'Claws (Yugoloth Only)', flat: 3, dice: '1d8' },
  { id: 'undead-spirit', variant: 'ghostly', low: 3, lowAc: 14, lowHp: 30, high: 5, highAc: 16, highHp: 50, attackName: 'Deathly Touch (Ghostly Only)', flat: 3, dice: '1d8' },
  { id: 'undead-spirit', variant: 'skeletal', low: 3, lowAc: 14, lowHp: 20, high: 5, highAc: 16, highHp: 40, attackName: 'Grave Bolt (Skeletal Only)', flat: 3, dice: '2d4' },
  // Giant Insect prints "30 + 10 for each spell level" (no "above"), so level 4 is 70 HP.
  { id: 'giant-insect', variant: 'wasp', low: 4, lowAc: 15, lowHp: 70, high: 6, highAc: 17, highHp: 90, attackName: 'Poison Jab', flat: 3, dice: '1d6' },
];

describe.each(ROWS)('$id ($variant) scales with the spell slot level', (row) => {
  const at = (level: number) => resolveSummonSpirit({ blockId: row.id, variantId: row.variant, spellLevel: level, spellAttack: attack, spellSaveDc: dc });
  it('AC and HP follow the printed formulas', () => {
    expect([at(row.low).armorClass.total, at(row.low).hitPoints.total]).toEqual([row.lowAc, row.lowHp]);
    expect([at(row.high).armorClass.total, at(row.high).hitPoints.total]).toEqual([row.highAc, row.highHp]);
  });
  it('the attack adds the spell level to the printed bonus and uses the spell attack modifier', () => {
    const r = at(row.high);
    const a = r.entries.find((e) => e.type === 'attack' && e.label === row.attackName);
    expect(a, row.attackName).toBeDefined();
    if (a?.type !== 'attack') throw new Error('not an attack');
    expect(a.dice).toBe(row.dice);
    expect(a.flatDamage.total).toBe(row.flat + row.high);
    expect(a.toHit?.total).toBe(7);
  });
  it('Multiattack is half the spell level rounded down', () => {
    for (const level of [row.low, row.high]) {
      const m = at(level).entries.find((e) => e.type === 'text' && e.attacks);
      expect(m?.type === 'text' && m.attacks?.total).toBe(Math.floor(level / 2));
    }
  });
  it('every breakdown sums to its total', () => {
    const r = at(row.high);
    const all: Breakdown[] = [r.armorClass, r.hitPoints];
    for (const e of r.entries) {
      if (e.type === 'attack') all.push(e.flatDamage);
      else if (e.attacks) all.push(e.attacks);
    }
    for (const b of all) expect(b.components.reduce((s, c) => s + c.value, 0)).toBe(b.total);
  });
  it('rejects a level below the spell or above 9', () => {
    expect(() => at(row.low - 1)).toThrow(RangeError);
    expect(() => at(10)).toThrow(RangeError);
  });
});

describe('printed ability scores, modifiers and saves', () => {
  const printed: Record<SummonSpiritId, number[]> = {
    'aberrant-spirit': [16, 10, 15, 16, 10, 6],
    'bestial-spirit': [18, 11, 16, 4, 14, 5],
    'celestial-spirit': [16, 14, 16, 10, 14, 16],
    'construct-spirit': [18, 10, 18, 14, 11, 5],
    'draconic-spirit': [19, 14, 17, 10, 14, 14],
    'elemental-spirit': [18, 15, 17, 4, 10, 16],
    'fey-spirit': [13, 16, 14, 14, 11, 16],
    'fiendish-spirit': [13, 16, 15, 10, 10, 16],
    'undead-spirit': [12, 16, 15, 4, 10, 9],
    'giant-insect': [17, 13, 15, 4, 14, 3],
  };
  // The MOD and SAVE columns printed in the book, in STR DEX CON INT WIS CHA order.
  const printedMods: Record<SummonSpiritId, number[]> = {
    'aberrant-spirit': [3, 0, 2, 3, 0, -2],
    'bestial-spirit': [4, 0, 3, -3, 2, -3],
    'celestial-spirit': [3, 2, 3, 0, 2, 3],
    'construct-spirit': [4, 0, 4, 2, 0, -3],
    'draconic-spirit': [4, 2, 3, 0, 2, 2],
    'elemental-spirit': [4, 2, 3, -3, 0, 3],
    'fey-spirit': [1, 3, 2, 2, 0, 3],
    'fiendish-spirit': [1, 3, 2, 0, 0, 3],
    'undead-spirit': [1, 3, 2, -3, 0, -1],
    'giant-insect': [3, 1, 2, -3, 2, -4],
  };
  it.each(SUMMON_SPIRIT_BLOCKS.map((b) => b.id))('%s', (id) => {
    const block = SUMMON_SPIRIT_BLOCKS.find((b) => b.id === id)!;
    const r = resolveSummonSpirit({ blockId: id, variantId: block.variants[0]!.id, spellLevel: summonBaseLevel(block) });
    expect(r.abilities.map((a) => a.score)).toEqual(printed[id]);
    expect(r.abilities.map((a) => a.modifier)).toEqual(printedMods[id]);
    expect(r.abilities.map((a) => a.save)).toEqual(printedMods[id]);
  });
});

describe('variants change what the book says they change', () => {
  const r = (id: SummonSpiritId, variantId: string, spellLevel: number) => resolveSummonSpirit({ blockId: id, variantId, spellLevel });
  it('speeds', () => {
    expect(r('aberrant-spirit', 'beholderkin', 4).speed).toBe('30 ft.; Fly 30 ft. (hover)');
    expect(r('aberrant-spirit', 'slaad', 4).speed).toBe('30 ft.');
    expect(r('bestial-spirit', 'land', 2).speed).toBe('30 ft.; Climb 30 ft.');
    expect(r('bestial-spirit', 'air', 2).speed).toBe('30 ft.; Fly 60 ft.');
    expect(r('bestial-spirit', 'water', 2).speed).toBe('30 ft.; Swim 30 ft.');
    expect(r('celestial-spirit', 'avenger', 5).speed).toBe('30 ft.; Fly 40 ft.');
    expect(r('draconic-spirit', 'fire', 5).speed).toBe('30 ft.; Fly 60 ft.; Swim 30 ft.');
    expect(r('elemental-spirit', 'earth', 4).speed).toBe('40 ft.; Burrow 40 ft.');
    expect(r('elemental-spirit', 'air', 4).speed).toBe('40 ft.; Fly 40 ft. (hover)');
    expect(r('fey-spirit', 'fuming', 3).speed).toBe('30 ft.; Fly 30 ft.');
    expect(r('fiendish-spirit', 'demon', 6).speed).toBe('40 ft.; Climb 40 ft.');
    expect(r('fiendish-spirit', 'devil', 6).speed).toBe('40 ft.; Fly 60 ft.');
    expect(r('undead-spirit', 'ghostly', 3).speed).toBe('30 ft.; Fly 40 ft. (hover)');
    expect(r('giant-insect', 'wasp', 4).speed).toBe('40 ft.; Climb 40 ft.; Fly 40 ft.');
    expect(r('giant-insect', 'spider', 4).speed).toBe('40 ft.; Climb 40 ft.');
  });
  it('resistances and immunities', () => {
    expect(r('elemental-spirit', 'water', 4).resistances).toBe('Acid');
    expect(r('elemental-spirit', 'air', 4).resistances).toBe('Lightning and Thunder');
    expect(r('elemental-spirit', 'earth', 4).resistances).toBe('Piercing and Slashing');
    expect(r('elemental-spirit', 'fire', 4).resistances).toBe('None');
    expect(r('elemental-spirit', 'fire', 4).immunities).toBe('Fire, Poison; Exhaustion, Paralyzed, Petrified, Poisoned');
    expect(r('elemental-spirit', 'water', 4).immunities).toBe('Poison; Exhaustion, Paralyzed, Petrified, Poisoned');
    expect(r('celestial-spirit', 'avenger', 5).resistances).toBe('Radiant');
    expect(r('celestial-spirit', 'avenger', 5).immunities).toBe('Charmed, Frightened');
    expect(r('aberrant-spirit', 'slaad', 4).immunities).toBe('Psychic');
    expect(r('construct-spirit', 'clay', 4).resistances).toBe('Poison');
    expect(r('draconic-spirit', 'cold', 5).resistances).toBe('Acid, Cold, Fire, Lightning, Poison');
    expect(r('fiendish-spirit', 'devil', 6).immunities).toBe('Poison; Poisoned');
  });
  it('traits and actions are limited to the chosen form, and the damage type follows the element', () => {
    const names = (id: SummonSpiritId, v: string, l: number) => r(id, v, l).entries.map((e) => e.label);
    expect(names('aberrant-spirit', 'mind-flayer', 4)).toEqual(['Whispering Aura (Mind Flayer Only)', 'Multiattack', 'Psychic Slam (Mind Flayer Only)']);
    expect(names('construct-spirit', 'clay', 4)).toEqual(['Multiattack', 'Slam', 'Berserk Lashing (Clay Only)']);
    expect(names('fey-spirit', 'tricksy', 3)).toEqual(['Multiattack', 'Fey Blade', 'Fey Step', 'Tricksy']);
    expect(names('giant-insect', 'centipede', 4)).toEqual(['Spider Climb', 'Multiattack', 'Poison Jab', 'Venomous Spew (Centipede Only)']);
    const slam = (v: string) => r('elemental-spirit', v, 4).entries.find((e) => e.type === 'attack');
    expect(slam('air')).toMatchObject({ damageType: 'Lightning' });
    expect(slam('earth')).toMatchObject({ damageType: 'Bludgeoning' });
    expect(slam('fire')).toMatchObject({ damageType: 'Fire' });
    expect(slam('water')).toMatchObject({ damageType: 'Cold' });
  });
  it('the Draconic Breath Weapon uses the chosen damage type and the spell save DC', () => {
    const b = resolveSummonSpirit({ blockId: 'draconic-spirit', variantId: 'lightning', spellLevel: 5, spellSaveDc: dc });
    const breath = b.entries.find((e) => e.label === 'Breath Weapon');
    expect(breath?.type === 'text' && breath.text).toContain('DC 15');
    expect(breath?.type === 'text' && breath.text).toContain('2d6 Lightning damage');
    expect(breath?.type === 'text' && breath.saveDc).toBe(dc);
  });
  it('without a caster the save DC reads as the formula', () => {
    const b = r('construct-spirit', 'stone', 4);
    const lethargy = b.entries.find((e) => e.label.startsWith('Stony Lethargy'));
    expect(lethargy?.type === 'text' && lethargy.text).toContain('DC your spell save DC');
  });
  it('the Fiend Death Throes damage and Celestial Healing Touch add the spell level', () => {
    const d = r('fiendish-spirit', 'demon', 8).entries.find((e) => e.label.startsWith('Death Throes'));
    expect(d?.type === 'text' && d.text).toContain('2d10 + 8 Fire damage');
    const h = r('celestial-spirit', 'avenger', 7).entries.find((e) => e.label.startsWith('Healing Touch'));
    expect(h?.type === 'text' && h.text).toContain('2d8 + 7');
  });
  it('rejects an unknown choice', () => {
    expect(() => r('fey-spirit', 'angry', 3)).toThrow(RangeError);
  });
});

describe('display model for the shared stat block view', () => {
  it('carries a breakdown on AC, HP, every modifier, the attack bonus and the damage bonus', () => {
    const m = summonStatBlockModel(resolveSummonSpirit({ blockId: 'bestial-spirit', variantId: 'land', spellLevel: 4, spellAttack: attack, spellSaveDc: dc }));
    expect(m.subtitle).toBe('Small Beast, Neutral');
    expect(m.ac?.text).toBe('15');
    expect(m.ac?.breakdown?.components).toEqual([
      { label: 'Base', value: 11 },
      { label: "Spell's level", value: 4 },
    ]);
    expect(m.hp?.text).toBe('40');
    expect(m.abilities.every((a) => a.mod.breakdown && a.save.breakdown)).toBe(true);
    const rend = m.actions.find((a) => a.name === 'Rend')!;
    expect(rend.derived.map((d) => d.label)).toEqual(['Attack bonus', 'Damage']);
    expect(rend.derived[0]!.value.text).toBe('+7');
    expect(rend.derived[1]!.prefix).toBe('1d8 + ');
    expect(rend.derived[1]!.value.text).toBe('8');
    expect(rend.description).toContain("Hit: 1d8 + 4 + the spell's level Piercing damage");
    const multi = m.actions.find((a) => a.name === 'Multiattack')!;
    expect(multi.derived[0]!.value.text).toBe('2');
    expect(m.traits.map((t) => t.name)).toEqual(['Pack Tactics (Land and Water Only)']);
    expect(m.lines.map((l) => l.label)).toEqual(['Senses', 'Languages', 'CR']);
  });
  it('shows no attack bonus when the caster is unknown', () => {
    const m = summonStatBlockModel(resolveSummonSpirit({ blockId: 'fey-spirit', variantId: 'fuming', spellLevel: 3 }));
    expect(m.actions.find((a) => a.name === 'Fey Blade')!.derived.map((d) => d.label)).toEqual(['Damage']);
  });
});

describe('Giant Insect against the printed block (PHB 2024 p.279)', () => {
  const gi = (v: string, l: number, withCaster = false) =>
    resolveSummonSpirit({ blockId: 'giant-insect', variantId: v, spellLevel: l, ...(withCaster ? { spellAttack: attack, spellSaveDc: dc } : {}) });
  const labels = (v: string) => gi(v, 4).entries.map((e) => e.label);
  it('offers exactly the three printed forms', () => {
    expect(summonSpiritForSpell('giant-insect')?.variants.map((x) => x.id)).toEqual(['centipede', 'spider', 'wasp']);
  });
  it('AC is 11 + level and HP is 30 + 10 per spell level (70 at slot 4)', () => {
    expect(gi('wasp', 4).armorClass.total).toBe(15);
    expect(gi('wasp', 4).hitPoints.total).toBe(70);
    expect(gi('wasp', 9).hitPoints.total).toBe(120);
  });
  it('only the Wasp flies, Web Bolt is Spider only and Venomous Spew is Centipede only', () => {
    expect(gi('wasp', 4).speed).toBe('40 ft.; Climb 40 ft.; Fly 40 ft.');
    expect(gi('spider', 4).speed).toBe('40 ft.; Climb 40 ft.');
    expect(gi('centipede', 4).speed).toBe('40 ft.; Climb 40 ft.');
    expect(labels('spider')).toEqual(['Spider Climb', 'Multiattack', 'Poison Jab', 'Web Bolt (Spider Only)']);
    expect(labels('wasp')).toEqual(['Spider Climb', 'Multiattack', 'Poison Jab']);
    expect(labels('centipede')).toContain('Venomous Spew (Centipede Only)');
  });
  it('Multiattack is half the spell level rounded down', () => {
    const attacks = (l: number) => gi('wasp', l).entries.find((e) => e.type === 'text' && e.label === 'Multiattack');
    expect([4, 5, 6, 7, 9].map((l) => (attacks(l) as { attacks: Breakdown }).attacks.total)).toEqual([2, 2, 3, 3, 4]);
  });
  it('Poison Jab is 1d6 + 3 + level Piercing plus 1d4 Poison and Web Bolt is 1d10 + 3 + level Bludgeoning', () => {
    const jab = gi('spider', 5).entries.find((e) => e.label === 'Poison Jab');
    expect(jab).toMatchObject({ dice: '1d6', damageType: 'Piercing', extra: '1d4 Poison', reach: 'reach 10 ft.' });
    expect(jab?.type === 'attack' && jab.flatDamage.total).toBe(8);
    const web = gi('spider', 5).entries.find((e) => e.label.startsWith('Web Bolt'));
    expect(web).toMatchObject({ dice: '1d10', damageType: 'Bludgeoning', reach: 'range 60 ft.' });
    expect(web?.type === 'attack' && web.flatDamage.total).toBe(8);
    expect(web?.type === 'attack' && web.rider).toContain("Speed is reduced to 0 until the start of the insect's next turn");
  });
  it('Venomous Spew reads Your spell save DC, 10 feet and Poisoned until the start of the insect\'s next turn', () => {
    const spew = (withCaster: boolean) => gi('centipede', 4, withCaster).entries.find((e) => e.label.startsWith('Venomous Spew'));
    const withDc = spew(true);
    expect(withDc?.type === 'text' && withDc.text).toBe(
      "Constitution Saving Throw: Your spell save DC (15), one creature the insect can see within 10 feet. Failure: The target has the Poisoned condition until the start of the insect's next turn.",
    );
    expect(withDc?.type === 'text' && withDc.section).toBe('bonus-actions');
    expect(withDc?.type === 'text' && withDc.saveDc).toBe(dc);
    const without = spew(false);
    expect(without?.type === 'text' && without.text).toContain('Constitution Saving Throw: Your spell save DC, one creature');
  });
  it('scores, modifiers, saves, senses and languages match the print', () => {
    const b = gi('wasp', 4);
    expect(b.abilities.map((a) => [a.score, a.modifier, a.save])).toEqual([[17, 3, 3], [13, 1, 1], [15, 2, 2], [4, -3, -3], [14, 2, 2], [3, -4, -4]]);
    expect(b.senses).toBe('Darkvision 60 ft., Passive Perception 12');
    expect(b.languages).toBe('Understands the languages you know');
  });
});