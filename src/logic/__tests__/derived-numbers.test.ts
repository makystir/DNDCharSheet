/**
 * FEAT-003 derived numbers: Tough HP (FEAT-10), Alert Initiative (FEAT-01) and
 * Goliath carrying capacity (SPEC-06). PHB 2024 "Tough", "Alert", Goliath
 * "Powerful Build".
 */
import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
import { characterArmorClassBreakdown } from '../armor-class';
import { carryingCapacityBreakdown } from '../encumbrance';
import { characterHitPointMaxBreakdown } from '../hit-points-state';
import { alertInitiativeBonus, initiativeBreakdown } from '../initiative';
import { characterInitiativeModifier } from '../initiative-roll';

function withFeat(c: Character, featId: string): Character {
  const sel = { featId, level: 0 } as FeatSelection;
  return { ...c, advancement: { ...c.advancement, feats: [...(c.advancement?.feats ?? []), sel] } };
}

const FARMER_BASE: Character = {
  ...BLANK_CHARACTER,
  level: 1,
  abilities: { str: 10, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
  classes: [{ id: 'fighter', level: 1 }],
};

describe('Tough (FEAT-10)', () => {
  it('adds 2 x level to the HP maximum with its own breakdown row', () => {
    const plain = characterHitPointMaxBreakdown(FARMER_BASE);
    const tough = characterHitPointMaxBreakdown(withFeat(FARMER_BASE, 'tough'));
    expect(tough.total).toBe(plain.total + 2);
    expect(tough.components.find((c) => c.label.startsWith('Tough'))?.value).toBe(2);
    expect(tough.components.reduce((s, c) => s + c.value, 0)).toBe(tough.total);
  });

  it('scales with character level (level 5 = +10)', () => {
    const l5 = { ...FARMER_BASE, level: 5, classes: [{ id: 'fighter', level: 5 }] } as Character;
    const diff =
      characterHitPointMaxBreakdown(withFeat(l5, 'tough')).total -
      characterHitPointMaxBreakdown(l5).total;
    expect(diff).toBe(10);
  });

  it('uses total level for a multiclass character', () => {
    const mc = {
      ...FARMER_BASE,
      level: 4,
      classes: [
        { id: 'fighter', level: 3 },
        { id: 'wizard', level: 1 },
      ],
    } as Character;
    const bd = characterHitPointMaxBreakdown(withFeat(mc, 'tough'));
    expect(bd.total - characterHitPointMaxBreakdown(mc).total).toBe(8);
    expect(bd.components.reduce((s, c) => s + c.value, 0)).toBe(bd.total);
  });

  it('adds nothing without the feat', () => {
    const bd = characterHitPointMaxBreakdown(FARMER_BASE);
    expect(bd.components.some((c) => c.label.startsWith('Tough'))).toBe(false);
  });
});

describe('Alert (FEAT-01)', () => {
  it('adds the Proficiency Bonus to initiative', () => {
    const c = withFeat(FARMER_BASE, 'alert'); // Dex 14 (+2), level 1 (PB +2)
    expect(alertInitiativeBonus(c)).toBe(2);
    const bd = characterInitiativeModifier(c);
    expect(bd.total).toBe(4);
    expect(bd.components).toContainEqual({ label: 'Alert (Proficiency Bonus)', value: 2 });
  });

  it('tracks the Proficiency Bonus at higher levels (level 5 = +3)', () => {
    const c = withFeat({ ...FARMER_BASE, level: 5 }, 'alert');
    expect(alertInitiativeBonus(c)).toBe(3);
  });

  it('is absent without the feat', () => {
    expect(alertInitiativeBonus(FARMER_BASE)).toBeUndefined();
    expect(characterInitiativeModifier(FARMER_BASE).total).toBe(2);
    expect(initiativeBreakdown(FARMER_BASE.abilities).components).toHaveLength(2);
  });
});

describe('Goliath Powerful Build (SPEC-06)', () => {
  const str = { ...FARMER_BASE.abilities, str: 16 };

  it('counts as Large: Str x 30', () => {
    const goliath = { ...FARMER_BASE, abilities: str, species: { id: 'goliath' } } as Character;
    const bd = carryingCapacityBreakdown(goliath);
    expect(bd.total).toBe(480);
    expect(bd.note).toContain('Powerful Build');
  });

  it('other species stay at Str x 15', () => {
    const human = { ...FARMER_BASE, abilities: str, species: { id: 'human' } } as Character;
    expect(carryingCapacityBreakdown(human).total).toBe(240);
  });
});

/** A character with the named catalog armor/shield worn. */
function wearing(c: Character, armorId?: string, shieldId?: string): Character {
  const inventory = [
    ...(armorId ? [{ id: 'worn-armor', kind: 'armor' as const, catalogId: armorId, quantity: 1 }] : []),
    ...(shieldId ? [{ id: 'worn-shield', kind: 'armor' as const, catalogId: shieldId, quantity: 1 }] : []),
  ];
  return {
    ...c,
    inventory,
    equipped: {
      ...(armorId ? { armorItemId: 'worn-armor' } : {}),
      ...(shieldId ? { shieldItemId: 'worn-shield' } : {}),
    },
  };
}

const FIGHTER: Character = {
  ...FARMER_BASE,
  abilities: { str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 10 },
};

describe('Defense (FIGH-07 AC part)', () => {
  it('Fighter in Chain Mail is AC 16, 17 with Defense', () => {
    const chain = wearing(FIGHTER, 'chain-mail');
    expect(characterArmorClassBreakdown(chain).total).toBe(16);
    const defense = withFeat(chain, 'defense');
    const bd = characterArmorClassBreakdown(defense);
    expect(bd.total).toBe(17);
    expect(bd.components).toContainEqual({ label: 'Defense (Fighting Style)', value: 1 });
    expect(bd.components.reduce((s, c) => s + c.value, 0)).toBe(bd.total);
  });

  it('gives nothing while unarmored and says why', () => {
    const bd = characterArmorClassBreakdown(withFeat(FIGHTER, 'defense'));
    expect(bd.total).toBe(12);
    expect(bd.components).toContainEqual({ label: 'Defense (Fighting Style)', value: 0 });
    expect(bd.note).toContain('only while wearing armor');
  });
});

describe('Armor of Shadows (WARL-10)', () => {
  const warlock: Character = {
    ...FARMER_BASE,
    abilities: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 },
    classes: [{ id: 'warlock', level: 1 }],
    classChoices: { 'warlock.invocations': ['armor-of-shadows'] },
  };

  it('unarmored AC is 13 + Dex', () => {
    const bd = characterArmorClassBreakdown(warlock);
    expect(bd.total).toBe(15);
    expect(bd.components[0]).toEqual({ label: 'Base (Mage Armor, Armor of Shadows)', value: 13 });
    expect(bd.components.reduce((s, c) => s + c.value, 0)).toBe(bd.total);
  });

  it('without the invocation stays 10 + Dex', () => {
    expect(characterArmorClassBreakdown({ ...warlock, classChoices: {} }).total).toBe(12);
  });

  it('ends while armor is worn (Leather 11 + Dex 2)', () => {
    expect(characterArmorClassBreakdown(wearing(warlock, 'leather-armor')).total).toBe(13);
  });
});

describe('Untrained armor and Shield (DRUI-18, MONK-08)', () => {
  const wizard: Character = {
    ...FARMER_BASE,
    classes: [{ id: 'wizard', level: 1 }],
  };

  it('an untrained Shield adds nothing and says why', () => {
    const bd = characterArmorClassBreakdown(wearing(wizard, undefined, 'shield'));
    expect(bd.total).toBe(12);
    expect(bd.components).toContainEqual({ label: 'Shield', value: 0 });
    expect(bd.note).toContain('lack Shield training');
  });

  it('a trained Shield still adds +2', () => {
    const fighter = wearing({ ...FIGHTER, classes: [{ id: 'fighter', level: 1 }] }, undefined, 'shield');
    expect(characterArmorClassBreakdown(fighter).total).toBe(14);
  });

  it('untrained armor keeps its AC (PHB gives Disadvantage and no spellcasting, not 0 AC) with a note', () => {
    const bd = characterArmorClassBreakdown(wearing(wizard, 'chain-mail'));
    expect(bd.total).toBe(16);
    expect(bd.note).toContain('lack heavy armor training');
  });

  it('an untrained Shield does not turn off Monk Unarmored Defense', () => {
    const monk: Character = {
      ...FARMER_BASE,
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 16, cha: 10 },
      classes: [{ id: 'monk', level: 1 }],
    };
    // Monks have no Shield training: 10 + Dex 2 + Wis 3 = 15, Shield adds 0.
    const bd = characterArmorClassBreakdown(wearing(monk, undefined, 'shield'));
    expect(bd.total).toBe(15);
    expect(bd.note).toContain('does not count as wielded');
  });
});