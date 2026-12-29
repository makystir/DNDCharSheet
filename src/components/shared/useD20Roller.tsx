import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BreakdownComponent } from '../../logic/breakdown';
import { d20FromFaces, d20TestBreakdown, rollDie, type D20Mode } from '../../logic/dice';
import { bonusDetail, rollBonusDice } from '../../logic/bonus-dice';
import { oneTapRoll, type OneTapRoll } from '../../logic/one-tap-roll';
import { toRollPayload } from '../../logic/roll-log';
import { createDefaultRng, type RNG } from '../../logic/random';
import { getDiceEntryMode, type DiceEntryMode } from '../../hooks/useDiceEntryMode';
import { RollModeChips } from './RollModeChips';
import { RollPrompt } from './RollPrompt';
import { HeroicRerollOffer } from './HeroicRerollOffer';
import { useBonusDice } from './bonusDiceContext';
import { useHeroicInspiration } from './heroicInspirationContext';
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
  /** True for an attack roll: only attacks can be a Critical Hit or fumble (PHB 2024 "Rolling 20 or 1"). */
  attack?: boolean;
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
  /** Bonus dice rolled for this series; a Normal / Adv / Dis reroll keeps them (they are spent once). */
  bonus: BreakdownComponent[];
  /** Set after Heroic Inspiration replaced a die: the roll before it, for Undo. */
  heroic: { before: OneTapRoll; was: number; now: number } | null;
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
  const bonusDice = useBonusDice();
  const inspiration = useHeroicInspiration();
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

  /** Faces the d20 plus the bonus dice, in one list of modifier components. */
  const withBonus = (spec: D20RollSpec, bonus: BreakdownComponent[]) => [...(spec.modifiers ?? []), ...bonus];
  const logResolved = (spec: D20RollSpec, roll: OneTapRoll, bonus: BreakdownComponent[], label = spec.title) =>
    logRoll(
      toRollPayload({
        label,
        natural: roll.natural,
        total: roll.total,
        mode: roll.mode,
        critMin: spec.critMin,
        attack: spec.attack,
        detail: bonusDetail(bonus),
      }),
    );
  const rollNow = (spec: D20RollSpec, mode: D20Mode, key: string, reroll: boolean, bonus: BreakdownComponent[]) => {
    const roll: OneTapRoll = {
      ...oneTapRoll(fallbackRng, mode, spec.exhaustionLevel, withBonus(spec, bonus)),
      ...(bonus.length > 0 ? { bonus } : {}),
    };
    logResolved(spec, roll, bonus);
    commit({ spec, key, last: roll, dialog: false, bonus, heroic: null });
    handlerRef.current(roll, { reroll, key });
  };
  /** Roll `spec` now (auto dice) or open the dialog (manual dice). `key` tells callers which item is active. */
  const start = (spec: D20RollSpec, key: string = spec.title) => {
    const manual = (modeOverride ?? getDiceEntryMode()) === 'manual';
    if (manual) {
      commit({ spec, key, last: null, dialog: true, bonus: [], heroic: null });
      return;
    }
    // Bonus dice added by hand (Bless, Guidance, Bardic Inspiration) are rolled and spent with this roll.
    rollNow(spec, spec.initialMode ?? 'normal', key, false, rollBonusDice(bonusDice.take(), fallbackRng));
  };
  const reroll = (mode: D20Mode) => {
    const cur = activeRef.current;
    if (!cur) return;
    rollNow(cur.spec, mode, cur.key, true, cur.bonus);
  };
  /** Spend Heroic Inspiration: reroll one die of the roll on screen and use the new roll (PHB 2024 "Heroic Inspiration"). */
  const heroicReroll = (index: number) => {
    const cur = activeRef.current;
    const before = cur?.last;
    if (!cur || !before || cur.dialog || !inspiration.held) return;
    const faces = [...before.rolls];
    const was = faces[index];
    const now = rollDie(fallbackRng, 20);
    faces[index] = now;
    const resolved = d20FromFaces(faces, before.mode);
    const breakdown = d20TestBreakdown(resolved.natural, cur.spec.exhaustionLevel, withBonus(cur.spec, cur.bonus));
    const roll: OneTapRoll = {
      natural: resolved.natural,
      rolls: resolved.rolls,
      mode: before.mode,
      total: breakdown.total,
      breakdown,
      ...(cur.bonus.length > 0 ? { bonus: cur.bonus } : {}),
    };
    inspiration.spend();
    logResolved(cur.spec, roll, cur.bonus, `${cur.spec.title} (Heroic Inspiration reroll)`);
    commit({ ...cur, last: roll, heroic: { before, was, now } });
    handlerRef.current(roll, { reroll: true, key: cur.key });
  };
  /** Undo a Heroic Inspiration reroll: the earlier roll is back and the Heroic Inspiration is held again. */
  const undoHeroic = () => {
    const cur = activeRef.current;
    if (!cur || !cur.heroic) return;
    const before = cur.heroic.before;
    inspiration.restore();
    commit({ ...cur, last: before, heroic: null });
    handlerRef.current(before, { reroll: true, key: cur.key });
  };  const close = () => commit(null);

  const chips: ReactNode =
    active && !active.dialog && active.last ? (
      <>
        <RollModeChips value={active.last.mode} onPick={reroll} label={`Reroll ${active.spec.title}`} />
        <HeroicRerollOffer
          faces={active.last.rolls}
          held={inspiration.held}
          spent={active.heroic ? { was: active.heroic.was, now: active.heroic.now } : null}
          onReroll={heroicReroll}
          onUndo={undoHeroic}
        />
      </>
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
        attack={active.spec.attack}
        diceEntryMode="manual"
        onResolve={(r) => {
          const bonus = r.bonus ?? [];
          const breakdown = d20TestBreakdown(r.natural, active.spec.exhaustionLevel, withBonus(active.spec, bonus));
          const roll: OneTapRoll = {
            natural: r.natural,
            rolls: r.rolls,
            mode: r.mode,
            total: r.total,
            breakdown,
            ...(bonus.length > 0 ? { bonus } : {}),
          };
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
