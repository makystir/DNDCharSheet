import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { Character } from '../../types/character';
import { DAMAGE_TYPES } from '../../data/damage-types';
import {
  applyDamageToCharacter,
  damagePreviewBreakdowns,
  effectiveHp,
  hpStateOf,
  hitPointMaxOf,
  knockOut,
  lifeStatus,
  type DamageRequest,
} from '../../logic/hit-points-state';
import { allResistances } from '../../logic/resistance-picks';
import { resolveHitPointRuleTooltip } from '../../logic/tooltip-content';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { parseNumberInput } from '../pages/sheet-helpers';
import type { HpEditorApi } from '../shared/HpEditor';
import styles from './HitPoints.module.css';

export interface TakeDamagePanelProps {
  character: Character;
  onChange: (next: Character) => void;
  /** The shared HP editor (shared/HpEditor): applying damage, its status line and the Concentration check. */
  editor: HpEditorApi;
  /**
   * The one Amount field of the Hit Points card (damage, healing and Temp HP all read it, like the shell's
   * HP sheet). The card owns the value so Heal and Temp HP use the same number.
   */
  amountRaw: string;
  onAmountChange: (raw: string) => void;
  amountRef: RefObject<HTMLInputElement | null>;
  /** The Heal and Temp HP buttons, rendered beside Damage so the three sit in one row. */
  siblingButtons?: ReactNode;
}

/**
 * Take Damage section of the Combat page's Hit Points card (Stage A5a; folded
 * into the HP card in the Combat declutter). The amount and Apply button are
 * always in view; the damage type, flat adjustment and this-hit-only modifiers
 * sit under a "Damage options" disclosure that names what is switched on.
 *
 * Presentation parity: PWACharSheet components/combat/TakeDamagePanel.tsx: a
 * collapsible Card with a defence-tinted body, labelled number inputs, a
 * computed result row (Net Wounds there; the preview here) with a breakdown
 * tooltip, a "would drop to 0" warning, and one Apply button that resets the
 * inputs. Deviations: the WFRP hit-location, Armour Points, Toughness Bonus,
 * Critical Wound and shield flows do not exist in D&D, so the inputs are the
 * 2024 damage pipeline (amount, type label, flat adjustment, per-instance
 * Resistance / Vulnerability / Immunity, Critical Hit) and the preview shows
 * Temp HP absorbed / HP lost / remainder vs HP maximum / death-save failures.
 *
 * No rule is computed here: the preview and the applied change both come from
 * applyDamageToCharacter (logic/hit-points-state.ts).
 */
export function TakeDamagePanel({
  character,
  onChange,
  editor,
  amountRaw,
  onAmountChange,
  amountRef,
  siblingButtons,
}: TakeDamagePanelProps) {
  const [flatRaw, setFlatRaw] = useState('');
  const [damageType, setDamageType] = useState('');
  // null = follow the species: Resistance is pre-ticked when the chosen damage type is one the
  // species resists (PHB 2024 pp.186-197); ticking or unticking it overrides that for this hit.
  const [resistanceOverride, setResistanceOverride] = useState<boolean | null>(null);
  const [vulnerability, setVulnerability] = useState(false);
  const [immune, setImmune] = useState(false);
  const [crit, setCrit] = useState(false);
  // D4: default OFF, so damage absorbed by Temp HP still counts as damage taken.
  const [absorbedIsNoDamage, setAbsorbedIsNoDamage] = useState(false);
  const [confirmKnockOut, setConfirmKnockOut] = useState(false);
  // Bumped after Apply so focus returns to the amount input once it re-renders.
  const [focusTick, setFocusTick] = useState(0);
  const statusRef = useRef<HTMLDivElement>(null);

  // Focus returns after Apply, and after a Concentration check is answered or dismissed.
  const focusKey = focusTick + editor.checkDoneTick;
  useEffect(() => {
    if (focusKey === 0) return;
    // Fall back to the status line when the input is now disabled (the hit killed the character).
    const input = amountRef.current;
    (input && !input.disabled ? input : statusRef.current)?.focus();
  }, [focusKey, amountRef]);

  const max = hitPointMaxOf(character);
  const hp = effectiveHp(character);
  const dead = lifeStatus(character) === 'dead';
  const disabled = max === undefined || dead;

  const speciesResistance = allResistances(character).find((r) => r.type === damageType);
  const resistance = resistanceOverride ?? speciesResistance !== undefined;
  const amount = parseNumberInput(amountRaw, true) ?? 0;
  const flat = parseNumberInput(flatRaw, false) ?? 0;
  const request: DamageRequest = {
    amount,
    flat,
    resistance,
    vulnerability,
    immune,
    crit,
  };
  const outcome = applyDamageToCharacter(character, request, {
    absorbedCountsAsDamage: !absorbedIsNoDamage,
  });
  const result = outcome?.result ?? null;
  const showPreview = result !== null && amount > 0;
  const massiveTip = resolveHitPointRuleTooltip('massive-damage');
  const before = hpStateOf(character);
  const previewBreakdowns = showPreview && result && before ? damagePreviewBreakdowns(before, request, result) : null;

  const reset = () => {
    onAmountChange('');
    setFlatRaw('');
    setDamageType('');
    setResistanceOverride(null);
    setVulnerability(false);
    setImmune(false);
    setCrit(false);
  };

  const handleApply = () => {
    if (!outcome || amount <= 0) return;
    const applied = editor.applyDamage(request, {
      absorbedCountsAsDamage: !absorbedIsNoDamage,
      typeLabel: damageType,
    });
    if (!applied) return;
    reset();
    // With a check pending, the prompt takes focus instead of the amount input.
    if (!applied.checkNeeded) setFocusTick((n) => n + 1);
  };

  // What is switched on under "Damage options", so a folded panel still says so.
  const activeOptions = [
    damageType || null,
    flat !== 0 ? `${flat > 0 ? '+' : ''}${flat} flat` : null,
    resistance ? 'Resistance' : null,
    vulnerability ? 'Vulnerability' : null,
    immune ? 'Immunity' : null,
    crit ? 'Critical Hit' : null,
    absorbedIsNoDamage ? 'Temp HP absorbs as no damage' : null,
  ].filter((x): x is string => x !== null);

  return (
    <section className={styles.subsection} aria-labelledby="take-damage-heading">
      <h4 id="take-damage-heading" className={styles.subheading}>
        Change Hit Points
      </h4>
      {max === undefined && !dead && (
        <p className={styles.notice}>Set a class or an HP max to apply damage.</p>
      )}
      {dead && <p className={styles.notice}>This character is dead. Damage changes nothing.</p>}

      {/* One amount and three buttons, like the HP sheet in the vitals bar. */}
      <div className={styles.quickDamage}>
        <label className={styles.formLabel} htmlFor="hp-amount">
          Amount
        </label>
        <input
          id="hp-amount"
          ref={amountRef}
          className={styles.numberInput}
          type="number"
          min={0}
          inputMode="numeric"
          value={amountRaw}
          placeholder="0"
          disabled={disabled}
          onChange={(e) => {
            onAmountChange(e.target.value);
            editor.cancelPendingTemp();
          }}
        />
        <button
          type="button"
          className={showPreview ? styles.applyBtn : styles.applyBtnDisabled}
          disabled={!showPreview}
          title={showPreview && result ? `Apply ${result.damageDealt} damage after modifiers` : undefined}
          onClick={handleApply}
        >
          Damage
        </button>
        {siblingButtons}
      </div>

      <details className={styles.options}>
        <summary className={styles.optionsSummary}>
          Damage options{activeOptions.length > 0 ? `: ${activeOptions.join(', ')}` : ''}
        </summary>
        <div className={styles.formRow}>
          <label className={styles.formLabel} htmlFor="damage-type">
            Type
          </label>
          <select
            id="damage-type"
            className={styles.select}
            value={damageType}
            disabled={disabled}
            aria-label="Damage type"
            onChange={(e) => setDamageType(e.target.value)}
          >
            <option value="">Untyped</option>
            {DAMAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <label className={styles.formLabel} htmlFor="damage-flat">
            Flat adjustment
          </label>
          <input
            id="damage-flat"
            className={styles.numberInput}
            type="number"
            // Signed: the iOS numeric pad has no minus sign, so ask for the full keyboard (UX report P33).
            inputMode="text"
            value={flatRaw}
            placeholder="0"
            disabled={disabled}
            aria-label="Flat damage adjustment"
            onChange={(e) => setFlatRaw(e.target.value)}
          />
        </div>

        <div className={styles.toggleRow} role="group" aria-label="Damage modifiers (this hit only)">
          <label className={styles.toggleChip}>
            <input
              type="checkbox"
              checked={resistance}
              disabled={disabled}
              onChange={(e) => setResistanceOverride(e.target.checked)}
            />
            <span>
              Resistance
              {speciesResistance && resistanceOverride === null ? ` (${speciesResistance.speciesName}: ${speciesResistance.traitName})` : ''}
            </span>
          </label>
          <label className={styles.toggleChip}>
            <input
              type="checkbox"
              checked={vulnerability}
              disabled={disabled}
              onChange={(e) => setVulnerability(e.target.checked)}
            />
            <span>Vulnerability</span>
          </label>
          <label className={styles.toggleChip}>
            <input
              type="checkbox"
              checked={immune}
              disabled={disabled}
              onChange={(e) => setImmune(e.target.checked)}
            />
            <span>Immunity</span>
          </label>
          <label className={styles.toggleChip}>
            <input
              type="checkbox"
              checked={crit}
              disabled={disabled}
              onChange={(e) => setCrit(e.target.checked)}
            />
            <span>Critical Hit</span>
          </label>
        </div>

        <label className={styles.toggleChipWide}>
          <input
            type="checkbox"
            checked={absorbedIsNoDamage}
            disabled={disabled}
            onChange={(e) => setAbsorbedIsNoDamage(e.target.checked)}
          />
          <span>
            Treat damage absorbed by Temp HP as no damage
            <span className={styles.hint}>
              {' '}
              The PHB does not say. Off: absorbed damage still counts as damage taken, so a creature at
              0 HP gains a death-save failure.
            </span>
          </span>
        </label>

        {/* PHB 2024 "Knocking Out a Creature" (L1159-1162, L21277-21280): an
            attacker whose melee attack would drop a creature to 0 HP can leave it
            at 1 HP and Unconscious instead. */}
        <button
          type="button"
          className={styles.ghostBtn}
          disabled={knockOut(character) === null}
          aria-describedby="knock-out-help"
          onClick={() => setConfirmKnockOut(true)}
        >
          Knock out
        </button>
        {/* UX report P37: the rule sentence was a title attribute only, which touch users never see. */}
        <p id="knock-out-help" className={styles.hint}>
          A melee attack that would reduce a creature to 0 HP can leave it at 1 HP and Unconscious
          instead.
        </p>
      </details>

      {showPreview && result && (
        <div className={styles.preview} data-testid="damage-preview">
          <span className={styles.hint}>If this amount is damage:</span>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>Damage after modifiers</span>
            <span className={styles.previewValue} data-testid="preview-damage">
              <CalculatedValue label="Damage after modifiers" breakdown={result.breakdown} />
            </span>
          </div>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>Temp HP absorbed</span>
            <span className={styles.previewValue} data-testid="preview-temp">
              {previewBreakdowns ? (
                <CalculatedValue label="Temp HP absorbed" breakdown={previewBreakdowns.tempAbsorbed} />
              ) : (
                result.tempAbsorbed
              )}
            </span>
          </div>
          <div className={styles.previewRow}>
            <span className={styles.previewLabel}>HP lost</span>
            <span className={styles.previewValue} data-testid="preview-hp-lost">
              {previewBreakdowns ? (
                <CalculatedValue label="HP lost" breakdown={previewBreakdowns.hpLost} />
              ) : (
                result.hpLost
              )}
            </span>
          </div>
          {(result.atZero || result.instantDeath) && hp !== 0 && (
            <div className={styles.previewRow}>
              <span className={styles.previewLabel}>
                {massiveTip ? <ContentTooltip content={massiveTip}>Remainder vs HP maximum</ContentTooltip> : 'Remainder vs HP maximum'}
              </span>
              <span className={styles.previewValue} data-testid="preview-remainder">
                {previewBreakdowns ? (
                  <CalculatedValue label="Remainder after dropping to 0 HP" breakdown={previewBreakdowns.remainder} />
                ) : (
                  result.remainder
                )}{' '}
                vs {max}
              </span>
            </div>
          )}
          {hp === 0 && (
            <div className={styles.previewRow}>
              <span className={styles.previewLabel}>Death-save failures added</span>
              <span className={styles.previewValue} data-testid="preview-failures">
                {previewBreakdowns ? (
                  <CalculatedValue label="Death-save failures added" breakdown={previewBreakdowns.failuresAdded} />
                ) : (
                  result.failuresAdded
                )}
              </span>
            </div>
          )}
          {result.instantDeath ? (
            <div className={styles.warning} role="status" data-testid="preview-warning">
              Massive Damage: this would kill the character outright.
            </div>
          ) : result.next.dead ? (
            <div className={styles.warning} role="status" data-testid="preview-warning">
              This would be a third death-save failure: the character would die.
            </div>
          ) : result.atZero && hp !== 0 ? (
            <div className={styles.warning} role="status" data-testid="preview-warning">
              Would drop to 0 HP.
            </div>
          ) : null}
        </div>
      )}

      <div
        ref={statusRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className={styles.liveRegion}
        data-testid="damage-status"
      >
        {editor.damageStatus}
      </div>
      {confirmKnockOut && (
        <ConfirmDialog
          message="Knock out the character? Hit Points become 1 and the Unconscious condition is added (ends after a Short Rest)."
          confirmLabel="Knock out"
          onConfirm={() => {
            setConfirmKnockOut(false);
            const next = knockOut(character);
            if (next) onChange(next);
          }}
          onCancel={() => setConfirmKnockOut(false)}
        />
      )}
      {editor.concentrationPrompt}
    </section>
  );
}
