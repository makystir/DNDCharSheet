import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import type { Character } from '../../types/character';
import {
  currentHpBreakdown,
  effectiveTempHp,
  hitPointMaxOf,
  isBloodied,
  lifeStatus,
  characterHitPointMaxBreakdown,
  effectiveHp,
  type TempHpChoice,
} from '../../logic/hit-points-state';
import { resolveHitPointRuleTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { HpEditor, type HpEditorApi } from '../shared/HpEditor';
import { ProgressBar, type ProgressBarLevel } from '../shared/ProgressBar';
import { parseNumberInput } from '../pages/sheet-helpers';
import { DeathSavesCard } from './DeathSavesCard';
import { TakeDamagePanel } from './TakeDamagePanel';
import styles from './HitPoints.module.css';

export interface HitPointsCardProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Optional app-level Toast sink (Concentration results after damage). */
  onNotify?: (message: string) => void;
}

/** Severity of the HP bar, from the logic-derived life status. */
function barLevel(status: ReturnType<typeof lifeStatus>, bloodied: boolean): ProgressBarLevel {
  if (status === 'dead' || status === 'making-death-saves' || status === 'stable') return 'down';
  return bloodied ? 'bloodied' : 'healthy';
}

/**
 * HP card for the Combat tab (Stage A5a): bar, current / max as
 * CalculatedValues, Bloodied / Stable / Dead chips with rule tooltips, the Temp
 * HP readout, and the Heal and Temp HP grant controls.
 *
 * Presentation parity: PWACharSheet CombatDashboard's wounds section (wound
 * count over a coloured progress bar) and CombatDashboardCompact (heart +
 * current / max). Deviations: the PWA tracks Wounds; D&D tracks Hit Points with
 * Temp HP, so the card also hosts Heal and Temp HP (the PWA has no healing
 * control on the dashboard). Every rule lives in logic/hit-points-state.ts.
 *
 * Combat declutter: everything about this character's Hit Points is in this one
 * card. Death Saves appear in it only at 0 HP (healing and damage still apply
 * there, so they stay available), then Take damage, then Heal and Temp HP.
 *
 * D1: the edits (damage, heal, Temp HP keep-or-replace, the Concentration check)
 * are made by the shared HpEditor, the same one the shell's HP sheet uses; this
 * card only lays out the controls, with the Damage options disclosure in
 * TakeDamagePanel.
 */
export function HitPointsCard({ character, onChange, onNotify }: HitPointsCardProps) {
  // One amount for Damage, Heal and Temp HP, like the HP sheet in the vitals bar.
  const [amountRaw, setAmountRaw] = useState('');
  // After Heal / Temp HP the buttons disable themselves, so focus returns to the amount input once it has
  // re-rendered.
  const [focusTick, setFocusTick] = useState(0);
  const amountRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusTick === 0) return;
    const input = amountRef.current;
    (input && !input.disabled ? input : statusRef.current)?.focus();
  }, [focusTick]);

  const requestFocus = () => setFocusTick((n) => n + 1);

  const max = hitPointMaxOf(character);
  const hp = effectiveHp(character);
  const temp = effectiveTempHp(character);
  const life = lifeStatus(character);
  const bloodied = isBloodied(character);
  const dead = life === 'dead';
  const noMax = max === undefined;
  // Healing and Temp HP need a maximum and a living character.
  const controlsDisabled = noMax || dead;

  const currentBreakdown = currentHpBreakdown(character);
  const bloodiedTip = resolveHitPointRuleTooltip('bloodied');
  const stableTip = resolveHitPointRuleTooltip('stable');
  const tempTip = resolveHitPointRuleTooltip('temp-hp');

  const amount = parseNumberInput(amountRaw, true);

  const handleHeal = (editor: HpEditorApi) => {
    if (amount === undefined || !editor.heal(amount)) return;
    setAmountRaw('');
    requestFocus();
  };

  const applyTemp = (editor: HpEditorApi, offered: number, choice?: TempHpChoice) => {
    if (editor.grantTemp(offered, choice) !== 'applied') return;
    setAmountRaw('');
    requestFocus();
  };

  return (
    <Card>
      <SectionHeader icon={Heart} title="Hit Points" />

      {noMax && !dead && (
        <p className={styles.notice} data-testid="hp-no-max">
          Set a class or an HP max to track Hit Points. Damage and healing stay off until then.
        </p>
      )}

      {/* Line 1: the readout and status chips. */}
      <div className={styles.topLine}>
        {currentBreakdown && max !== undefined && (
          <span className={styles.readout} data-testid="hp-readout">
            <span className={styles.current}>
              <CalculatedValue label="Current HP" breakdown={currentBreakdown} />
            </span>
            <span className={styles.slash} aria-hidden="true">
              /
            </span>
            <span className={styles.max}>
              <CalculatedValue label="Max HP" breakdown={characterHitPointMaxBreakdown(character)} />
            </span>
            <span className={styles.unit}>HP</span>
          </span>
        )}
        <span className={styles.chips}>
          {bloodied && bloodiedTip && (
            <span className={styles.chipBloodied} data-testid="chip-bloodied">
              <ContentTooltip content={bloodiedTip}>Bloodied</ContentTooltip>
            </span>
          )}
          {life === 'stable' && stableTip && (
            <span className={styles.chipStable} data-testid="chip-stable">
              <ContentTooltip content={stableTip}>Stable</ContentTooltip>
            </span>
          )}
          {dead && (
            <span className={styles.chipDead} data-testid="chip-dead">
              Dead
            </span>
          )}
        </span>
        <span className={styles.tempReadout} data-testid="temp-hp-readout">
          {tempTip ? <ContentTooltip content={tempTip} ariaLabel="About Temp HP">
              Temp HP
            </ContentTooltip> : 'Temp HP'}
          <span className={styles.tempValue} data-testid="temp-hp-value">
            {temp}
          </span>
        </span>
      </div>

      {currentBreakdown && max !== undefined && (
        <ProgressBar
          current={hp ?? 0}
          max={Math.max(0, max)}
          level={barLevel(life, bloodied)}
          label={`Hit Points ${hp ?? 0} of ${max}`}
          ariaLabel="Hit Points"
        />
      )}

      <DeathSavesCard character={character} onChange={onChange} />

      <HpEditor character={character} onChange={onChange} onNotify={onNotify}>
        {(editor) => (
          <>
            <TakeDamagePanel
              character={character}
              onChange={onChange}
              editor={editor}
              amountRaw={amountRaw}
              onAmountChange={setAmountRaw}
              amountRef={amountRef}
              siblingButtons={
                <>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    disabled={controlsDisabled || amount === undefined || amount <= 0}
                    onClick={() => handleHeal(editor)}
                  >
                    Heal
                  </button>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    disabled={controlsDisabled || amount === undefined || (amount <= 0 && temp === 0)}
                    onClick={() => amount !== undefined && applyTemp(editor, amount)}
                  >
                    Temp HP
                  </button>
                </>
              }
            />

            <div>
              {editor.pendingTemp !== null && (
                <div className={styles.prompt} role="group" aria-label="Keep or replace Temporary Hit Points">
                  <span className={styles.promptText}>
                    You have {temp} Temp HP and are offered {editor.pendingTemp}. Temp HP do not stack: keep what
                    you have or replace it.
                  </span>
                  <div className={styles.promptActions}>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => applyTemp(editor, editor.pendingTemp ?? 0, 'keep')}
                    >
                      Keep {temp}
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => applyTemp(editor, editor.pendingTemp ?? 0, 'replace')}
                    >
                      Replace with {editor.pendingTemp}
                    </button>
                    <button type="button" className={styles.ghostBtn} onClick={editor.cancelPendingTemp}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div
                ref={statusRef}
                tabIndex={-1}
                role="status"
                aria-live="polite"
                className={styles.liveRegion}
                data-testid="hp-status"
              >
                {editor.healStatus}
              </div>
            </div>
          </>
        )}
      </HpEditor>
    </Card>
  );
}
