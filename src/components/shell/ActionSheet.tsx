import { useEffect, useRef, useState } from 'react';
import {
  BedDouble,
  Dices,
  EllipsisVertical,
  History,
  Moon,
  NotebookPen,
  Plus,
  CircleHelp,
  PawPrint,
  Share2,
  Ticket,
  Undo2,
} from 'lucide-react';
import type { Character } from '../../types/character';
import { MAX_PLAYER_NOTE_CHARS } from '../../logic/player-notes';
import { DATA_BACKUP_TITLE } from '../../logic/data-backup';
import { ADD_COMPANION_TEXT } from '../../logic/companion-presence';
import { Button } from '../shared/Button';
import { DiceModeChip } from '../shared/DiceModeChip';
import { RollHistoryPanel } from '../shared/RollHistoryPanel';
import type { RollHistoryEntry } from '../shared/rollHistoryAdapter';
import { useBonusDice } from '../shared/bonusDiceContext';
import { BonusDieRow } from './BonusDieRow';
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
  /** Open Settings at the Data & Backup card (the one place to share a link or save a copy). */
  onOpenDataBackup?: () => void;
  /** Open the Companions page, where a companion, mount or hireling is added. */
  onAddCompanion?: () => void;
  /** Open the Start here (Help) sheet. */
  onOpenHelp?: () => void;
  /** Open with the Add a note field expanded. */
  startOnNote?: boolean;
  /** Open on the roll log instead of the action list. */
  startOnHistory?: boolean;
  /** Open with the Roll a check list expanded. */
  startOnChecks?: boolean;
  onClose: () => void;
}
/**
 * The Quick tools sheet behind the vitals bar's tools button (UX report P14, P25, P26). Five rows: Roll a
 * check, Add a note, Short rest, Long rest, Undo and More (audit I-10 moved Add a note out of More). More holds the rarer actions: Roll history,
 * Redeem a code, Share and Add a companion, mount or hireling. Share opens Data & Backup, the single place to
 * copy a link for the DM or save a backup. It replaces the floating Roll button and the floating Roll
 * History dock, so the screen keeps only the navigation and the slim vitals bar.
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
  onOpenDataBackup,
  onAddCompanion,
  onOpenHelp,
  startOnNote = false,
  startOnHistory = false,
  startOnChecks = false,
  onClose,
}: ActionSheetProps) {
  const [showHistory, setShowHistory] = useState(startOnHistory);
  const [showChecks, setShowChecks] = useState(startOnChecks && character !== undefined);
  const bonusDice = useBonusDice();
  const [showBonus, setShowBonus] = useState(bonusDice.pending.length > 0);
  const [showNote, setShowNote] = useState(startOnNote && onAddNote !== undefined);
  const [showMore, setShowMore] = useState(startOnHistory);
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
    <SheetDialog title="Quick tools" onClose={onClose}>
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
          ) : (
            <button type="button" className={styles.action} onClick={run(onRollCheck)}>
              <Dices size={20} aria-hidden="true" className={styles.actionIcon} />
              <span className={styles.actionText}>
                Roll a check
                <span className={styles.actionHint}>Advantage, Disadvantage and an optional DC</span>
              </span>
            </button>
          )}
          {character && showChecks && (
            <div id="action-sheet-checks" className={styles.noteBox}>
              <CheckRollList character={character} />
              <Button variant="secondary" onClick={run(onRollCheck)}>
                Custom d20 roll (Advantage, Disadvantage, DC)
              </Button>
              <span className={styles.actionHint}>Roll in the app or type your own dice</span>
              <DiceModeChip />
            </div>
          )}
        </li>
        {character && (
          <li>
            <button
              type="button"
              className={styles.action}
              aria-expanded={showBonus}
              aria-controls="action-sheet-bonus"
              onClick={() => setShowBonus((v) => !v)}
            >
              <Plus size={20} aria-hidden="true" className={styles.actionIcon} />
              <span className={styles.actionText}>
                Bonus die
                <span className={styles.actionHint}>
                  {bonusDice.pending.length > 0
                    ? `${bonusDice.pending.length} waiting for your next roll`
                    : 'Bless, Guidance, Bardic Inspiration: add a die to your next roll'}
                </span>
              </span>
            </button>
            {showBonus && (
              <div id="action-sheet-bonus" className={styles.noteBox}>
                <BonusDieRow />
              </div>
            )}
          </li>
        )}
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
                  <span className={styles.actionHint}>Jot a note</span>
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
                  <Button variant="primary" disabled={noteDraft.trim() === ''} onClick={saveNote}>
                    Save note
                  </Button>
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
          <button
            type="button"
            className={styles.action}
            aria-expanded={showMore}
            aria-controls="action-sheet-more"
            onClick={() => setShowMore((v) => !v)}
          >
            <EllipsisVertical size={20} aria-hidden="true" className={styles.actionIcon} />
            <span className={styles.actionText}>
              More
              <span className={styles.actionHint}>History, notes, codes, sharing</span>
            </span>
          </button>
          {showMore && (
            <ul id="action-sheet-more" className={styles.actions}>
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
                <button type="button" className={styles.action} onClick={run(onRedeem)}>
                  <Ticket size={20} aria-hidden="true" className={styles.actionIcon} />
                  <span className={styles.actionText}>
                    Redeem a code from your DM
                    <span className={styles.actionHint}>Item, handout or award code</span>
                  </span>
                </button>
              </li>
              {character && onOpenDataBackup && (
                <li>
                  <button type="button" className={styles.action} onClick={run(onOpenDataBackup)}>
                    <Share2 size={20} aria-hidden="true" className={styles.actionIcon} />
                    <span className={styles.actionText}>
                      Share
                      <span className={styles.actionHint}>Copy a link for your DM or save a backup, in {DATA_BACKUP_TITLE}</span>
                    </span>
                  </button>
                </li>
              )}
              {character && onAddCompanion && (
                <li>
                  <button type="button" className={styles.action} onClick={run(onAddCompanion)}>
                    <PawPrint size={20} aria-hidden="true" className={styles.actionIcon} />
                    <span className={styles.actionText}>
                      {ADD_COMPANION_TEXT}
                      <span className={styles.actionHint}>Opens the Companions page</span>
                    </span>
                  </button>
                </li>
              )}
              {onOpenHelp && (
                <li>
                  <button type="button" className={styles.action} onClick={run(onOpenHelp)}>
                    <CircleHelp size={20} aria-hidden="true" className={styles.actionIcon} />
                    <span className={styles.actionText}>
                      Start here
                      <span className={styles.actionHint}>Help for using the sheet</span>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          )}
        </li>
      </ul>
      <div className={styles.footer}>
        <span />
        <Button onClick={onClose}>Close</Button>
      </div>
    </SheetDialog>
  );
}
