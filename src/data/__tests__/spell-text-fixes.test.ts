/**
 * Regression tests for spell effect text the PHB 2024 scan scrambled (rules-pass FEAT-003).
 * Sources: PHB 2024 "Spell Descriptions" (pages cited in scripts/spell-fixes.ts).
 */
import { describe, expect, it } from 'vitest';
import { SPELL_CATALOG } from '../spells';
import { SPELL_DAMAGE, SPELL_DAMAGE_UNPARSED } from '../spell-damage';

const byId = (id: string) => {
  const s = SPELL_CATALOG.find((x) => x.id === id);
  if (!s) throw new Error(`missing spell ${id}`);
  return s;
};

describe('spell effect text restored after OCR scrambling', () => {
  it('Disintegrate has its own text and damage; Dispel Evil and Good deals none', () => {
    expect(byId('disintegrate').effect).toContain('10d6 + 40 Force damage');
    expect(byId('disintegrate').effect).not.toMatch(/TIEFLING/);
    expect(SPELL_DAMAGE['disintegrate'].hits).toEqual([{ dice: '10d6+40', type: 'Force' }]);
    expect(SPELL_DAMAGE['disintegrate'].upcast).toEqual({ perSlotLevel: '3d6', fromLevel: 7 });
    expect(byId('dispel-evil-and-good').effect).not.toMatch(/disintegrat|10d6/);
    expect(SPELL_DAMAGE['dispel-evil-and-good']).toBeUndefined();
  });

  it('Ray of Sickness upcasts, Ray of Frost (a cantrip) does not', () => {
    expect(SPELL_DAMAGE['ray-of-sickness'].upcast).toEqual({ perSlotLevel: '1d8', fromLevel: 2 });
    expect(byId('ray-of-sickness').effect).not.toMatch(/telepathically/);
    expect(byId('ray-of-frost').effect).not.toMatch(/Higher-Level/);
    expect(byId('rary-s-telepathic-bond').effect).toContain('communicate telepathically');
  });

  it('Wall of Fire and Vitriolic Sphere keep their own damage and upcast text', () => {
    expect(SPELL_DAMAGE['wall-of-fire'].upcast).toEqual({ perSlotLevel: '1d8', fromLevel: 5 });
    expect(byId('wall-of-fire').effect).toContain('The other side of the wall deals no damage.');
    expect(byId('vitriolic-sphere').effect).toContain('10d4 Acid damage and another 5d4 Acid damage');
    expect(byId('vitriolic-sphere').effect).toContain('2d4 for each spell slot level above 4');
  });

  it('Spiritual Weapon, Steel Wind Strike and Mirror Image have their own text', () => {
    expect(byId('spiritual-weapon').effect).toContain('move the force up to 20 feet');
    expect(byId('steel-wind-strike').effect).toContain('6d10 Force damage');
    expect(SPELL_DAMAGE['steel-wind-strike'].hits).toEqual([{ dice: '6d10', type: 'Force' }]);
    expect(byId('mirror-image').effect).toContain('roll a d6 for each of your remaining duplicates');
    expect(byId('minor-illusion').effect).not.toMatch(/duplicates/);
  });

  it('Geas, Gentle Repose, Raise Dead and Purify Food and Drink are not shuffled', () => {
    expect(byId('geas').effect.startsWith('You give a verbal command')).toBe(true);
    expect(byId('gentle-repose').effect).not.toMatch(/verbal command/);
    expect(byId('raise-dead').effect).toContain('-4 penalty to D20 Tests');
    expect(byId('purify-food-and-drink').effect).not.toMatch(/ordeal/);
  });

  it('Prismatic Spray keeps its whole table and is not summed as damage', () => {
    const e = byId('prismatic-spray').effect;
    for (const colour of ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet', 'Special']) {
      expect(e).toContain(colour);
    }
    expect(SPELL_DAMAGE['prismatic-spray']).toBeUndefined();
    expect(SPELL_DAMAGE_UNPARSED.some((u) => u.spellId === 'prismatic-spray')).toBe(true);
  });

  it('Daylight and Magic Weapon exist and are not fused into their neighbours', () => {
    expect(byId('daylight').level).toBe(3);
    expect(byId('magic-weapon').level).toBe(2);
    expect(byId('darkvision').effect).not.toMatch(/DAYLIGHT|sunlight/);
    expect(byId('magic-mouth').effect).not.toMatch(/nonmagical weapon/);
    expect(byId('clairvoyance').duration).toBe('Concentration, up to 10 minutes');
  });

  it('no effect text keeps known OCR debris or an illustration caption', () => {
    for (const s of SPELL_CATALOG) {
      expect(s.effect, s.id).not.toMatch(/[\u00ec\u00f5\u00df\u00e0]/);
      for (const line of s.effect.split('\n')) {
        const letters = line.replace(/[^A-Za-z]/g, '');
        const caption = letters.length > 25 && letters === letters.toUpperCase() && !line.startsWith('#');
        // Stat-block grids and the Summon spells' shuffled stat blocks are a known, separate gap (rules-pass owner-list.md).
        if (caption && !/MOD SAVE/.test(line) && s.id !== 'summon-fiend') expect(line, s.id).toBe('');
      }
    }
  });
});
