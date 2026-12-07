/**
 * FEAT-003 derived numbers: Tough HP (FEAT-10), Alert Initiative (FEAT-01) and
 * Goliath carrying capacity (SPEC-06). PHB 2024 "Tough", "Alert", Goliath
 * "Powerful Build".
 */
import { describe, it, expect } from 'vitest';
import type { Character, FeatSelection } from '../../types/character';
import { BLANK_CHARACTER } from '../../types/character';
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
