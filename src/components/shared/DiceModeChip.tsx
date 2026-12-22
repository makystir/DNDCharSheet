import { useDiceEntryMode } from '../../hooks/useDiceEntryMode';
import styles from './DiceModeChip.module.css';

/**
 * One two-state switch for the dice-entry preference: "App rolls" (the app rolls the d20) or "I roll dice"
 * (you type the result from a physical die). Bound to hooks/useDiceEntryMode, the same app-wide preference
 * Settings edits and every roll prompt reads, so flipping it here changes it everywhere. A per-device UI
 * preference, not a game rule. Mounted in the roll prompts and in the Quick tools sheet (player UX report O02).
 */
export function DiceModeChip() {
  const { mode, setMode } = useDiceEntryMode();
  return (
    <span className={styles.chips} role="group" aria-label="Dice mode">
      <button type="button" className={styles.chip} aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
        App rolls
      </button>
      <button type="button" className={styles.chip} aria-pressed={mode === 'manual'} onClick={() => setMode('manual')}>
        I roll dice
      </button>
    </span>
  );
}
