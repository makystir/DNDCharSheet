import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import type { ClassId, SubclassId } from '../../data/classes';
import { createCharacter } from '../../storage/character-store';
import { featureActiveOptions, startFeatureEffect } from '../feature-active';
import { characterResources } from '../resources';
import { advanceEffects, sanitizeEffects, trackedEffects } from '../combat-effects';

function make(classId: ClassId, level: number, subclassId?: SubclassId): Character {
  return {
    ...createCharacter('Tester'),
    level,
    classes: [{ id: classId, level, ...(subclassId ? { subclassId } : {}) }],
  };
}

function remaining(c: Character, id: string): number {
  return characterResources(c).find((r) => r.id === id)!.remaining;
}

describe('feature active effects (O04)', () => {
  it('starting Rage spends a use and adds a 100 round effect with the feature id', () => {
    const c = make('barbarian', 3);
    const before = remaining(c, 'barbarian.rage');
    const r = startFeatureEffect(c, 'barbarian/rage', 'e1');
    expect(r.started).toBe(true);
    expect(remaining(r.character, 'barbarian.rage')).toBe(before - 1);
    const [effect] = trackedEffects(r.character);
    expect(effect).toMatchObject({ id: 'e1', name: 'Rage', rounds: 100, featureId: 'barbarian/rage' });
    expect(r.character.eventLog?.some((e) => e.type === 'feature-started')).toBe(true);
  });

  it('the effect ticks down with the other effects', () => {
    const r = startFeatureEffect(make('barbarian', 3), 'barbarian/rage', 'e1');
    const next = advanceEffects(r.character, 1).character;
    expect(trackedEffects(next)[0].rounds).toBe(99);
  });

  it('is disabled with a reason when no uses are left or it is already active', () => {
    let c = make('barbarian', 1); // 2 Rages at level 1
    c = startFeatureEffect(c, 'barbarian/rage', 'e1').character;
    const active = featureActiveOptions(c).find((o) => o.entry.featureId === 'barbarian/rage')!;
    expect(active.active).toBe(true);
    expect(active.disabledReason).toMatch(/Already active/);
    expect(startFeatureEffect(c, 'barbarian/rage', 'e2').started).toBe(false);
    // End the effect, spend the last use, then it is out of uses.
    c = { ...c, effects: undefined };
    c = startFeatureEffect(c, 'barbarian/rage', 'e3').character;
    c = { ...c, effects: undefined };
    const spent = featureActiveOptions(c).find((o) => o.entry.featureId === 'barbarian/rage')!;
    expect(spent.remaining).toBe(0);
    expect(spent.disabledReason).toBe('No uses left.');
    const result = startFeatureEffect(c, 'barbarian/rage', 'e4');
    expect(result.started).toBe(false);
    expect(result.character).toBe(c);
  });

  it('Wild Shape lasts half the Druid level in hours (rounded down), 600 rounds per hour', () => {
    const o5 = featureActiveOptions(make('druid', 5)).find((o) => o.entry.featureId === 'druid/wild-shape')!;
    expect(o5.rounds).toBe(2 * 600);
    expect(o5.breakdown.total).toBe(o5.rounds);
    const o3 = featureActiveOptions(make('druid', 3)).find((o) => o.entry.featureId === 'druid/wild-shape')!;
    expect(o3.rounds).toBe(600);
  });

  it('a Channel Divinity subclass feature spends the class pool; only reached subclass features are offered', () => {
    const devotion = make('paladin', 3, 'devotion');
    const before = remaining(devotion, 'paladin.channel-divinity');
    const r = startFeatureEffect(devotion, 'paladin/sacred-weapon', 'e1');
    expect(r.started).toBe(true);
    expect(remaining(r.character, 'paladin.channel-divinity')).toBe(before - 1);
    expect(featureActiveOptions(devotion).map((o) => o.entry.featureId)).toEqual(['paladin/sacred-weapon']);
    expect(featureActiveOptions(make('paladin', 3)).length).toBe(0);
    expect(featureActiveOptions(make('fighter', 3)).length).toBe(0);
  });

  it('an unknown feature id changes nothing', () => {
    const c = make('barbarian', 3);
    const r = startFeatureEffect(c, 'barbarian/nope', 'e1');
    expect(r.started).toBe(false);
    expect(r.character).toBe(c);
  });

  it('old saves: effects without featureId load unchanged, featureId is kept and bounded', () => {
    expect(sanitizeEffects([{ id: 'a', name: 'Bless', rounds: 10 }])).toEqual([{ id: 'a', name: 'Bless', rounds: 10 }]);
    expect(sanitizeEffects([{ id: 'a', name: 'Rage', featureId: 'barbarian/rage' }])).toEqual([
      { id: 'a', name: 'Rage', featureId: 'barbarian/rage' },
    ]);
    expect(sanitizeEffects([{ id: 'a', name: 'Rage', featureId: 5 }])).toEqual([{ id: 'a', name: 'Rage' }]);
  });
});
