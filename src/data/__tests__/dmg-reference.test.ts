import { describe, it, expect } from 'vitest';
import { DMG_CONTAGIONS, DMG_ENVIRONMENTAL_EFFECTS, DMG_POISONS, SAMPLE_FEAR_DCS, SAMPLE_MENTAL_STRESS } from '../dmg-reference';
import { contagionText, environmentText, filterContagions, filterEnvironment, filterPoisons, poisonText, priceLabel } from '../../logic/dm-reference';

describe('DMG reference data', () => {
  it('has the 14 printed poisons with unique ids, prices and a type', () => {
    expect(DMG_POISONS).toHaveLength(14);
    expect(new Set(DMG_POISONS.map((p) => p.id)).size).toBe(14);
    expect(DMG_POISONS.find((p) => p.name === 'Purple Worm Poison')?.priceGp).toBe(2000);
    expect(DMG_POISONS.find((p) => p.name === 'Truth Serum')?.priceGp).toBe(150);
  });
  it('printed damage averages match their dice', () => {
    for (const p of DMG_POISONS) {
      for (const m of p.text.matchAll(/(\d+) \((\d+)d(\d+)\)/g)) {
        const avg = Math.floor((Number(m[2]) * (Number(m[3]) + 1)) / 2);
        expect(Number(m[1]), `${p.name} ${m[0]}`).toBe(avg);
      }
    }
  });
  it('has 3 contagions, 16 environmental effects (5 planar) and the fear and stress tables', () => {
    expect(DMG_CONTAGIONS.map((c) => c.name)).toEqual(['Cackle Fever', 'Sewer Plague', 'Sight Rot']);
    expect(DMG_ENVIRONMENTAL_EFFECTS).toHaveLength(16);
    expect(DMG_ENVIRONMENTAL_EFFECTS.filter((e) => e.group === 'planar')).toHaveLength(5);
    expect(SAMPLE_FEAR_DCS.rows.map((r) => r[1])).toEqual(['10', '15', '20']);
    expect(SAMPLE_MENTAL_STRESS.rows.map((r) => r[2])).toEqual(['1d6', '3d6', '9d6']);
  });
});

describe('DMG reference helpers', () => {
  it('filters poisons by type and text', () => {
    expect(filterPoisons(DMG_POISONS, '', 'Contact')).toHaveLength(2);
    expect(filterPoisons(DMG_POISONS, 'paralyzed', '').map((p) => p.name)).toEqual(['Carrion Crawler Mucus']);
  });
  it('formats prices and copy text', () => {
    expect(priceLabel(1500)).toBe('1,500 GP');
    expect(poisonText(DMG_POISONS[0])).toContain("Assassin's Blood (150 GP)\nIngested Poison");
    expect(contagionText(DMG_CONTAGIONS[2])).toContain('Sight Rot');
    expect(environmentText(DMG_ENVIRONMENTAL_EFFECTS[0])).toContain('300 feet');
  });
  it('searches contagions and environmental effects', () => {
    expect(filterContagions(DMG_CONTAGIONS, 'gnome').map((c) => c.id)).toContain('cackle-fever');
    expect(filterEnvironment(DMG_ENVIRONMENTAL_EFFECTS, 'ice').length).toBeGreaterThanOrEqual(3);
    expect(filterEnvironment(DMG_ENVIRONMENTAL_EFFECTS, 'zzzz')).toHaveLength(0);
  });
});
