import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BreakdownComponent } from '../../logic/breakdown';
import { d20TestBreakdown, type D20Mode } from '../../logic/dice';
import { oneTapRoll, type OneTapRoll } from '../../logic/one-tap-roll';
import { toRollPayload } from '../../logic/roll-log';
import { createDefaultRng, type RNG } from '../../logic/random';
import { getDiceEntryMode, type DiceEntryMode } from '../../hooks/useDiceEntryMode';
import { RollModeChips } from './RollModeChips';
import { RollPrompt } from './RollPrompt';
import { useRollLog } from './rollLogContext';

/** What one d20 roll needs: the same inputs the RollPrompt dialog takes. */
export interface D20RollSpec {
  title: string;
  exhaustionLevel: number;
  /** Modifier components WITHOUT Exhaustion (the roll adds it once). */
  modifiers?: BreakdownComponent[];
  initialMode?: D20Mode;
  hint?: string;
  notice?: ReactNode;
  confirmLabel?: string;
  /** Lowest d20 face that is a Critical Hit, for the roll log (default 20). */
  critMin?: number;
}

export interface D20RollInfo {
  /** The key passed to start (defaults to the spec title). */
  key: string;
  /** True when the roll came from a Normal / Adv / Dis chip after an earlier roll of the same series. */
  reroll: boolean;
}

export type D20RollHandler = (roll: OneTapRoll, info: D20RollInfo) => void;

export interface UseD20RollerOptions {
  /** Override the persisted dice-entry preference (mainly for tests). */
  diceEntryMode?: DiceEntryMode;
  /** Override the random source (mainly for tests). */
  rng?: RNG;
}

interface Active {
  spec: D20RollSpec;
  key: string;
  last: OneTapRoll | null;
  dialog: boolean;
}

/**
 * One-tap d20 rolling (UX report P6). In automatic dice mode `start` rolls at once in the spec's
 * suggested mode, logs the roll and hands the result to the caller; `chips` then offers Normal, Adv
 * and Dis to reroll the same roll on the same line. In manual dice mode `start` opens the RollPrompt
 * dialog instead (typed dice), which logs and resolves exactly as before.
 *
 * The caller passes the result handler, shows the result text (it knows the label) and places `chips` and `prompt`.
 */
export function useD20Roller(onRoll: D20RollHandler, options: UseD20RollerOptions = {}) {
  const { logRoll } = useRollLog();
  const [active, setActive] = useState<Active | null>(null);
  const [fallbackRng] = useState<RNG>(() => options.rng ?? createDefaultRng());
  const activeRef = useRef<Active | null>(null);
  // The newest handler, so a reroll sees the newest character and never overwrites an edit made since the first roll.
  const handlerRef = useRef(onRoll);
  useEffect(() => {
    handlerRef.current = onRoll;
  });
  const modeOverride = options.diceEntryMode;

  const commit = (next: Active | null) => {
    activeRef.current = next;
    setActive(next);
  };

  const rollNow = (spec: D20RollSpec, mode: D20Mode, key: string, reroll: boolean) => {
    const roll = oneTapRoll(fallbackRng, mode, spec.exhaustionLevel, spec.modifiers);
    logRoll(toRollPayload({ label: spec.title, natural: roll.natural, total: roll.total, mode, critMin: spec.critMin }));
    commit({ spec, key, last: roll, dialog: false });
    handlerRef.current(roll, { reroll, key });
  };

  /** Roll `spec` now (auto dice) or open the dialog (manual dice). `key` tells callers which item is active. */
  const start = (spec: D20RollSpec, key: string = spec.title) => {
    const manual = (modeOverride ?? getDiceEntryMode()) === 'manual';
    if (manual) {
      commit({ spec, key, last: null, dialog: true });
      return;
    }
    rollNow(spec, spec.initialMode ?? 'normal', key, false);
  };

  const reroll = (mode: D20Mode) => {
    const cur = activeRef.current;
    if (!cur) return;
    rollNow(cur.spec, mode, cur.key, true);
  };

  const close = () => commit(null);

  const chips: ReactNode =
    active && !active.dialog && active.last ? (
      <RollModeChips value={active.last.mode} onPick={reroll} label={`Reroll ${active.spec.title}`} />
    ) : null;

  const prompt: ReactNode =
    active && active.dialog ? (
      <RollPrompt
        title={active.spec.title}
        exhaustionLevel={active.spec.exhaustionLevel}
        modifiers={active.spec.modifiers}
        initialMode={active.spec.initialMode}
        hint={active.spec.hint}
        notice={active.spec.notice}
        confirmLabel={active.spec.confirmLabel}
        critMin={active.spec.critMin}
        diceEntryMode="manual"
        onResolve={(r) => {
          const breakdown = d20TestBreakdown(r.natural, active.spec.exhaustionLevel, active.spec.modifiers);
          const roll: OneTapRoll = { natural: r.natural, rolls: r.rolls, mode: r.mode, total: r.total, breakdown };
          // Typed dice are final: no chips (a typed roll cannot be rerolled), so the dialog closes.
          close();
          handlerRef.current(roll, { reroll: false, key: active.key });
        }}
        onClose={close}
      />
    ) : null;

  return {
    start,
    /** The key passed to `start` for the roll that is on screen, or null. */
    activeKey: active && !active.dialog ? active.key : null,
    last: active && !active.dialog ? active.last : null,
    chips,
    prompt,
    /** Hide the chips and forget the roll (for example when the item it belongs to changes). */
    dismiss: close,
  };
}
