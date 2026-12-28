import { useState, type ReactNode } from 'react';
import type { Character } from '../../types/character';
import {
  applyDamageToCharacter,
  applyHealingToCharacter,
  effectiveHp,
  effectiveTempHp,
  grantTempHpToCharacter,
  hitPointMaxOf,
  type DamageOptions,
  type DamageRequest,
  type TempHpChoice,
} from '../../logic/hit-points-state';
import { concentrationCheck, shouldEndConcentration } from '../../logic/concentration';
import { ConcentrationCheckPrompt } from '../combat/ConcentrationCheckPrompt';

/** Result of {@link HpEditorApi.grantTemp}. */
export type GrantTempOutcome = 'applied' | 'pending' | 'none';

/** What the editor hands to the layout it wraps. */
export interface HpEditorApi {
  /** Message of the last damage (and Concentration check) action. */
  damageStatus: string;
  /** Message of the last heal or Temp HP action. */
  healStatus: string;
  /** The most recent message of either kind, for a layout with one status line. */
  latestStatus: string;
  /** The offered Temp HP waiting for a keep-or-replace answer, or null. */
  pendingTemp: number | null;
  /** Drop the pending keep-or-replace question (the amount changed or it was cancelled). */
  cancelPendingTemp: () => void;
  /** Counts up each time a Concentration check is answered or dismissed (layouts use it to move focus). */
  checkDoneTick: number;
  /** True while a Concentration check is waiting for the player. */
  checkPending: boolean;
  /**
   * Apply damage (the one damage path). Returns null when nothing was applied (no maximum, dead), otherwise
   * whether a Concentration check now needs rolling, plus the character after the hit.
   */
  applyDamage: (
    request: DamageRequest,
    options?: DamageOptions & { typeLabel?: string },
  ) => { checkNeeded: boolean; character: Character } | null;
  /** Heal. False when nothing was applied. */
  heal: (amount: number) => boolean;
  /**
   * Offer Temp HP. Temp HP never stack (PHB 2024 "Temporary Hit Points"): when some are held and the offer
   * differs, the editor asks keep-or-replace ('pending'); a `choice` answers that question.
   */
  grantTemp: (offered: number, choice?: TempHpChoice) => GrantTempOutcome;
  /** The Concentration check prompt to place in the layout (null when none is pending). */
  concentrationPrompt: ReactNode;
}

export interface HpEditorProps {
  character: Character;
  /** The shell's undoable edit path, so every change offers Undo. */
  onChange: (next: Character) => void;
  /** Optional app-level Toast sink (Concentration results). */
  onNotify?: (message: string) => void;
  /** The layout: the Combat HP card and the shell HP sheet each draw their own controls around the editor. */
  children: (api: HpEditorApi) => ReactNode;
}

/**
 * The one place Hit Point edits are made (player-improvements D1). The Combat tab's HP card and the shell's HP
 * sheet both render through it, so damage, healing, Temp HP (keep or replace), death-save resets, the
 * Concentration check after damage and the status messages cannot drift apart. Every rule is the logic layer's
 * own (hit-points-state.ts, concentration.ts; PHB 2024 "Hit Points", "Temporary Hit Points",
 * "Concentration"). Only the layout differs and comes from `children`.
 */
export function HpEditor({ character, onChange, onNotify, children }: HpEditorProps) {
  const [damageStatus, setDamageStatus] = useState('');
  const [healStatus, setHealStatus] = useState('');
  const [latestStatus, setLatestStatus] = useState('');
  const [pendingTemp, setPendingTemp] = useState<number | null>(null);
  // Damage that forces a Concentration check, awaiting the save.
  const [pendingCheck, setPendingCheck] = useState<number | null>(null);
  const [checkDoneTick, setCheckDoneTick] = useState(0);

  // A pending check is moot once Concentration has ended (End Concentration, auto-end); drop it so it cannot
  // reappear for a later spell.
  if (pendingCheck !== null && !character.concentration) setPendingCheck(null);

  const max = hitPointMaxOf(character);

  const applyDamage: HpEditorApi['applyDamage'] = (request, options) => {
    const out = applyDamageToCharacter(character, request, {
      absorbedCountsAsDamage: options?.absorbedCountsAsDamage,
    });
    if (!out) return null;
    const r = out.result;
    onChange(out.character);
    const typeText = options?.typeLabel ? ` ${options.typeLabel}` : '';
    const parts = [`Took ${r.damageDealt}${typeText} damage.`];
    if (r.tempAbsorbed > 0) parts.push(`${r.tempAbsorbed} absorbed by Temp HP.`);
    if (r.instantDeath) parts.push('Massive Damage: the character dies.');
    else if (r.next.dead) parts.push('Third death-save failure: the character dies.');
    else if (r.atZero) parts.push('Dropped to 0 Hit Points.');
    else if (r.failuresAdded > 0) {
      parts.push(`${r.failuresAdded} death-save failure${r.failuresAdded === 1 ? '' : 's'}.`);
    }
    // A hit forces a Concentration check when it counts as damage taken (tookDamage already honours the
    // Temp-HP toggle) and the character keeps concentrating. If the hit ends it (0 HP, Incapacitated, dead)
    // there is nothing to save for; the app shell announces that.
    const after = out.character;
    const checkNeeded = r.tookDamage && !!after.concentration && shouldEndConcentration(after) === null;
    if (checkNeeded) {
      parts.push(`Concentration check required: Constitution save DC ${concentrationCheck(r.damageDealt).dc}.`);
      setPendingCheck(r.damageDealt);
    } else {
      setPendingCheck(null);
    }
    const message = parts.join(' ');
    setDamageStatus(message);
    setLatestStatus(message);
    setPendingTemp(null);
    return { checkNeeded, character: after };
  };

  const heal = (amount: number) => {
    if (amount <= 0) return false;
    const out = applyHealingToCharacter(character, amount);
    if (!out) return false;
    onChange(out.character);
    const now = effectiveHp(out.character);
    const message =
      out.result.regained > 0
        ? `Healed ${out.result.regained} Hit Point${out.result.regained === 1 ? '' : 's'}. Hit Points are now ${now} of ${max}.`
        : `Already at maximum Hit Points; the ${amount} healing is lost.`;
    setHealStatus(message);
    setLatestStatus(message);
    setPendingTemp(null);
    return true;
  };

  const grantTemp = (offered: number, choice?: TempHpChoice): GrantTempOutcome => {
    const held = effectiveTempHp(character);
    if (choice === undefined) {
      if (offered <= 0 && held === 0) return 'none';
      // Temp HP never stack: when there are already some and the offer differs, ask which to keep.
      if (held > 0 && offered !== held) {
        setPendingTemp(offered);
        return 'pending';
      }
    }
    const next = grantTempHpToCharacter(character, offered, choice);
    if (!next) return 'none';
    onChange(next);
    const message = `Temporary Hit Points are now ${effectiveTempHp(next)}.`;
    setHealStatus(message);
    setLatestStatus(message);
    setPendingTemp(null);
    return 'applied';
  };

  const concentrationPrompt =
    pendingCheck !== null && character.concentration ? (
      <ConcentrationCheckPrompt
        character={character}
        damage={pendingCheck}
        onChange={onChange}
        onNotify={onNotify}
        onDone={(message) => {
          setPendingCheck(null);
          setDamageStatus(message);
          setLatestStatus(message);
          setCheckDoneTick((n) => n + 1);
        }}
      />
    ) : null;

  return (
    <>
      {children({
        damageStatus,
        healStatus,
        latestStatus,
        pendingTemp,
        cancelPendingTemp: () => setPendingTemp(null),
        checkDoneTick,
        checkPending: pendingCheck !== null && !!character.concentration,
        applyDamage,
        heal,
        grantTemp,
        concentrationPrompt,
      })}
    </>
  );
}
