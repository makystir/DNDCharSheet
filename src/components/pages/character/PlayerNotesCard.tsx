import { useState } from 'react';
import type { Character } from '../../../types/character';
import {
  MAX_PLAYER_NOTES,
  MAX_PLAYER_NOTE_CHARS,
  addPlayerNote,
  canAddPlayerNote,
  editPlayerNote,
  playerNotesOf,
  removePlayerNote,
  setPlayerNotePinned,
  visiblePlayerNotes,
} from '../../../logic/player-notes';
import { newCharacterId } from '../../../storage/character-store';
import { Card } from '../../shared/Card';
import { CollapsibleSection } from '../../shared/CollapsibleSection';
import styles from './PlayerNotesCard.module.css';

export interface PlayerNotesCardProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Clock and id source, injectable for tests. */
  now?: () => number;
  makeId?: () => string;
}

function noteDate(at: number): string {
  if (!at) return 'Date not recorded';
  return new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * The player's own notes (UX report P27): NPC names, clues, loot. A short dated list, newest first, with
 * a search box once there are a few. The section is collapsed until the player opens it. Notes are saved
 * with the character, so they are in exports and backups, and in the read-only share link unless the
 * player leaves them out (ShareLinkPanel). No game rule is involved.
 */
export function PlayerNotesCard({ character, onChange, now = Date.now, makeId = newCharacterId }: PlayerNotesCardProps) {
  const notes = playerNotesOf(character);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const full = !canAddPlayerNote(character);
  const shown = visiblePlayerNotes(notes, query);

  const add = () => {
    const next = addPlayerNote(character, draft, makeId(), now());
    if (next !== character) {
      onChange(next);
      setDraft('');
    }
  };
  const saveEdit = () => {
    if (editingId === null) return;
    const next = editPlayerNote(character, editingId, editText);
    if (next !== character) onChange(next);
    setEditingId(null);
  };

  return (
    <Card>
      <CollapsibleSection
        title="Notes"
        storageKey="dnd-collapse-player-notes"
        defaultExpanded={false}
        titleSuffix={notes.length > 0 ? `(${notes.length})` : undefined}
      >
        <div className={styles.body}>
          <label className={styles.label} htmlFor="player-note-draft">
            Add a note
          </label>
          <textarea
            id="player-note-draft"
            className={styles.textarea}
            rows={3}
            maxLength={MAX_PLAYER_NOTE_CHARS}
            value={draft}
            placeholder="NPC name, clue, loot..."
            onChange={(e) => setDraft(e.target.value)}
            disabled={full}
          />
          <div className={styles.row}>
            <button type="button" className={styles.primary} onClick={add} disabled={full || draft.trim() === ''}>
              Add note
            </button>
            <span className={styles.hint}>
              {draft.length} / {MAX_PLAYER_NOTE_CHARS}
            </span>
          </div>
          {full && (
            <p className={styles.hint} role="status">
              You have {MAX_PLAYER_NOTES} notes, the most this sheet keeps. Delete one to add another.
            </p>
          )}
          <p className={styles.hint}>
            Notes are saved with this character: they are in exports and backups, and in a read-only share link unless you leave them out when you
            share.
          </p>

          {notes.length > 3 && (
            <input
              type="search"
              className={styles.search}
              placeholder="Search notes"
              aria-label="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}

          {notes.length === 0 ? (
            <p className={styles.hint}>No notes yet.</p>
          ) : shown.length === 0 ? (
            <p className={styles.hint}>No note matches that search.</p>
          ) : (
            <ul className={styles.list} aria-label="Your notes, pinned first, then newest first">
              {shown.map((n) => (
                <li key={n.id} className={styles.item}>
                  <span className={styles.date}>
                    {n.pinned ? 'Pinned · ' : ''}
                    {noteDate(n.at)}
                  </span>
                  {editingId === n.id ? (
                    <>
                      <textarea
                        className={styles.textarea}
                        rows={3}
                        maxLength={MAX_PLAYER_NOTE_CHARS}
                        value={editText}
                        aria-label="Edit note"
                        onChange={(e) => setEditText(e.target.value)}
                      />
                      <div className={styles.row}>
                        <button type="button" className={styles.primary} onClick={saveEdit} disabled={editText.trim() === ''}>
                          Save
                        </button>
                        <button type="button" className={styles.secondary} onClick={() => setEditingId(null)}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className={styles.text}>{n.text}</p>
                      <div className={styles.row}>
                        <button
                          type="button"
                          className={styles.secondary}
                          aria-pressed={n.pinned === true}
                          onClick={() => onChange(setPlayerNotePinned(character, n.id, n.pinned !== true))}
                        >
                          {n.pinned ? 'Unpin' : 'Pin'}
                        </button>
                        <button
                          type="button"
                          className={styles.secondary}
                          onClick={() => {
                            setEditingId(n.id);
                            setEditText(n.text);
                          }}
                        >
                          Edit
                        </button>
                        {confirmId === n.id ? (
                          <>
                            <button
                              type="button"
                              className={styles.danger}
                              onClick={() => {
                                onChange(removePlayerNote(character, n.id));
                                setConfirmId(null);
                              }}
                            >
                              Delete note
                            </button>
                            <button type="button" className={styles.secondary} onClick={() => setConfirmId(null)}>
                              Keep
                            </button>
                          </>
                        ) : (
                          <button type="button" className={styles.secondary} onClick={() => setConfirmId(n.id)}>
                            Delete
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CollapsibleSection>
    </Card>
  );
}