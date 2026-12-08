import { getFeat } from '../../data/feats';
import { originFeatHasPicks, versatileFeatAllowed, versatileFeatOptions } from '../../logic/origin-feats';
import styles from './CreationWizard.module.css';

export interface VersatileFeatPickerProps {
  /** The chosen Origin feat id, or '' when none is chosen. */
  value: string;
  onChange: (featId: string) => void;
  /** The background's Origin feat, which Versatile may not repeat unless the feat is Repeatable. */
  backgroundFeatId?: string;
  backgroundName?: string;
}

/**
 * Human Versatile: an Origin feat of the player's choice (PHB 2024 "Human", L8252). Only a
 * Repeatable feat can be taken twice (PHB 2024 "Parts of a Feat", L8364), so the background's
 * own feat is disabled unless it is Repeatable. Shared by the wizard's Species step and the
 * sheet's Personal Details; the feat's own picks use OriginFeatChoices.
 */
export function VersatileFeatPicker({ value, onChange, backgroundFeatId, backgroundName }: VersatileFeatPickerProps) {
  return (
    <>
      <div className={styles.speciesChoiceRow}>
        <label className={styles.speciesChoiceLabel} htmlFor="wiz-species-versatileFeat">
          Versatile (Origin feat)
        </label>
        <select
          id="wiz-species-versatileFeat"
          className={`${styles.selectSmall} ${styles.speciesChoiceSelect}`}
          value={value}
          aria-label="Versatile Origin feat"
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">choose…</option>
          {versatileFeatOptions().map((f) => {
            const allowed = versatileFeatAllowed(f.id, backgroundFeatId);
            return (
              <option key={f.id} value={f.id} disabled={!allowed && value !== f.id}>
                {f.name}
                {!allowed ? `  (your ${backgroundName} background already gives it)` : ''}
              </option>
            );
          })}
        </select>
        <span className={styles.hint}>Human Versatile: Skilled is recommended.</span>
      </div>
      {value !== '' && !originFeatHasPicks(value) && (
        <p className={styles.hint} data-testid="versatile-feat-effect">
          {getFeat(value)?.effect}
        </p>
      )}
    </>
  );
}
