/**
 * Visibility and the player version of a journal entry (campaign pack format 1.1).
 *
 * - VisibilityBadge: "DM only" or "Players", with a tooltip that says what it means.
 * - PlayerVersion: the player-safe text and a Copy player version button. The copy is built by dm-player-copy.ts from an
 *   allow list (name, kind, player text or, for an entry marked for the players, its description, and a public place's
 *   menu), so no DM-only text can reach it.
 * - PlayerSettings: the editor fields (visibility, player text).
 *
 * Nothing here is a calculated total, so there is no breakdown. There is no server and no shareable page in this version.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useState } from 'react';
import { Copy, Eye, Lock } from 'lucide-react';
import type { DmNote, DmVisibility } from '../../types/dm';
import { hasPlayerVersion, playerBody, playerVersionText } from '../../logic/dm-player-copy';
import { PLAYER_TEXT_MAX, VISIBILITIES, VISIBILITY_INFO, visibilityOf } from '../../logic/dm-visibility';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './dm.module.css';
import jr from './journal.module.css';

const HAS_PLAYER_TEXT: ReadonlySet<DmNote['kind']> = new Set(['location', 'npc', 'quest', 'faction']);

/** True for the kinds that can carry player text (places, NPCs, quests and factions). */
export const kindHasPlayerText = (kind: DmNote['kind']): boolean => HAS_PLAYER_TEXT.has(kind);

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Small marker for lists: DM-only entries are labelled, entries for the players are labelled differently. Sessions have none. */
export function VisibilityMark({ note }: { note: Pick<DmNote, 'visibility'> & { kind?: DmNote['kind'] } }) {
  if (note.kind === 'session') return null;
  const v = visibilityOf(note);
  return (
    <span className={v === 'players' ? jr.markPlayers : jr.markDm} title={VISIBILITY_INFO[v].description}>
      {v === 'players' ? <Eye size={12} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />} {VISIBILITY_INFO[v].label}
    </span>
  );
}

/** The same marker in the entry's header, with a tooltip button (44px) that says what it means. */
export function VisibilityBadge({ note }: { note: Pick<DmNote, 'kind' | 'visibility'> }) {
  if (note.kind === 'session') return null;
  const v = visibilityOf(note);
  const info = VISIBILITY_INFO[v];
  return (
    <ContentTooltip
      className={`${jr.factTrigger} ${v === 'players' ? jr.markPlayers : jr.markDm}`}
      content={{ title: info.label, sections: [{ label: 'What it means', text: info.description }] }}
      ariaLabel={`About visibility: ${info.label}`}
    >
      {v === 'players' ? <Eye size={12} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />} {info.label}
    </ContentTooltip>
  );
}

/** The Player version section of an entry, or nothing when there is nothing to share. */
export function PlayerVersion({ note, journal }: { note: DmNote; journal: DmNote[] }) {
  const [status, setStatus] = useState('');
  if (!hasPlayerVersion(note, journal)) return null;
  const body = playerBody(note, journal);
  const text = playerVersionText(note, journal) ?? '';
  const copy = async () => setStatus((await copyText(text)) ? 'Copied.' : 'Could not copy. Select the text instead.');
  return (
    <section aria-label="Player version" data-testid="player-version">
      <h3 className={jr.sectionTitle}>Player version</h3>
      <p className={styles.muted}>
        {note.playerText?.trim()
          ? 'Written for the players. It is the only text of this entry that Copy player version includes.'
          : 'This entry is marked for the players and has no player text, so its description is copied as it stands.'}
      </p>
      {body !== '' && (
        <div className={jr.body} data-testid="player-text">
          {body}
        </div>
      )}
      <div className={styles.row}>
        <button type="button" className={styles.btn} onClick={copy} aria-label={`Copy the player version of ${note.title}`}>
          <Copy size={14} aria-hidden="true" /> Copy player version
        </button>
        <span className={styles.muted} role="status" aria-live="polite">
          {status}
        </span>
      </div>
    </section>
  );
}

interface PlayerSettingsProps {
  note: DmNote;
  onPatch: (patch: { visibility?: DmVisibility; playerText?: string }) => void;
}

/** Editor fields: who the entry is for, and the text for the players. Sessions have neither. */
export function PlayerSettings({ note, onPatch }: PlayerSettingsProps) {
  const [playerText, setPlayerText] = useState(note.playerText ?? '');
  if (note.kind === 'session') return null;
  return (
    <>
      <label className={`${styles.field} ${styles.fieldMd}`}>
        <span className={styles.fieldLabel}>Who can see it</span>
        <select
          className={styles.input}
          value={visibilityOf(note)}
          onChange={(e) => onPatch({ visibility: e.target.value as DmVisibility })}
          aria-describedby={`visibility-help-${note.id}`}
        >
          {VISIBILITIES.map((v) => (
            <option key={v} value={v} title={VISIBILITY_INFO[v].description}>
              {VISIBILITY_INFO[v].label}
            </option>
          ))}
        </select>
      </label>
      <span id={`visibility-help-${note.id}`} className={styles.muted}>
        {VISIBILITY_INFO[visibilityOf(note)].description}
      </span>
      {kindHasPlayerText(note.kind) && (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Player text (what the players may be told)</span>
          <textarea
            className={styles.textarea}
            value={playerText}
            maxLength={PLAYER_TEXT_MAX}
            onChange={(e) => {
              setPlayerText(e.target.value);
              onPatch({ playerText: e.target.value });
            }}
          />
        </label>
      )}
      {kindHasPlayerText(note.kind) && (
        <span className={styles.muted}>Keep DM secrets out of the player text. Copy player version shares it, not the DM text above.</span>
      )}
    </>
  );
}
