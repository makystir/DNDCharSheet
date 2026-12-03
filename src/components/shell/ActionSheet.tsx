import { useState } from 'react';
import { BedDouble, Dices, History, Moon, Ticket, Undo2 } from 'lucide-react';
import { RollHistoryPanel } from '../shared/RollHistoryPanel';
import type { RollHistoryEntry } from '../shared/rollHistoryAdapter';
import { SheetDialog } from './SheetDialog';
import type { RestRequest } from './ShellRestHost';
import styles from './ShellSheet.module.css';

export interface ActionSheetProps {
  /** Newest-first roll log for the active character. */
  history: RollHistoryEntry[];
  onClearHistory: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onRollCheck: () => void;
  onRest: (kind: RestRequest) => void;
  onRedeem: () => void;
  /** Open on the roll log instead of the action list. */
  startOnHistory?: boolean;
  onClose: () => void;
}

/**
 * The one compact action sheet behind the vitals bar's Actions button (UX report P14, P25, P26): Roll a
 * check, Roll history, Rests, Undo and Redeem a code. It replaces the floating Roll button and the
 * floating Roll History dock, so the screen keeps only the bottom navigation and the slim vitals bar.
 */
export function ActionSheet({
  history,
  onClearHistory,
  canUndo,
  onUndo,
  onRollCheck,
  onRest,
  onRedeem,
  startOnHistory = false,
  onClose,
}: ActionSheetProps) {
  const [showHistory, setShowHistory] = useState(startOnHistory);
  // Run an action and close the sheet, so the dialog it opens (a roll, a rest) is the only thing on screen.
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <SheetDialog title="Actions" onClose={onClose}>
      <ul className={styles.actions}>
        <li>
          <button type="button" className={styles.action} onClick={run(onRollCheck)}>
            <Dices size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Roll a check
              <span className={styles.actionHint}>d20 with Advantage, Disadvantage and an optional DC</span>
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            className={styles.action}
            aria-expanded={showHistory}
            aria-controls="action-sheet-history"
            onClick={() => setShowHistory((v) => !v)}
          >
            <History size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Roll history ({history.length})
              <span className={styles.actionHint}>Your recent rolls, newest first</span>
            </span>
          </button>
          {showHistory && (
            <div id="action-sheet-history">
              <RollHistoryPanel history={history} onClear={onClearHistory} defaultExpanded />
            </div>
          )}
        </li>
        <li>
          <button type="button" className={styles.action} onClick={run(() => onRest('short'))}>
            <Moon size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Short rest
              <span className={styles.actionHint}>Spend Hit Dice and see what recovers</span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" className={styles.action} onClick={run(() => onRest('long'))}>
            <BedDouble size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Long rest
              <span className={styles.actionHint}>See what resets before you confirm</span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" className={styles.action} disabled={!canUndo} onClick={run(onUndo)}>
            <Undo2 size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Undo last change
              <span className={styles.actionHint}>{canUndo ? 'Reverts your most recent edit' : 'Nothing to undo yet'}</span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" className={styles.action} onClick={run(onRedeem)}>
            <Ticket size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Redeem a code from your DM
              <span className={styles.actionHint}>Item, handout or award code</span>
            </span>
          </button>
        </li>
      </ul>
      <div className={styles.footer}>
        <span />
        <button type="button" className={styles.btn} onClick={onClose}>
          Close
        </button>
      </div>
    </SheetDialog>
  );
}
