import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { SubclassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON, exportToJSON } from '../../storage/export-import';
import { startFeatureEffect } from '../feature-active';
import { riderOptions } from '../damage-riders';
import { beastAttackProfiles, setWildShapeForm, wildShapeAc, wildShapeState, wildShapeTempHp } from '../wild-shape';
import { getBeast } from '../../data/beasts';

function druid(level: number, subclassId?: SubclassId, over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: 'druid', level, ...(subclassId ? { subclassId } : {}) }],
    abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 },
    ...over,
  } as Character;
}

const ids = (c: Character) => wildShapeState(c)!.eligible.map((b) => b.id);

describe('wildShapeState (PHB 2024 Beast Shapes table)', () => {
  it('is absent for a non-Druid and for Druid level 1', () => {
    expect(wildShapeState({ ...createCharacter('F'), classes: [{ id: 'fighter', level: 5 }], level: 5 } as Character)).toBeUndefined();
    expect(wildShapeState(druid(1))).toBeUndefined();
  });

  it('level 2 allows Challenge Rating 1/4 and no Fly Speed', () => {
    const state = wildShapeState(druid(2))!;
    expect(state.maxCr.total).toBe(0.25);
    expect(ids(druid(2))).toContain('wolf');
    expect(ids(druid(2))).toContain('riding-horse');
    expect(ids(druid(2))).toContain('rat');
    expect(ids(druid(2))).not.toContain('black-bear'); // CR 1/2
    expect(ids(druid(2))).not.toContain('eagle'); // Fly Speed
  });

  it('level 4 allows 1/2, level 8 allows 1 and Fly Speeds', () => {
    expect(ids(druid(4))).toContain('black-bear');
    expect(ids(druid(4))).not.toContain('brown-bear');
    expect(ids(druid(7))).not.toContain('brown-bear');
    expect(ids(druid(8))).toContain('brown-bear');
    expect(ids(druid(8))).toContain('eagle');
    expect(ids(druid(8))).not.toContain('polar-bear'); // CR 2
  });

  it('Circle of the Moon uses Druid level / 3 rounded down, but flying still needs level 8', () => {
    const l3 = wildShapeState(druid(3, 'moon'))!;
    expect(l3.maxCr.total).toBe(1);
    expect(l3.maxCr.components[0].value).toBe(1);
    expect(ids(druid(3, 'moon'))).toContain('brown-bear');
    expect(ids(druid(3, 'moon'))).not.toContain('eagle');
    expect(ids(druid(6, 'moon'))).toContain('polar-bear');
    expect(ids(druid(12, 'moon'))).toContain('elephant');
    expect(ids(druid(11, 'moon'))).not.toContain('elephant');
  });

  it('carries Lion and Tiger at level 8 and the Challenge Rating 5 and 6 forms for a Moon Druid at 15 and 18', () => {
    expect(ids(druid(8))).toEqual(expect.arrayContaining(['lion', 'tiger', 'giant-octopus', 'hawk']));
    expect(ids(druid(8))).not.toContain('giant-boar'); // CR 2
    expect(ids(druid(15, 'moon'))).toContain('triceratops');
    expect(ids(druid(15, 'moon'))).not.toContain('giant-squid'); // CR 6
    expect(ids(druid(18, 'moon'))).toEqual(expect.arrayContaining(['giant-squid', 'mammoth']));
  });
  it('is active only while the Wild Shape timer runs, and the chosen form must be eligible', () => {
    let c = druid(4, undefined, { wildShapeForm: 'wolf' });
    expect(wildShapeState(c)!.active).toBe(false);
    c = startFeatureEffect(c, 'druid/wild-shape', 'e1').character;
    expect(wildShapeState(c)!.active).toBe(true);
    expect(wildShapeState(c)!.form?.id).toBe('wolf');
    expect(wildShapeState({ ...c, wildShapeForm: 'brown-bear' })!.form).toBeUndefined();
  });
});

describe('Wild Shape numbers', () => {
  it('Temporary Hit Points are the Druid level, three times it for the Moon', () => {
    expect(wildShapeTempHp(wildShapeState(druid(5))!).total).toBe(5);
    const moon = wildShapeTempHp(wildShapeState(druid(5, 'moon'))!);
    expect(moon.total).toBe(15);
    expect(moon.components.reduce((s, x) => s + x.value, 0)).toBe(15);
  });

  it('Moon AC is 13 + Wisdom modifier when higher than the Beast AC, else the Beast AC', () => {
    const c = druid(6, 'moon'); // Wis 16 = +3 -> 16
    const state = wildShapeState(c)!;
    const wolf = getBeast('wolf')!; // AC 12
    const ac = wildShapeAc(c, state, wolf);
    expect(ac.total).toBe(16);
    expect(ac.components).toEqual([
      { label: 'Circle of the Moon base', value: 13 },
      { label: 'Wisdom modifier', value: 3 },
    ]);
    expect(wildShapeAc(c, state, getBeast('archelon')!).total).toBe(17);
    expect(wildShapeAc(druid(6), wildShapeState(druid(6))!, wolf).total).toBe(12);
  });

  it('attack rows use the stat block numbers as printed, not the Druid proficiency or Wisdom', () => {
    const [bite] = beastAttackProfiles(getBeast('wolf')!);
    expect(bite.attack.total).toBe(4);
    expect(bite.attack.components.reduce((s, x) => s + x.value, 0)).toBe(4);
    expect(bite.damage).toMatchObject({ dice: '1d6', flat: 2, damageType: 'piercing' });
    expect(bite.damage.breakdown.total).toBe(2);
    const bear = beastAttackProfiles(getBeast('brown-bear')!);
    expect(bear.map((p) => p.name)).toEqual(['Brown Bear: Bite', 'Brown Bear: Claw']);
    expect(bear[0].multiattack).toMatch(/Bite attack and one Claw/);
    expect(beastAttackProfiles(getBeast('rat')!)[0].damage).toMatchObject({ dice: '1', flat: 0 });
  });

  it('setWildShapeForm stores a known Beast and clears on undefined or unknown ids', () => {
    const c = setWildShapeForm(druid(4), 'wolf');
    expect(c.wildShapeForm).toBe('wolf');
    expect(setWildShapeForm(c, undefined).wildShapeForm).toBeUndefined();
    expect('wildShapeForm' in setWildShapeForm(c, 'dragon')).toBe(false);
  });
});

describe('riders on a Beast form attack', () => {
  it('offers Primal Strike (Druid 7) but not weapon-only riders', () => {
    const names = riderOptions(druid(7), { attack: 'beast' }).map((o) => o.rider.id);
    expect(names).toEqual(['druid/primal-strike']);
    expect(riderOptions(druid(6), { attack: 'beast' })).toEqual([]);
  });

  it('adds Improved Lunar Radiance 2d10 Radiant for a Moon Druid of level 14 on Beast attacks only', () => {
    const c = druid(14, 'moon');
    const beast = riderOptions(c, { attack: 'beast' }).map((o) => [o.rider.id, o.dice]);
    expect(beast).toEqual([['druid/primal-strike', '1d8'], ['druid/improved-lunar-radiance', '2d10']]);
    expect(riderOptions(c, { attack: 'weapon' }).map((o) => o.rider.id)).not.toContain('druid/improved-lunar-radiance');
    expect(riderOptions(c).map((o) => o.rider.id)).not.toContain('druid/improved-lunar-radiance');
    expect(riderOptions(druid(13, 'moon'), { attack: 'beast' }).map((o) => o.rider.id)).not.toContain('druid/improved-lunar-radiance');
  });

  it('keeps Primal Strike on weapon attacks as before', () => {
    expect(riderOptions(druid(7), { attack: 'weapon' }).map((o) => o.rider.id)).toContain('druid/primal-strike');
  });
});

describe('stored form on import', () => {
  it('keeps a known form and drops an unknown one', () => {
    const good = druid(4, undefined, { wildShapeForm: 'wolf' });
    const back = importFromJSON(exportToJSON(good));
    expect(back.character?.wildShapeForm).toBe('wolf');
    const bad = JSON.parse(exportToJSON(good));
    bad.wildShapeForm = 'not-a-beast';
    const back2 = importFromJSON(JSON.stringify(bad));
    expect(back2.character?.wildShapeForm).toBeUndefined();
  });
});
