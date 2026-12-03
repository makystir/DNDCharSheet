import { describe, it, expect } from 'vitest';
import { INVOCATION_CATALOG } from '../../data/invocations';
import { MANEUVER_CATALOG } from '../../data/maneuvers';
import { METAMAGIC_CATALOG } from '../../data/metamagic';
import { SIDEKICK_CLASSES, SIDEKICK_CLASS_IDS } from '../../data/sidekicks';
import {
  INVOCATION_FULL_TEXT,
  MANEUVER_FULL_TEXT,
  METAMAGIC_FULL_TEXT,
  SIDEKICK_FEATURE_FULL_TEXT,
} from '../../data/option-full-text';
import { choiceOptionViews } from '../class-choice-options';
import { resolveSidekickFeatureTooltip } from '../tooltip-content';
import type { Character } from '../../types/character';

/** T1: invocation, maneuver, metamagic and sidekick-feature text is the full book wording, not a paraphrase. */
const effect = (classId: string, featureId: string): string =>
  resolveSidekickFeatureTooltip(classId, featureId)?.sections.find((s) => s.label === 'Effect')?.text ?? '';
const views = (key: Parameters<typeof choiceOptionViews>[1]) =>
  new Map(choiceOptionViews({} as Character, key).map((v) => [v.id, v.summary]));

describe('full class option text (T1)', () => {
  it('has full text for exactly the cataloged invocations, maneuvers and metamagic options', () => {
    expect(Object.keys(INVOCATION_FULL_TEXT).sort()).toEqual(Object.keys(INVOCATION_CATALOG).sort());
    expect(Object.keys(MANEUVER_FULL_TEXT).sort()).toEqual(Object.keys(MANEUVER_CATALOG).sort());
    expect(Object.keys(METAMAGIC_FULL_TEXT).sort()).toEqual(Object.keys(METAMAGIC_CATALOG).sort());
  });

  it('shows each invocation in full in the pick list', () => {
    const v = views('warlock.invocations');
    for (const id of Object.keys(INVOCATION_CATALOG)) expect(v.get(id), id).toBe(INVOCATION_FULL_TEXT[id]);
    expect(v.get('pact-of-the-chain')).toContain('Slaad Tadpole');
    expect(v.get('investment-of-the-chain-master')).toContain('Resistance. When the familiar takes damage');
    expect(v.get('agonizing-blast')).toContain('Repeatable.');
  });

  it('shows each maneuver in full in the pick list', () => {
    const v = views('fighter.maneuvers');
    for (const id of Object.keys(MANEUVER_CATALOG)) expect(v.get(id), id).toBe(MANEUVER_FULL_TEXT[id]);
    expect(v.get('bait-and-switch')).toContain('gains a bonus to AC equal to the number rolled');
    expect(v.get('sweeping-attack')).toContain('The damage is of the same type dealt by the original attack.');
  });

  it('shows each metamagic option in full, after its cost', () => {
    const v = views('sorcerer.metamagic');
    for (const m of Object.values(METAMAGIC_CATALOG)) {
      expect(v.get(m.id), m.id).toBe(`${m.cost} Sorcery Point${m.cost === 1 ? '' : 's'}. ${METAMAGIC_FULL_TEXT[m.id]}`);
    }
    expect(v.get('empowered-spell')).toContain('even if you\'ve already used a different Metamagic option');
    expect(v.get('extended-spell')).toContain('maximum duration of 24 hours');
  });

  it('shows every sidekick feature in full in its tooltip', () => {
    const ids = SIDEKICK_CLASS_IDS.flatMap((c) => SIDEKICK_CLASSES[c].features.map((f) => f.id));
    expect(Object.keys(SIDEKICK_FEATURE_FULL_TEXT).sort()).toEqual([...ids].sort());
    for (const classId of SIDEKICK_CLASS_IDS) {
      for (const f of SIDEKICK_CLASSES[classId].features) {
        expect(effect(classId, f.id), f.id).toBe(SIDEKICK_FEATURE_FULL_TEXT[f.id]);
      }
    }
    expect(effect('spellcaster', 'spellcaster.spellcasting')).toContain('Spellcasting Focus.');
    expect(effect('warrior', 'warrior.extra-attack')).toContain('not both');
  });
});
