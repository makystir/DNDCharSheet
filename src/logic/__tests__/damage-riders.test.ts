import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { ClassId, SubclassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { addEffect } from '../combat-effects';
import { characterResources, spendResource } from '../resources';
import { startFeatureEffect } from '../feature-active';
import { riderOptions, riderRollText, rollWeaponDamageWithRiders } from '../damage-riders';
import type { WeaponDamage } from '../attacks';

function make(classId: ClassId, level: number, subclassId?: SubclassId): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: classId, level, ...(subclassId ? { subclassId } : {}) }],
  };
}

const dagger: WeaponDamage = {
  dice: '1d4',
  flat: 3,
  breakdown: { total: 3, components: [{ label: 'Dex mod', value: 3 }] },
  damageType: 'piercing',
};

/** A "random" source that always returns the same fraction, so every die lands on one face. */
const maxRng = () => 0.999;

describe('damage riders (O34)', () => {
  it('a level 5 Rogue gets 3d6 Sneak Attack, once per turn', () => {
    const [sneak] = riderOptions(make('rogue', 5));
    expect(sneak).toMatchObject({ dice: '3d6', flat: 0, text: '+3d6 Sneak Attack' });
    expect(sneak!.rider.oncePerTurn).toBe(true);
    expect(sneak!.disabledReason).toBeUndefined();
  });

  it('a level 2 Fighter has no riders', () => {
    expect(riderOptions(make('fighter', 2))).toEqual([]);
  });

  it('Surprising Strikes adds the Rogue level for an Assassin', () => {
    const options = riderOptions(make('rogue', 5, 'assassin'));
    const surprising = options.find((o) => o.rider.id === 'rogue/surprising-strikes');
    expect(surprising).toMatchObject({ dice: '', flat: 5, text: '+5 Surprising Strikes' });
  });

  it('Hex and Hunter\'s Mark appear only while a tracked effect has their spell id', () => {
    const c = make('warlock', 3);
    expect(riderOptions(c).some((o) => o.rider.id === 'spell/hex')).toBe(false);
    const tracked = addEffect(c, { name: 'Hex', spellId: 'hex', concentration: true }, 'x1');
    expect(riderOptions(tracked).find((o) => o.rider.id === 'spell/hex')).toMatchObject({ dice: '1d6', text: '+1d6 Hex' });
  });

  it('rolls the weapon and the ticked riders as one total with a labelled breakdown', () => {
    const [sneak] = riderOptions(make('rogue', 5));
    const r = rollWeaponDamageWithRiders('Dagger', dagger, false, [sneak!], maxRng);
    // 1d4 max 4 + 3 + 3d6 max 18
    expect(r.total).toBe(25);
    expect(r.breakdown.total).toBe(25);
    expect(r.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(25);
    expect(r.breakdown.components.map((c) => c.label).join('|')).toContain('Sneak Attack 3d6');
    expect(r.breakdown.components.map((c) => c.label).join('|')).toContain('Dagger 1d4');
    expect(r.detail).toContain('(Sneak Attack)');
  });

  it('a Critical Hit doubles rider dice but not a flat rider', () => {
    const [sneak, surprising] = riderOptions(make('rogue', 5, 'assassin'));
    const crit = rollWeaponDamageWithRiders('Dagger', dagger, true, [sneak!, surprising!], maxRng);
    // 2d4 max 8 + 3 + 6d6 max 36 + 5 flat (Surprising Strikes)
    expect(crit.total).toBe(8 + 3 + 36 + 5);
    expect(crit.breakdown.components.reduce((s, c) => s + c.value, 0)).toBe(crit.total);
  });

  it('with no riders the result equals the plain weapon roll', () => {
    const r = rollWeaponDamageWithRiders('Dagger', dagger, false, [], maxRng);
    expect(r.total).toBe(4 + 3);
  });

  it('physical-dice text lists the weapon and each rider (doubled dice on a Critical Hit)', () => {
    const sneak = riderOptions(make('rogue', 5))[0]!;
    expect(riderRollText('1d4+3 Piercing', [sneak], false)).toBe('1d4+3 Piercing + 3d6 Sneak Attack');
    expect(riderRollText('2d4+3 Piercing', [sneak], true)).toBe('2d4+3 Piercing + 6d6 Sneak Attack');
  });
});

function species(id: 'goliath' | 'aasimar', level: number, extra: Record<string, string> = {}): Character {
  return { ...createCharacter('Tester'), level, classes: [{ id: 'fighter', level }], species: { id, ...extra } as Character['species'] };
}
const giantUses = (c: Character) => characterResources(c).find((r) => r.id === 'species-trait.giant-ancestry')!;

describe('species riders (G3)', () => {
  it('Fire\'s Burn: +1d10 Fire for a Goliath with Fire ancestry, spending the shared Giant Ancestry pool', () => {
    const c = species('goliath', 5, { giantAncestry: 'fire' });
    const fire = riderOptions(c).find((o) => o.rider.id === 'species/goliath/fire-s-burn')!;
    expect(fire).toMatchObject({ dice: '1d10', text: "+1d10 Fire's Burn", noteOnly: false });
    // Level 5: Proficiency Bonus 3 uses.
    expect(fire.spend).toMatchObject({ resourceId: 'species-trait.giant-ancestry', amount: 1, remaining: 3, max: 3 });
    expect(fire.spend!.text).toBe('Spends 1 use of Giant Ancestry (3 of 3 left)');
    expect(fire.spend!.emptyReason).toBeUndefined();
  });
  it("Frost's Chill: +1d6 Cold with the Speed reduction as a note", () => {
    const frost = riderOptions(species('goliath', 1, { giantAncestry: 'frost' }))[0]!;
    expect(frost).toMatchObject({ dice: '1d6', text: "+1d6 Frost's Chill" });
    expect(frost.effectNote).toContain('Speed is reduced by 10 feet until the start of your next turn');
  });
  it("Hill's Tumble is a note only and adds no dice", () => {
    const hill = riderOptions(species('goliath', 1, { giantAncestry: 'hill' }))[0]!;
    expect(hill).toMatchObject({ noteOnly: true, dice: '', flat: 0 });
    const rolled = rollWeaponDamageWithRiders('Dagger', dagger, false, [hill], maxRng);
    expect(rolled.parts).toHaveLength(1);
    expect(riderRollText('1d4+3 piercing', [hill], false)).toBe('1d4+3 piercing');
  });
  it('only the chosen ancestry appears; other species and no choice get nothing', () => {
    expect(riderOptions(species('goliath', 5, { giantAncestry: 'stone' }))).toEqual([]);
    expect(riderOptions(species('goliath', 5))).toEqual([]);
    expect(riderOptions(species('aasimar', 5))).toEqual([]);
  });
  it('an empty pool explains why in plain words', () => {
    let c = species('goliath', 1, { giantAncestry: 'fire' });
    c = spendResource(spendResource(c, 'species-trait.giant-ancestry'), 'species-trait.giant-ancestry');
    expect(giantUses(c).remaining).toBe(0);
    const fire = riderOptions(c)[0]!;
    expect(fire.spend!.emptyReason).toBe('No Giant Ancestry uses left. They come back after a Long Rest.');
  });
  it('riders without a cost spend nothing', () => {
    expect(riderOptions(make('rogue', 5))[0]!.spend).toBeUndefined();
  });
  it('Celestial Revelation shows only the active form, adds the Proficiency Bonus, and is free', () => {
    const c = species('aasimar', 5);
    expect(riderOptions(c)).toEqual([]);
    const started = startFeatureEffect(c, 'aasimar/necrotic-shroud', 'e1');
    expect(started.started).toBe(true);
    const [shroud, ...rest] = riderOptions(started.character);
    expect(rest).toEqual([]);
    expect(shroud).toMatchObject({ flat: 3, dice: '', flatLabel: 'Proficiency Bonus (level 5)' });
    expect(shroud!.spend).toBeUndefined();
    expect(shroud!.rider.damageType).toBe('Necrotic');
    // Save DC 8 + Cha mod + PB, with every component listed.
    expect(shroud!.extra!.breakdown.components.map((x) => x.label)).toEqual(['Base', 'Charisma modifier', 'Proficiency Bonus']);
    expect(shroud!.extra!.value).toBe(8 + shroud!.extra!.breakdown.components[1]!.value + 3);
    // A critical hit doubles dice, never the Proficiency Bonus.
    const rolled = rollWeaponDamageWithRiders('Dagger', dagger, true, [shroud!], maxRng);
    expect(rolled.parts[1]!.total).toBe(3);
    expect(rolled.breakdown.components.map((x) => x.label)).toContain('Celestial Revelation (Necrotic Shroud) Proficiency Bonus (level 5)');
  });
  it('Inner Radiance shows the end-of-turn Radiant damage and Heavenly Wings is Radiant', () => {
    const c = species('aasimar', 9);
    const inner = riderOptions(startFeatureEffect(c, 'aasimar/inner-radiance', 'e1').character)[0]!;
    expect(inner.rider.damageType).toBe('Radiant');
    expect(inner.extra).toMatchObject({ value: 4, breakdown: { total: 4, components: [{ label: 'Proficiency Bonus', value: 4 }] } });
    const wings = riderOptions(startFeatureEffect(c, 'aasimar/heavenly-wings', 'e2').character)[0]!;
    expect(wings.rider.damageType).toBe('Radiant');
    expect(wings.extra).toBeUndefined();
  });
  it('Celestial Revelation is not available before level 3, and one transformation uses the only use', () => {
    expect(startFeatureEffect(species('aasimar', 2), 'aasimar/heavenly-wings', 'e1').started).toBe(false);
    const c = startFeatureEffect(species('aasimar', 3), 'aasimar/heavenly-wings', 'e1').character;
    expect(startFeatureEffect(c, 'aasimar/necrotic-shroud', 'e2').started).toBe(false);
  });
});