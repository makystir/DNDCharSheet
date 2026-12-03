import { describe, it, expect } from 'vitest';
import { SPELL_CATALOG } from '../spells';
import { DAMAGE_TYPES } from '../damage-types';
import { SPELL_DAMAGE, SPELL_DAMAGE_UNPARSED } from '../spell-damage';
import generatedSource from '../spell-damage.ts?raw';
import { extractSpellDamage, renderSpellDamageModule } from '../../../scripts/spell-damage-extract';

const DICE = /^\d+d\d+(\+\d+)?$/;
// PHB 2024 p.255 prints Conjure Woodland Beings (level 4) as "above 5"; the data keeps the printed value.
const PRINTED_UPCAST_FROM: Record<string, number> = { 'conjure-woodland-beings': 6 };
const byId = new Map<string, { level: number }>(SPELL_CATALOG.map((s) => [s.id, s]));

describe('spell damage data', () => {
  it('has damaging spells and a recorded unparsed list', () => {
    expect(Object.keys(SPELL_DAMAGE).length).toBeGreaterThan(80);
    // Recorded count of spells whose damage text is not unambiguous (never guessed).
    expect(SPELL_DAMAGE_UNPARSED.length).toBe(29);
  });

  it('every entry refers to a catalog spell with valid dice and damage types', () => {
    for (const [id, e] of Object.entries(SPELL_DAMAGE)) {
      const spell = byId.get(id);
      expect(spell, id).toBeDefined();
      expect(e.hits.length, id).toBeGreaterThan(0);
      for (const h of e.hits) {
        expect(h.dice, id).toMatch(DICE);
        expect(DAMAGE_TYPES, id).toContain(h.type);
      }
      expect(e.cite, id).toContain('PHB 2024');
      if (e.upcast) {
        expect(e.upcast.perSlotLevel, id).toMatch(DICE);
        expect(e.upcast.fromLevel, id).toBe(PRINTED_UPCAST_FROM[id] ?? spell!.level + 1);
      }
      if (e.cantripScaling) {
        expect(spell!.level, id).toBe(0);
        expect(e.cantripScaling.atLevels, id).toEqual([5, 11, 17]);
        expect(e.cantripScaling.dicePerStep, id).toMatch(DICE);
      }
    }
  });

  it('unparsed spells exist, carry a reason and are not also in SPELL_DAMAGE', () => {
    for (const u of SPELL_DAMAGE_UNPARSED) {
      expect(byId.has(u.spellId), u.spellId).toBe(true);
      expect(u.reason.length).toBeGreaterThan(0);
      expect(SPELL_DAMAGE[u.spellId], u.spellId).toBeUndefined();
    }
  });

  it('matches the PHB 2024 page-image sample', () => {
    expect(SPELL_DAMAGE['fireball']).toMatchObject({
      hits: [{ dice: '8d6', type: 'Fire' }],
      upcast: { perSlotLevel: '1d6', fromLevel: 4 },
    });
    expect(SPELL_DAMAGE['fire-bolt']).toMatchObject({
      hits: [{ dice: '1d10', type: 'Fire' }],
      cantripScaling: { atLevels: [5, 11, 17], dicePerStep: '1d10' },
    });
    expect(SPELL_DAMAGE['burning-hands']).toMatchObject({
      hits: [{ dice: '3d6', type: 'Fire' }],
      upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    });
    expect(SPELL_DAMAGE['inflict-wounds']).toMatchObject({
      hits: [{ dice: '2d10', type: 'Necrotic' }],
      upcast: { perSlotLevel: '1d10', fromLevel: 2 },
    });
    expect(SPELL_DAMAGE['lightning-bolt']).toMatchObject({
      hits: [{ dice: '8d6', type: 'Lightning' }],
      upcast: { perSlotLevel: '1d6', fromLevel: 4 },
    });
    expect(SPELL_DAMAGE['ice-knife']).toMatchObject({
      hits: [
        { dice: '1d10', type: 'Piercing' },
        { dice: '2d6', type: 'Cold' },
      ],
      upcast: { perSlotLevel: '1d6', fromLevel: 2 },
    });
    expect(SPELL_DAMAGE['magic-missile']).toMatchObject({ hits: [{ dice: '1d4+1', type: 'Force' }] });
    expect(SPELL_DAMAGE['magic-missile']?.upcast).toBeUndefined();
    expect(SPELL_DAMAGE['scorching-ray']).toMatchObject({ hits: [{ dice: '2d6', type: 'Fire' }] });
    expect(SPELL_DAMAGE['scorching-ray']?.upcast).toBeUndefined();
    expect(SPELL_DAMAGE['eldritch-blast']?.cantripScaling).toBeUndefined();
    // Type chosen by the caster, and a differently worded cantrip upgrade: not guessed.
    const unparsedIds = SPELL_DAMAGE_UNPARSED.map((u) => u.spellId);
    expect(unparsedIds).toContain('chromatic-orb');
    expect(unparsedIds).toContain('toll-the-dead');
    // No damage (Sleep) and healing only (Cure Wounds) are out of scope.
    expect(SPELL_DAMAGE['sleep']).toBeUndefined();
    expect(SPELL_DAMAGE['cure-wounds']).toBeUndefined();
  });

  it('extraction is idempotent: regenerating equals the checked-in file', () => {
    const text = renderSpellDamageModule(extractSpellDamage(SPELL_CATALOG));
    expect(text).toBe(generatedSource.replace(/\r\n/g, '\n'));
  });
});
