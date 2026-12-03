import { describe, expect, it } from 'vitest';
import { SPELL_CATALOG } from '../../data/spells';
import { MAX_EFFECT_ROUNDS } from '../combat-effects';
import { parseSpellDuration } from '../spell-duration';

/**
 * Durations the parser deliberately leaves alone. Empty: every duration string in the catalog parses.
 * Add an entry here (with a reason) rather than guessing a round count.
 */
const KNOWN_UNPARSED: Record<string, string> = {};

describe('parseSpellDuration', () => {
  it('reads every distinct duration string in the spell catalog, or lists it as known-unparsed', () => {
    const distinct = [...new Set(SPELL_CATALOG.map((s) => s.duration))];
    expect(distinct.length).toBeGreaterThan(10);
    const unparsed = distinct.filter((d) => parseSpellDuration(d).kind === 'unparsed');
    expect(unparsed.sort()).toEqual(Object.keys(KNOWN_UNPARSED).sort());
  });

  it('agrees with the Concentration flag of every spell', () => {
    for (const spell of SPELL_CATALOG) {
      expect(parseSpellDuration(spell.duration).concentration, spell.name).toBe(spell.concentration);
    }
  });

  it('turns time units into rounds (1 round = 6 s, 1 minute = 10 rounds)', () => {
    expect(parseSpellDuration('Concentration, up to 1 minute')).toEqual({ kind: 'rounds', rounds: 10, concentration: true });
    expect(parseSpellDuration('Concentration, up to 6 rounds')).toMatchObject({ kind: 'rounds', rounds: 6 });
    expect(parseSpellDuration('1 round')).toMatchObject({ kind: 'rounds', rounds: 1, concentration: false });
    expect(parseSpellDuration('10 minutes')).toMatchObject({ kind: 'rounds', rounds: 100 });
    expect(parseSpellDuration('Up to 1 minute')).toMatchObject({ kind: 'rounds', rounds: 10, concentration: false });
    expect(parseSpellDuration('1 hour')).toMatchObject({ kind: 'rounds', rounds: 600 });
    expect(parseSpellDuration('Concentration, up to 8 hours')).toMatchObject({ kind: 'rounds', rounds: 4800 });
    expect(parseSpellDuration('24 hours')).toMatchObject({ kind: 'rounds', rounds: MAX_EFFECT_ROUNDS });
    expect(parseSpellDuration('Concentration up to 10 minutes')).toMatchObject({ kind: 'rounds', rounds: 100, concentration: true });
  });

  it('gives no timer to instant, special, dispelled and over-24-hour durations', () => {
    expect(parseSpellDuration('Instantaneous').kind).toBe('instant');
    expect(parseSpellDuration('Special').kind).toBe('special');
    expect(parseSpellDuration('Until dispelled').kind).toBe('until-dispelled');
    expect(parseSpellDuration('Until dispelled or triggered').kind).toBe('until-dispelled');
    const long = parseSpellDuration('30 days');
    expect(long.kind).toBe('until-dispelled');
    expect(long.rounds).toBeUndefined();
    expect(long.note).toContain('30 days');
  });

  it('does not guess at text it does not know', () => {
    expect(parseSpellDuration('Until the next dawn').kind).toBe('unparsed');
    expect(parseSpellDuration('').kind).toBe('unparsed');
  });
});
