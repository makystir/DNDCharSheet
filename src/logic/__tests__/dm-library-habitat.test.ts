import { describe, it, expect } from 'vitest';
import { builtInMonsters, filterMonsters, habitatGroup, habitatOptions } from '../dm-library';
import { MONSTER_MANUAL_2024_LIST } from '../../data/monster-manual-2024';

describe('Library habitat filter (Monster Manual 2024 stat block "Habitat")', () => {
  const all = builtInMonsters();

  it('has no habitat typos in the data', () => {
    const habitats = new Set(MONSTER_MANUAL_2024_LIST.flatMap((e) => e.habitat));
    for (const h of habitats) {
      expect(h, h).not.toMatch(/\s{2}|\( | \)|Plannar|FIre/);
    }
    expect(habitats.has('Planar (Feywild)')).toBe(true);
    expect(habitats.has('Planar (Upper Planes)')).toBe(true);
    expect(habitats.has('Planar (Elemental Plane of Fire)')).toBe(true);
  });

  it('groups every planar place under one Planar choice and leaves Any out of the choices', () => {
    expect(habitatGroup('Planar (Abyss)')).toBe('Planar');
    expect(habitatGroup('Forest')).toBe('Forest');
    const options = habitatOptions(all);
    expect(options).toContain('Planar');
    expect(options).toContain('Forest');
    expect(options).not.toContain('Any');
    expect(options.filter((o) => o.startsWith('Planar'))).toEqual(['Planar']);
  });

  it('keeps creatures that have a chosen habitat, and those printed as Any', () => {
    const forest = filterMonsters(all, { habitats: ['Forest'] });
    expect(forest.length).toBeGreaterThan(0);
    for (const m of forest) expect(m.habitat?.includes('Forest') || m.habitat?.includes('Any')).toBe(true);
    const onlyAny = forest.filter((m) => m.habitat?.includes('Any') && !m.habitat.includes('Forest'));
    expect(onlyAny.length).toBeGreaterThan(0);
  });

  it('combines habitats (either one) and leaves creatures with no printed habitat out', () => {
    const a = filterMonsters(all, { habitats: ['Arctic'] });
    const b = filterMonsters(all, { habitats: ['Desert'] });
    const both = filterMonsters(all, { habitats: ['Arctic', 'Desert'] });
    expect(both.length).toBeGreaterThanOrEqual(Math.max(a.length, b.length));
    expect(both.length).toBeLessThanOrEqual(a.length + b.length);
    expect(both.every((m) => m.origin === 'monster-manual')).toBe(true);
    expect(filterMonsters(all, { habitats: [] })).toHaveLength(all.length);
  });

  it('matches a planar place through the Planar choice', () => {
    const planar = filterMonsters(all, { habitats: ['Planar'] });
    expect(planar.some((m) => m.habitat?.some((h) => h.startsWith('Planar')))).toBe(true);
  });
});

describe('Library "fits remaining budget" filter', () => {
  const all = builtInMonsters();

  it('keeps creatures whose XP is at most the limit and drops those without XP', () => {
    const fit = filterMonsters(all, { maxXp: 100 });
    expect(fit.length).toBeGreaterThan(0);
    for (const m of fit) {
      expect(m.xp).not.toBeNull();
      expect(m.xp as number).toBeLessThanOrEqual(100);
    }
    expect(filterMonsters(all, { maxXp: -1 })).toHaveLength(0);
    expect(filterMonsters(all, { maxXp: null })).toHaveLength(all.length);
  });
});