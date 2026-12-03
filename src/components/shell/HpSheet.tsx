import { useRef, useState } from 'react';
import type { Character } from '../../types/character';
import {
  applyDamageToCharacter,
  applyHealingToCharacter,
  characterHitPointMaxBreakdown,
  currentHpBreakdown,
  effectiveHp,
  effectiveTempHp,
  grantTempHpToCharacter,
  hitPointMaxOf,
  isBloodied,
  lifeStatus,
  type TempHpChoice,
} from '../../logic/hit-points-state';
import { concentrationCheck, shouldEndConcentration } from '../../logic/concentration';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ConcentrationCheckPrompt } from '../combat/ConcentrationCheckPrompt';
import { DeathSavesCard } from '../combat/DeathSavesCard';
import { parseNumberInput } from '../pages/sheet-helpers';
import { SheetDialog } from './SheetDialog';
import styles from './ShellSheet.module.css';

export interface HpSheetProps {
  character: Character;
  /** The shell's undoable edit path, so every change here offers Undo. */
  onChange: (next: Character) => void;
  onNotify?: (message: string) => void;
  onClose: () => void;
  /** Go to the Combat page, where damage type, Resistance and Critical Hit options live. */
  onOpenCombat: () => void;
}

/**
 * The HP sheet opened from the vitals bar (UX report P5, P11): one amount field and three buttons,
 * Damage, Heal and Temp HP. Every rule is the logic layer's own (hit-points-state.ts: applyDamage,
 * applyHealing, grantTempHp, PHB 2024 "Hit Points"); the only thing decided here is the layout.
 * Damage here is untyped with no modifiers; the typed and modified options stay on the Combat page.
 */
export function HpSheet({ character, onChange, onNotify, onClose, onOpenCombat }: HpSheetProps) {
  const [amountRaw, setAmountRaw] = useState('');
  const [pendingTemp, setPendingTemp] = useState<number | null>(null);
  const [pendingCheck, setPendingCheck] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  const max = hitPointMaxOf(character);
  const temp = effectiveTempHp(character);
  const life = lifeStatus(character);
  const dead = life === 'dead';
  const disabled = max === undefined || dead;
  const amount = parseNumberInput(amountRaw, true);
  const hasAmount = amount !== undefined && amount > 0;
  const currentBreakdown = currentHpBreakdown(character);

  // A pending check is moot once Concentration has ended.
  if (pendingCheck !== null && !character.concentration) setPendingCheck(null);

  const finish = (message: string) => {
    setStatus(message);
    setAmountRaw('');
    setPendingTemp(null);
    amountRef.current?.focus();
  };

  const handleDamage = () => {
    if (!hasAmount) return;
    const out = applyDamageToCharacter(
      character,
      { amount, flat: 0, resistance: false, vulnerability: false, immune: false, crit: false },
      { absorbedCountsAsDamage: true },
    );
    if (!out) return;
    const r = out.result;
    onChange(out.character);
    const parts = [`Took ${r.damageDealt} damage.`];
    if (r.tempAbsorbed > 0) parts.push(`${r.tempAbsorbed} absorbed by Temp HP.`);
    if (r.instantDeath) parts.push('Massive Damage: the character dies.');
    else if (r.next.dead) parts.push('Third death-save failure: the character dies.');
    else if (r.atZero) parts.push('Dropped to 0 Hit Points.');
    else if (r.failuresAdded > 0) {
      parts.push(`${r.failuresAdded} death-save failure${r.failuresAdded === 1 ? '' : 's'}.`);
    }
    // Same trigger as the Combat page: a hit that counts as damage taken while the character keeps concentrating.
    const after = out.character;
    if (r.tookDamage && !!after.concentration && shouldEndConcentration(after) === null) {
      parts.push(`Concentration check required: Constitution save DC ${concentrationCheck(r.damageDealt).dc}.`);
      setPendingCheck(r.damageDealt);
    } else {
      setPendingCheck(null);
    }
    finish(parts.join(' '));
  };

  const handleHeal = () => {
    if (!hasAmount) return;
    const out = applyHealingToCharacter(character, amount);
    if (!out) return;
    onChange(out.character);
    const now = effectiveHp(out.character);
    finish(
      out.result.regained > 0
        ? `Healed ${out.result.regained} Hit Point${out.result.regained === 1 ? '' : 's'}. Hit Points are now ${now} of ${max}.`
        : `Already at maximum Hit Points; the ${amount} healing is lost.`,
    );
  };

  const applyTemp = (offered: number, choice?: TempHpChoice) => {
    const next = grantTempHpToCharacter(character, offered, choice);
    if (!next) return;
    onChange(next);
    finish(`Temporary Hit Points are now ${effectiveTempHp(next)}.`);
  };

  const handleTemp = () => {
    if (amount === undefined) return;
    if (amount <= 0 && temp === 0) return;
    // Temp HP never stack: when there are some and the offer differs, ask which to keep (PHB 2024 "Temporary Hit Points").
    if (temp > 0 && amount !== temp) {
      setPendingTemp(amount);
      return;
    }
    applyTemp(amount);
  };

  const lifeText = dead
    ? 'Dead'
    : life === 'stable'
      ? 'Stable'
      : isBloodied(character)
        ? 'Bloodied'
        : '';

  return (
    <SheetDialog title="Hit Points" onClose={onClose}>
      <div className={styles.row}>
        {currentBreakdown && max !== undefined ? (
          <span className={styles.readout} data-testid="hp-sheet-readout">
            <CalculatedValue label="Current HP" breakdown={currentBreakdown} />
            <span className={styles.readoutMax}>
              /{' '}
              <CalculatedValue label="Max HP" breakdown={characterHitPointMaxBreakdown(character)} />
            </span>
          </span>
        ) : (
          <p className={styles.muted} data-testid="hp-sheet-no-max">
            Set a class or an HP max to track Hit Points. Damage and healing stay off until then.
          </p>
        )}
        <span className={styles.muted} data-testid="hp-sheet-temp">
          Temp HP {temp}
        </span>
        {lifeText && <span className={styles.muted}>{lifeText}</span>}
      </div>

      <DeathSavesCard character={character} onChange={onChange} />

      <label className={styles.amountLabel} htmlFor="hp-sheet-amount">
        Amount
      </label>
      <input
        id="hp-sheet-amount"
        ref={amountRef}
        className={styles.amount}
        type="number"
        min={0}
        inputMode="numeric"
        placeholder="0"
        value={amountRaw}
        disabled={disabled}
        onChange={(e) => {
          setAmountRaw(e.target.value);
          setPendingTemp(null);
        }}
      />
      <div className={styles.threeButtons}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnDamage}`}
          disabled={disabled || !hasAmount}
          onClick={handleDamage}
        >
          Damage
        </button>
        <button type="button" className={styles.btn} disabled={disabled || !hasAmount} onClick={handleHeal}>
          Heal
        </button>
        <button
          type="button"
          className={styles.btn}
          disabled={disabled || amount === undefined || (amount <= 0 && temp === 0)}
          onClick={handleTemp}
        >
          Temp HP
        </button>
      </div>

      {pendingTemp !== null && (
        <div className={styles.prompt} role="group" aria-label="Keep or replace Temporary Hit Points">
          <p className={styles.promptText}>
            You have {temp} Temp HP and are offered {pendingTemp}. Temp HP do not stack: keep what you have or
            replace it.
          </p>
          <div className={styles.threeButtons}>
            <button type="button" className={styles.btn} onClick={() => applyTemp(pendingTemp, 'keep')}>
              Keep {temp}
            </button>
            <button type="button" className={styles.btn} onClick={() => applyTemp(pendingTemp, 'replace')}>
              Replace with {pendingTemp}
            </button>
            <button type="button" className={styles.btn} onClick={() => setPendingTemp(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <p className={styles.status} role="status" aria-live="polite" data-testid="hp-sheet-status">
        {status}
      </p>

      {pendingCheck !== null && character.concentration && (
        <ConcentrationCheckPrompt
          character={character}
          damage={pendingCheck}
          onChange={onChange}
          onNotify={onNotify}
          onDone={(message) => {
            setPendingCheck(null);
            setStatus(message);
          }}
        />
      )}

      <div className={styles.footer}>
        <button type="button" className={styles.footerLink} onClick={onOpenCombat}>
          Damage type and modifiers (Combat)
        </button>
        <button type="button" className={styles.btn} onClick={onClose}>
          Done
        </button>
      </div>
    </SheetDialog>
  );
}
