import { useRef, useState } from 'react';
import type { Character } from '../../types/character';
import {
  characterHitPointMaxBreakdown,
  currentHpBreakdown,
  effectiveTempHp,
  hitPointMaxOf,
  isBloodied,
  lifeStatus,
} from '../../logic/hit-points-state';
import { CalculatedValue } from '../shared/CalculatedValue';
import { HpEditor } from '../shared/HpEditor';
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
 * A plain change closes the sheet and the Undo toast names it; Enter in the amount field applies Damage.
 */
export function HpSheet({ character, onChange, onNotify, onClose, onOpenCombat }: HpSheetProps) {
  const [amountRaw, setAmountRaw] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  const max = hitPointMaxOf(character);
  const temp = effectiveTempHp(character);
  const life = lifeStatus(character);
  const dead = life === 'dead';
  const disabled = max === undefined || dead;
  const amount = parseNumberInput(amountRaw, true);
  const hasAmount = amount !== undefined && amount > 0;
  const currentBreakdown = currentHpBreakdown(character);

  // Audit I-3 / owner decision D-2: a plain Damage, Heal or Temp HP change closes the sheet, because the Undo toast
  // already says what changed. It stays open when something needs the player: a Concentration check, the Keep or
  // Replace question (never applied yet, so never reaches here), death saves at 0 HP, or a dead character.
  const finish = (needsPlayer = false) => {
    if (!needsPlayer) {
      onClose();
      return;
    }
    setAmountRaw('');
    amountRef.current?.focus();
  };
  const inDeathState = (c: Character) => lifeStatus(c) !== 'healthy' && lifeStatus(c) !== 'bloodied';

  const lifeText = dead
    ? 'Dead'
    : life === 'stable'
      ? 'Stable'
      : isBloodied(character)
        ? 'Bloodied'
        : '';

  return (
    <SheetDialog title="Hit Points" onClose={onClose}>
      <HpEditor character={character} onChange={onChange} onNotify={onNotify}>
        {(editor) => {
          // Damage here is untyped with no modifiers; the typed and modified options stay on the Combat page.
          const applyPlainDamage = () => {
            if (disabled || !hasAmount) return;
            const out = editor.applyDamage(
              { amount, flat: 0, resistance: false, vulnerability: false, immune: false, crit: false },
              { absorbedCountsAsDamage: true },
            );
            if (out) finish(out.checkNeeded || inDeathState(out.character));
          };
          return (
          <>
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
                editor.cancelPendingTemp();
              }}
              onKeyDown={(e) => {
                // Enter applies Damage, the usual first action at the table.
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyPlainDamage();
                }
              }}
            />
            <div className={styles.threeButtons}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnDamage}`}
                disabled={disabled || !hasAmount}
                onClick={applyPlainDamage}
              >
                Damage
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={disabled || !hasAmount}
                onClick={() => {
                  if (hasAmount && editor.heal(amount)) finish();
                }}
              >
                Heal
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={disabled || amount === undefined || (amount <= 0 && temp === 0)}
                onClick={() => {
                  if (amount !== undefined && editor.grantTemp(amount) === 'applied') finish(inDeathState(character));
                }}
              >
                Temp HP
              </button>
            </div>

            {editor.pendingTemp !== null && (
              <div className={styles.prompt} role="group" aria-label="Keep or replace Temporary Hit Points">
                <p className={styles.promptText}>
                  You have {temp} Temp HP and are offered {editor.pendingTemp}. Temp HP do not stack: keep what
                  you have or replace it.
                </p>
                <div className={styles.threeButtons}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => editor.grantTemp(editor.pendingTemp ?? 0, 'keep') === 'applied' && finish(inDeathState(character))}
                  >
                    Keep {temp}
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => editor.grantTemp(editor.pendingTemp ?? 0, 'replace') === 'applied' && finish(inDeathState(character))}
                  >
                    Replace with {editor.pendingTemp}
                  </button>
                  <button type="button" className={styles.btn} onClick={editor.cancelPendingTemp}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <p className={styles.status} role="status" aria-live="polite" data-testid="hp-sheet-status">
              {editor.latestStatus}
            </p>

            {editor.concentrationPrompt}
          </>
          );
        }}
      </HpEditor>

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