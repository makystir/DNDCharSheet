import { describe, it, expect } from 'vitest';
import { DMG_HAZARDS } from '../dmg-hazards';
import { DMG_TRAPS, BUILDING_A_TRAP } from '../dmg-traps';

describe('DMG hazards data', () => {
  it('has the 12 printed hazards with unique ids and text', () => {
    expect(DMG_HAZARDS).toHaveLength(12);
    expect(new Set(DMG_HAZARDS.map((h) => h.id)).size).toBe(12);
    for (const h of DMG_HAZARDS) {
      expect(h.bands.length).toBeGreaterThan(0);
      expect(h.text.length).toBeGreaterThan(0);
    }
  });
  it('scale tables have rows matching their headers', () => {
    for (const h of DMG_HAZARDS) {
      if (h.scale) for (const r of h.scale.rows) expect(r).toHaveLength(h.scale.headers.length);
    }
  });
});

describe('DMG traps data', () => {
  it('has the 8 printed traps with unique ids', () => {
    expect(DMG_TRAPS).toHaveLength(8);
    expect(new Set(DMG_TRAPS.map((t) => t.id)).size).toBe(8);
    for (const t of DMG_TRAPS) {
      expect(t.trigger).not.toBe('');
      expect(t.text.length).toBeGreaterThan(0);
      if (t.scale) for (const r of t.scale.rows) expect(r).toHaveLength(t.scale.headers.length);
    }
  });
  it('Building a Trap has four level rows of the right width', () => {
    expect(BUILDING_A_TRAP.rows).toHaveLength(4);
    for (const r of BUILDING_A_TRAP.rows) expect(r).toHaveLength(BUILDING_A_TRAP.headers.length);
  });
});
