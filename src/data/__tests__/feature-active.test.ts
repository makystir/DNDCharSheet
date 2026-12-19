import { describe, expect, it } from 'vitest';
import { FEATURE_ACTIVE } from '../feature-active';
import { getClass } from '../classes';
import type { ClassFeature, OwnUses } from '../classes';
import { MAX_EFFECT_NOTE, MAX_EFFECT_ROUNDS } from '../../logic/combat-effects';

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

describe('FEATURE_ACTIVE golden (O04)', () => {
  it('has unique ids', () => {
    expect(new Set(FEATURE_ACTIVE.map((e) => e.featureId)).size).toBe(FEATURE_ACTIVE.length);
  });

  it.each(FEATURE_ACTIVE.map((e) => [e.featureId, e] as const))('%s resolves to a real feature, pool and cite', (_id, entry) => {
    const data = getClass(entry.classId);
    expect(data).toBeDefined();
    const all: ClassFeature[] = [...data!.features, ...data!.subclasses.flatMap((s) => s.features)];
    const feature = all.find((f) => f.name === entry.featureName);
    expect(feature).toBeDefined();
    expect(entry.featureId).toBe(`${entry.classId}/${slug(entry.featureName)}`);
    const uses = feature!.uses;
    expect(uses).toBeDefined();
    if (uses && 'spends' in uses) {
      expect(uses.spends).toBe(entry.pool);
      const ownPools = all.flatMap((f) => (f.uses && !('spends' in f.uses) ? [(f.uses as OwnUses).pool ?? slug(f.name)] : []));
      expect(ownPools).toContain(entry.pool);
    } else {
      expect((uses as OwnUses).pool ?? slug(feature!.name)).toBe(entry.pool);
    }
    expect(entry.cite).toMatch(/^PHB pp?\. \d+/);
    expect(entry.note.length).toBeGreaterThan(0);
    expect(entry.note.length).toBeLessThanOrEqual(MAX_EFFECT_NOTE);
    if ('rounds' in entry.duration) {
      expect(Number.isInteger(entry.duration.rounds)).toBe(true);
      expect(entry.duration.rounds).toBeGreaterThanOrEqual(1);
      expect(entry.duration.rounds).toBeLessThanOrEqual(MAX_EFFECT_ROUNDS);
    }
  });
});
