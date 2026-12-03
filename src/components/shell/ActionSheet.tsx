import { useEffect, useRef, useState } from 'react';
import { BedDouble, Dices, History, Moon, NotebookPen, Share2, Ticket, Undo2 } from 'lucide-react';
import type { Character } from '../../types/character';
import { MAX_PLAYER_NOTE_CHARS } from '../../logic/player-notes';
import { DiceModeChip } from '../shared/DiceModeChip';
import { RollHistoryPanel } from '../shared/RollHistoryPanel';
import { ShareLinkPanel } from '../shared/ShareLinkPanel';
import type { RollHistoryEntry } from '../shared/rollHistoryAdapter';
import { CheckRollList } from './CheckRollList';
import { SheetDialog } from './SheetDialog';
import type { RestRequest } from './ShellRestHost';
import styles from './ShellSheet.module.css';

export interface ActionSheetProps {
  /** The active character; its checks, saves and skills fill the Roll a check list. */
  character?: Character;
  /** Newest-first roll log for the active character. */
  history: RollHistoryEntry[];
  onClearHistory: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onRollCheck: () => void;
  onRest: (kind: RestRequest) => void;
  onRedeem: () => void;
  /** Save a quick note on the active character; returns true when it was saved (Notes card limits apply). */
  onAddNote?: (text: string) => boolean;
  /** Open with the Add a note field expanded. */
  startOnNote?: boolean;
  /** Open on the roll log instead of the action list. */
  startOnHistory?: boolean;
  /** Open with the Roll a check list expanded. */
  startOnChecks?: boolean;
  onClose: () => void;
}

/**
 * The one compact action sheet behind the vitals bar's Menu button (UX report P14, P25, P26): Roll a
 * check, Roll history, Rests, Undo and Redeem a code. It replaces the floating Roll button and the
 * floating Roll History dock, so the screen keeps only the bottom navigation and the slim vitals bar.
 */
export function ActionSheet({
  character,
  history,
  onClearHistory,
  canUndo,
  onUndo,
  onRollCheck,
  onRest,
  onRedeem,
  onAddNote,
  startOnNote = false,
  startOnHistory = false,
  startOnChecks = false,
  onClose,
}: ActionSheetProps) {
  const [showHistory, setShowHistory] = useState(startOnHistory);
  const [showChecks, setShowChecks] = useState(startOnChecks && character !== undefined);
  const [showShare, setShowShare] = useState(false);
  const [showNote, setShowNote] = useState(startOnNote && onAddNote !== undefined);
  const [noteDraft, setNoteDraft] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (showNote) noteRef.current?.focus();
  }, [showNote]);
  const saveNote = () => {
    if (onAddNote?.(noteDraft)) {
      setNoteDraft('');
      onClose();
    }
  };
  // Run an action and close the sheet, so the dialog it opens (a roll, a rest) is the only thing on screen.
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <SheetDialog title="Menu" onClose={onClose}>
      <ul className={styles.actions}>
        <li>
          {character ? (
            <button
              type="button"
              className={styles.action}
              aria-expanded={showChecks}
              aria-controls="action-sheet-checks"
              onClick={() => setShowChecks((v) => !v)}
            >
              <Dices size={20} aria-hidden="true" className={styles.actionIcon} />
              <span className={styles.actionText}>
                Roll a check
                <span className={styles.actionHint}>One tap for any ability check, save or skill</span>
              </span>
            </button>
          ) : null}
          {character && showChecks && (
            <div id="action-sheet-checks">
              <CheckRollList character={character} />
            </div>
          )}
          <button type="button" className={styles.action} onClick={run(onRollCheck)}>
            <Dices size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Custom d20 roll
              <span className={styles.actionHint}>Advantage, Disadvantage and an optional DC</span>
            </span>
          </button>
        </li>
        <li>
          <div className={styles.action}>
            <Dices size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              Dice mode
              <span className={styles.actionHint}>Let the app roll, or type the result of your own dice</span>
              <DiceModeChip />
            </span>
          </div>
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
        {character && onAddNote && (
          <li>
            <button
              type="button"
              className={styles.action}
              aria-expanded={showNote}
              aria-controls="action-sheet-note"
              onClick={() => setShowNote((v) => !v)}
            >
              <NotebookPen size={20} aria-hidden="true" className={styles.actionIcon} />
              <span className={styles.actionText}>
                Add a note
                <span className={styles.actionHint}>NPC name, clue or loot, saved with this character</span>
              </span>
            </button>
            {showNote && (
              <div id="action-sheet-note" className={styles.noteBox}>
                <textarea
                  ref={noteRef}
                  className={styles.noteInput}
                  rows={3}
                  maxLength={MAX_PLAYER_NOTE_CHARS}
                  value={noteDraft}
                  aria-label="Note text"
                  placeholder="NPC name, clue, loot..."
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
                <button type="button" className={styles.btn} disabled={noteDraft.trim() === ''} onClick={saveNote}>
                  Save note
                </button>
              </div>
            )}
          </li>
        )}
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
        {character && (
          <li>
            <button
              type="button"
              className={styles.action}
              aria-expanded={showShare}
              aria-controls="action-sheet-share"
              onClick={() => setShowShare((v) => !v)}
            >
              <Share2 size={20} aria-hidden="true" className={styles.actionIcon} />
              <span className={styles.actionText}>
                Share a read-only link
                <span className={styles.actionHint}>For your DM or a friend: a snapshot of this sheet</span>
              </span>
            </button>
            {showShare && (
              <div id="action-sheet-share">
                <ShareLinkPanel character={character} />
              </div>
            )}
          </li>
        )}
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
