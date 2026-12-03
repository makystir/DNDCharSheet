import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { canCastAsRitual, castSpell, castSpellAsRitual, trackOfferFor, trackSpellEffect } from '../cast-spell';
import { addEffect, advanceEffects, removeEffect, sanitizeEffects, trackedEffects } from '../combat-effects';
import { endConcentration, setConcentrating } from '../concentration';

/** Level 3 Cleric with Bless and Purify Food and Drink prepared, plus Detect Magic (Ritual, Concentration). */
function cleric(overrides: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Cleric'),
    level: 3,
    classes: [{ id: 'cleric', level: 3 }],
    spellcasting: { byClass: { cleric: { cantrips: [], prepared: ['bless', 'detect-magic', 'purify-food-and-drink'] } } },
    ...overrides,
  };
}

function wizard(overrides: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Wizard'),
    level: 3,
    classes: [{ id: 'wizard', level: 3 }],
    spellcasting: { byClass: { wizard: { cantrips: [], spellbook: ['find-familiar', 'detect-magic'], prepared: ['detect-magic'] } } },
    ...overrides,
  };
}

describe('cast -> track a timed effect', () => {
  it('offers Track 10 rounds for Bless, and the effect ticks down and expires', () => {
    const cast = castSpell(cleric(), 'bless')!;
    expect(cast.track).toEqual({ spellId: 'bless', name: 'Bless', rounds: 10, concentration: true });

    const tracked = trackSpellEffect(cast.character, cast.track!, 'e1');
    expect(trackedEffects(tracked)).toEqual([{ id: 'e1', name: 'Bless', rounds: 10, spellId: 'bless', concentration: true }]);

    const ticked = advanceEffects(tracked, 1);
    expect(trackedEffects(ticked.character)[0]!.rounds).toBe(9);

    const expired = advanceEffects(tracked, 10);
    expect(expired.expired).toEqual(['Bless']);
    expect(trackedEffects(expired.character)).toEqual([]);
    // Running out of rounds does not end Concentration (PHB: it ends only by the rules in "Concentration").
    expect(expired.character.concentration?.spellId).toBe('bless');
  });

  it('offers nothing for an instant or special duration, and a non-Concentration timed spell links no Concentration', () => {
    expect(trackOfferFor('fire-bolt')).toBeUndefined();
    expect(trackOfferFor('comprehend-languages')).toEqual({ spellId: 'comprehend-languages', name: 'Comprehend Languages', rounds: 600, concentration: false });
  });

  it('ending Concentration removes the linked effect only', () => {
    const cast = castSpell(cleric(), 'bless')!;
    let c = trackSpellEffect(cast.character, cast.track!, 'e1');
    c = addEffect(c, { name: 'Rage', rounds: 10 }, 'e2');
    c = addEffect(c, { name: 'Other Bless', rounds: 5, spellId: 'bless' }, 'e3'); // not a Concentration link
    const ended = endConcentration(c);
    expect(ended.concentration).toBeUndefined();
    expect(trackedEffects(ended).map((e) => e.id)).toEqual(['e2', 'e3']);
  });

  it('starting another Concentration spell removes the previous spell\'s linked effect', () => {
    const cast = castSpell(cleric(), 'bless')!;
    const c = trackSpellEffect(cast.character, cast.track!, 'e1');
    const next = setConcentrating(c, 'detect-magic', true).character;
    expect(next.concentration?.spellId).toBe('detect-magic');
    expect(trackedEffects(next)).toEqual([]);
  });

  it('removing the effect does not end Concentration', () => {
    const cast = castSpell(cleric(), 'bless')!;
    const c = trackSpellEffect(cast.character, cast.track!, 'e1');
    const removed = removeEffect(c, 'e1');
    expect(trackedEffects(removed)).toEqual([]);
    expect(removed.concentration?.spellId).toBe('bless');
  });
});

describe('effect sanitizer and old saves', () => {
  it('keeps spellId and concentration and drops malformed values', () => {
    const out = sanitizeEffects([
      { id: 'a', name: 'Bless', rounds: 10, spellId: 'bless', concentration: true },
      { id: 'b', name: 'Odd', spellId: 5, concentration: 'yes' },
    ])!;
    expect(out[0]).toEqual({ id: 'a', name: 'Bless', rounds: 10, spellId: 'bless', concentration: true });
    expect(out[1]).toEqual({ id: 'b', name: 'Odd' });
  });

  it('loads an old effect with neither field unchanged', () => {
    const old = [{ id: 'x', name: 'Rage', rounds: 3, note: 'n' }];
    expect(sanitizeEffects(old)).toEqual(old);
  });

  it('ending Concentration on an old save with effects and no links changes nothing else', () => {
    const c = addEffect({ ...cleric(), concentration: { spellId: 'bless' } }, { name: 'Rage', rounds: 3 }, 'r');
    expect(trackedEffects(endConcentration(c))).toEqual([{ id: 'r', name: 'Rage', rounds: 3 }]);
  });
});

describe('cast as Ritual (PHB 2024 Glossary "Ritual"; Wizard "Ritual Adept")', () => {
  it('spends no slot, adds the +10 minutes note and logs the cast', () => {
    const out = castSpellAsRitual(cleric(), 'purify-food-and-drink')!;
    expect(out.character.spellcasting?.slotsExpended).toBeUndefined();
    expect(out.message).toContain('+10 minutes');
    expect(out.message).toContain('no spell slot');
    expect(out.character.eventLog?.at(-1)).toMatchObject({ category: 'combat', type: 'spell-ritual' });
  });

  it('still starts Concentration when the spell needs it, and offers tracking', () => {
    const out = castSpellAsRitual(cleric(), 'detect-magic')!;
    expect(out.character.concentration?.spellId).toBe('detect-magic');
    expect(out.track).toMatchObject({ spellId: 'detect-magic', rounds: 100, concentration: true });
  });

  it('works for a spellbook spell that is not prepared (Wizard), but not for an unprepared cleric spell', () => {
    expect(canCastAsRitual(wizard(), 'find-familiar')).toBe(true);
    expect(castSpellAsRitual(wizard(), 'find-familiar')).not.toBeNull();
    expect(canCastAsRitual(cleric({ spellcasting: { byClass: { cleric: { cantrips: [], prepared: ['bless'] } } } }), 'detect-magic')).toBe(false);
  });

  it('is not offered for a spell without the Ritual tag', () => {
    expect(canCastAsRitual(cleric(), 'bless')).toBe(false);
    expect(castSpellAsRitual(cleric(), 'bless')).toBeNull();
  });
});
