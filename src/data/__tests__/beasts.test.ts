import { describe, expect, it } from 'vitest';
import { BEASTS, getBeast } from '../beasts';
import { abilityModifier } from '../../logic/abilities';

/** Printed average of dice plus a flat bonus, rounded down (Monster Manual stat block convention). */
function average(dice: string, flat: number): number {
  const m = /^(\d+)d(\d+)$/.exec(dice);
  if (!m) return Number(dice) + flat;
  return Math.floor((Number(m[1]) * (Number(m[2]) + 1)) / 2 + flat);
}

describe('BEASTS (Monster Manual 2024, Appendix A: Animals)', () => {
  it('has unique ids', () => {
    expect(new Set(BEASTS.map((b) => b.id)).size).toBe(BEASTS.length);
  });

  it.each(BEASTS.map((b) => [b.name, b] as const))('%s has every required field and a page cite', (_name, b) => {
    expect(b.id).toMatch(/^[a-z-]+$/);
    expect(['Tiny', 'Small', 'Medium', 'Large', 'Huge']).toContain(b.size);
    expect(b.cr).toMatch(/^(0|1\/8|1\/4|1\/2|\d+)$/);
    const [n, d] = b.cr.includes('/') ? b.cr.split('/').map(Number) : [Number(b.cr), 1];
    expect(b.crValue).toBe(n / d);
    expect(b.ac).toBeGreaterThanOrEqual(10);
    expect(b.hp.average).toBeGreaterThan(0);
    expect(b.hp.dice).toMatch(/^\d+d\d+( [+-] \d+)?$/);
    expect(b.speeds.walk).toBeGreaterThan(0);
    for (const score of [b.str, b.dex, b.con]) expect(score).toBeGreaterThanOrEqual(1);
    expect(b.attacks.length).toBeGreaterThan(0);
    // Appendix A: Animals runs from printed page 348 to 373.
    expect(b.page).toBeGreaterThanOrEqual(348);
    expect(b.page).toBeLessThanOrEqual(373);
  });

  it.each(BEASTS.flatMap((b) => b.attacks.map((a) => [`${b.name}: ${a.name}`, b, a] as const)))(
    '%s: bonus, damage and average agree with the Beast scores',
    (_name, b, a) => {
      // Every printed attack bonus is the Strength or Dexterity modifier plus the Beast's Proficiency Bonus (+2, or +3 from Challenge Rating 5).
      const mods = [abilityModifier(b.str), abilityModifier(b.dex)];
      const pb = b.crValue >= 5 ? 3 : 2;
      // The Giant Frog page prints +4 and 1d6 + 2 for modifiers of +1 (ambiguities.md); the printed numbers are kept.
      if (b.id === 'giant-frog') {
        expect([a.bonus, a.flat]).toEqual([4, 2]);
        expect(a.average).toBe(5);
        return;
      }
      expect(mods).toContain(a.bonus - pb);
      // A printed damage bonus is the same modifier; a fixed 1 has no dice or bonus.
      if (/^\d+$/.test(a.dice)) {
        expect(a.flat).toBe(0);
      } else {
        expect(mods).toContain(a.flat);
      }
      expect(a.average).toBe(average(a.dice, a.flat));
      expect(a.reach).toBeGreaterThanOrEqual(5);
      expect(['Bludgeoning', 'Piercing', 'Slashing', 'Fire']).toContain(a.damageType);
    },
  );

  it('carries no Beast above Challenge Rating 6 and keeps the Fly Speed list honest', () => {
    for (const b of BEASTS) expect(b.crValue).toBeLessThanOrEqual(6);
    expect(BEASTS.filter((b) => b.speeds.fly !== undefined).map((b) => b.id).sort()).toEqual([
      'bat', 'blood-hawk', 'eagle', 'giant-bat', 'hawk', 'owl', 'pteranodon', 'raven', 'vulture',
    ]);
  });

  it('looks up by id', () => {
    expect(getBeast('wolf')?.attacks[0]).toMatchObject({ name: 'Bite', bonus: 4, dice: '1d6', flat: 2 });
    expect(getBeast('nope')).toBeUndefined();
    expect(getBeast(undefined)).toBeUndefined();
  });
});
