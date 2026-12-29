import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { BONUS_DIE_SIDES, BONUS_DIE_SOURCES, bonusDieText } from '../../logic/bonus-dice';
import { useBonusDice } from '../shared/bonusDiceContext';
import styles from './BonusDieRow.module.css';
/**
 * A manual row of bonus-die chips for the next d20 roll (improvement program A2). Pick a source (Bless,
 * Guidance, Bardic Inspiration or any text), then tap +1d4 to +1d12. The die is rolled and added with the
 * next d20 roll, shows in that roll's breakdown and in the roll log, and is then cleared. The app does not
 * track duration, uses or targets: this is a convenience for dice the table already adds by hand.
 * Sources: PHB 2024 Bless (L11439), Guidance (L13773), Bardic Inspiration (L2735).
 */
export function BonusDieRow() {
  const { pending, add, remove } = useBonusDice();
  const [source, setSource] = useState('');
  const listId = useId();
  return (
    <div className={styles.row} data-testid="bonus-die-row">
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Source</span>
        <input
          className={styles.input}
          type="text"
          list={listId}
          value={source}
          maxLength={30}
          placeholder="Bless, Guidance, Bardic Inspiration"
          aria-label="Bonus die source"
          onChange={(e) => setSource(e.target.value)}
        />
        <datalist id={listId}>
          {BONUS_DIE_SOURCES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
      <div className={styles.chips} role="group" aria-label="Add a bonus die to the next roll">
        {BONUS_DIE_SIDES.map((sides) => (
          <button key={sides} type="button" className={styles.chip} onClick={() => add(sides, source)}>
            +1d{sides}
          </button>
        ))}
      </div>
      {pending.length > 0 ? (
        <ul className={styles.pending} aria-label="Bonus dice waiting for the next roll">
          {pending.map((die) => (
            <li key={die.id}>
              <button
                type="button"
                className={styles.pendingChip}
                aria-label={`Remove ${bonusDieText(die)}`}
                onClick={() => remove(die.id)}
              >
                {bonusDieText(die)}
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.hint}>No bonus die waiting. It is rolled and added to your next d20 roll, then cleared.</p>
      )}
    </div>
  );
}