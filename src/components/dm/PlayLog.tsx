/**
 * The optional session log of the Play page: scene changes, cards opened and table rolls, one short line each with the
 * time. It records only while the toggle in the page header is on. Add log to session note appends the lines to the
 * latest session note without replacing its text; Clear empties the log. Text is rendered as text only.
 * The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import type { DmPlayLogEntry } from '../../types/dm';
import { logAsLines } from '../../logic/dm-play';
import dmStyles from './dm.module.css';
import styles from './play.module.css';
interface PlayLogProps {
  log: readonly DmPlayLogEntry[];
  logOn: boolean;
  onClear: () => void;
  onAddToSession: () => void;
}
export function PlayLog({ log, logOn, onClear, onAddToSession }: PlayLogProps) {
  const lines = logAsLines(log);
  return (
    <section className={styles.stackTight} aria-label="Session log" data-testid="play-log">
      <div className={styles.panelHead}>
        <h3 className={styles.groupTitle}>Session log {logOn ? '(recording)' : '(off)'}</h3>
        <div className={dmStyles.row}>
          <button type="button" className={dmStyles.btn} onClick={onAddToSession} disabled={log.length === 0}>
            Add log to session note
          </button>
          <button type="button" className={dmStyles.btn} onClick={onClear} disabled={log.length === 0}>
            Clear
          </button>
        </div>
      </div>
      {lines.length === 0 ? (
        <p className={styles.empty}>Nothing logged yet.</p>
      ) : (
        <ol className={styles.logList}>
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
