/**
 * Reads a spell's printed Duration (src/data/spells.ts `duration`) into something the Effects tracker can
 * count. Bookkeeping only: it never applies what a spell does.
 *
 * Time units (PHB 2024 "The Order of Combat" / "Time": a round is about 6 seconds, as combat-effects.ts
 * already assumes): 1 round = 1, 1 minute = 10 rounds, 1 hour = 600, 1 day (24 hours) = 14400. A duration
 * longer than MAX_EFFECT_ROUNDS (24 hours) is too long to count in a fight, so it becomes kind
 * "until-dispelled" with no timer and a note that names the real length. "Concentration" at the start
 * of the printed duration sets `concentration` (PHB 2024 "Concentration").
 *
 * Nothing is guessed: a string this parser does not recognise is "unparsed" and gets no Track offer.
 */
import { MAX_EFFECT_ROUNDS } from './combat-effects';

export type SpellDurationKind = 'instant' | 'rounds' | 'until-dispelled' | 'special' | 'unparsed';

export interface ParsedSpellDuration {
  kind: SpellDurationKind;
  /** Rounds to count down; set only for kind "rounds". */
  rounds?: number;
  /** The printed duration starts with "Concentration". */
  concentration: boolean;
  /** Set when a long duration (or "until dispelled") has no timer; says why. */
  note?: string;
}

const ROUNDS_PER_UNIT: Record<string, number> = {
  round: 1,
  minute: 10,
  hour: 600,
  day: 14400,
};

const TIMED = /^(?:(concentration),?\s+)?(?:up to\s+)?(\d+)\s+(round|minute|hour|day)s?$/i;

export function parseSpellDuration(duration: string): ParsedSpellDuration {
  const text = duration.trim();
  if (/^instantaneous$/i.test(text)) return { kind: 'instant', concentration: false };
  if (/^special$/i.test(text)) return { kind: 'special', concentration: false };
  if (/^until dispelled/i.test(text)) {
    return { kind: 'until-dispelled', concentration: false, note: `${text}: no timer.` };
  }
  const m = TIMED.exec(text);
  if (!m) return { kind: 'unparsed', concentration: /^concentration/i.test(text) };
  const amount = Number(m[2]);
  const rounds = amount * ROUNDS_PER_UNIT[m[3]!.toLowerCase()]!;
  const concentration = m[1] !== undefined;
  if (!Number.isInteger(rounds) || rounds < 1) return { kind: 'unparsed', concentration };
  if (rounds > MAX_EFFECT_ROUNDS) {
    return {
      kind: 'until-dispelled',
      concentration,
      note: `Lasts ${text}, longer than the 24 hours the tracker can count: no timer.`,
    };
  }
  return { kind: 'rounds', rounds, concentration };
}
