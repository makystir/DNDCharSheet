import { describe, expect, it } from 'vitest';
import type { Character } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { startFeatureEffect } from '../feature-active';
import { removeEffect, trackedEffects } from '../combat-effects';
import { innateSorceryActive, spellAttackBreakdown, spellSaveDcBreakdown } from '../spellcasting';
import { longRest } from '../rests';

// PHB 2024 p.140 Sorcerer Innate Sorcery: 1 minute, spell save DC of Sorcerer spells +1, Advantage on
// their attack rolls; 2 uses, regained on a Long Rest.
function sorcerer(): Character {
  return {
    ...createCharacter('Sorc'),
    level: 5,
    classes: [{ id: 'sorcerer', level: 5 }],
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 16 },
  };
}

describe('Innate Sorcery active toggle (SORC-13)', () => {
  it('shows the base DC with a zero Innate Sorcery component while inactive', () => {
    const dc = spellSaveDcBreakdown(sorcerer())!;
    expect(dc.total).toBe(14); // 8 + PB 3 + Cha +3
    expect(dc.components.at(-1)).toEqual({ label: 'Innate Sorcery (not active)', value: 0 });
    expect(spellAttackBreakdown(sorcerer())!.note).toBeUndefined();
  });

  it('adds +1 to the DC and notes Advantage on spell attacks only while active', () => {
    const started = startFeatureEffect(sorcerer(), 'sorcerer/innate-sorcery', 'fx1');
    expect(started.started).toBe(true);
    const active = started.character;
    expect(innateSorceryActive(active)).toBe(true);
    const dc = spellSaveDcBreakdown(active)!;
    expect(dc.total).toBe(15);
    expect(dc.components.at(-1)).toEqual({ label: 'Innate Sorcery (active)', value: 1 });
    expect(dc.components.reduce((s, c) => s + c.value, 0)).toBe(dc.total);
    const attack = spellAttackBreakdown(active)!;
    expect(attack.total).toBe(6);
    expect(attack.note).toMatch(/Advantage on the attack rolls of your Sorcerer spells/);
    // The use is spent, and ending the effect drops the +1 without refunding it.
    const ended = removeEffect(active, trackedEffects(active)[0].id);
    expect(spellSaveDcBreakdown(ended)!.total).toBe(14);
    expect(longRest(active).character.resourcesSpent).toBeUndefined();
  });

  it('does not touch the DC of a non-Sorcerer', () => {
    const wizard: Character = { ...sorcerer(), classes: [{ id: 'wizard', level: 5 }], abilities: { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 } };
    expect(spellSaveDcBreakdown(wizard)!.components.map((c) => c.label)).toEqual(['Base', 'Proficiency', 'Intelligence mod']);
  });
});
