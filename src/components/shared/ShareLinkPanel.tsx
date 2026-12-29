import { useRef, useState } from 'react';
import { Link as LinkIcon } from 'lucide-react';
import type { Character } from '../../types/character';
import { playerNotesOf } from '../../logic/player-notes';
import { isGzipSupported } from '../../logic/gzip';
import { cleanDmLabel, loadDmLabel, saveDmLabel, DM_LABEL_MAX } from '../../logic/dm-label';
import { classifyLinkLength } from '../../logic/share-portrait';
import {
  buildShareLink,
  copyText,
  formatSnapshotDate,
  linkLimitSentence,
  notesLinkAdvice,
  type BuiltShareLink,
} from '../../logic/share-link';
import { Button } from './Button';
import styles from './ShareLinkPanel.module.css';

export interface ShareLinkPanelProps {
  /** The active character to share. */
  character: Character;
}

type Status = { kind: 'idle' } | { kind: 'ok'; text: string } | { kind: 'warn'; text: string };

/**
 * Share with your DM: one button, "Copy link for my DM", copies a read-only link to the FULL sheet (a
 * snapshot). The only option is whether the player's notes travel in the link. The link is built when
 * the button is tapped; the built link is kept for the same character, so a second tap needs no waiting
 * (Safari on iPhone and iPad only opens the clipboard during a fresh tap). When the browser refuses, the
 * link is shown in a field to copy by hand. The DM sees a snapshot that does not update.
 */
export function ShareLinkPanel({ character }: ShareLinkPanelProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<BuiltShareLink | null>(null);
  const [showLink, setShowLink] = useState(false);
  // The link last built, and the exact character it was built for. A changed character needs a new link.
  const built = useRef<{ for: Character; notes: boolean; link: BuiltShareLink } | null>(null);
  // Notes travel in the link unless the player leaves them out (UX report P27).
  const noteCount = playerNotesOf(character).length;
  const [includeNotes, setIncludeNotes] = useState(true);
  const notesInLink = noteCount > 0 && includeNotes;
  const gzipOk = isGzipSupported();
  // A4: the player's own reminder of who the link goes to. Only a label and a date, kept on this device.
  const [dmLabel, setDmLabel] = useState(() => loadDmLabel(character.id));
  const rememberSent = () => {
    const next = { label: cleanDmLabel(dmLabel.label), sentAt: Date.now() };
    setDmLabel(next);
    saveDmLabel(character.id, next);
  };
  const saveLabel = () => saveDmLabel(character.id, { label: cleanDmLabel(dmLabel.label), sentAt: dmLabel.sentAt });

  const cached = (): BuiltShareLink | null =>
    built.current && built.current.for === character && built.current.notes === includeNotes ? built.current.link : null;
  const build = async (): Promise<BuiltShareLink> => {
    const l = await buildShareLink(character, undefined, undefined, { includeNotes });
    built.current = { for: character, notes: includeNotes, link: l };
    setLink(l);
    return l;
  };
  // Says when the link is long. When the player's notes are what pushes it over, say so, with the numbers
  // and the limits, and point to the checkbox that leaves the notes out (they are never dropped silently).
  const lengthNote = async (href: string): Promise<string | null> => {
    const length = classifyLinkLength(href.length);
    if (length === 'none') return null;
    if (notesInLink) {
      try {
        const without = await buildShareLink(character, undefined, undefined, { includeNotes: false });
        if (notesLinkAdvice(href.length, without.href.length) === 'notes-push-over') {
          return `Your notes make this link ${href.length.toLocaleString('en-US')} characters long (${without.href.length.toLocaleString('en-US')} without them). ${linkLimitSentence()} Untick "Include my notes" and copy again to leave them out.`;
        }
      } catch {
        // Fall through to the general message.
      }
    }
    if (length === 'hard') return 'The link is very long and may not open reliably everywhere. Consider using Save to file and sending the file instead.';
    return 'The link is on the long side. If your DM has trouble opening it, use Save to file and send the file instead.';
  };

  const doCopy = async (send = false) => {
    setStatus({ kind: 'idle' });
    setBusy(true);
    try {
      const have = cached();
      // With nothing built yet, hand the clipboard a promise so the tap stays active while the link is made.
      const source = have ? have.href : build().then((l) => l.href);
      if (send && typeof navigator.share === 'function') {
        const href = await source;
        try {
          await navigator.share({ title: dmLabel.label.trim() === '' ? 'Character link' : `Character link for ${dmLabel.label.trim()}`, url: href });
          rememberSent();
          const note = await lengthNote(href);
          setStatus(note ? { kind: 'warn', text: `Link shared. ${note}` } : { kind: 'ok', text: 'Link shared.' });
          return;
        } catch (e) {
          // The player closed the share sheet: nothing was sent and nothing changes.
          if (typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError') return;
          // Any other refusal falls through to the copy route below.
        }
      }
      const { outcome, text } = await copyText(source);
      if (outcome === 'copied') {
        setShowLink(false);
        rememberSent();
        const note = await lengthNote(text);
        setStatus(note ? { kind: 'warn', text: `Link copied. ${note}` } : { kind: 'ok', text: 'Link copied. Paste it to your DM.' });
      } else {
        setShowLink(true);
        setStatus({ kind: 'warn', text: 'Your browser would not copy the link automatically. Press and hold the link below, choose Select All, then Copy.' });
      }
    } catch {
      setStatus({ kind: 'warn', text: 'Could not create the share link. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const snapshot = link ? formatSnapshotDate(link.sharedAt) : null;

  return (
    <div className={styles.panel}>
      <p className={styles.hint}>
        Copies a <strong>read-only link to the full sheet</strong> of {character.name.trim() === '' ? 'this character' : character.name} as it is now, for your DM. It does not update,
        so copy a new link after you level up or your HP changes. The whole character is inside the link (no account or server); the portrait is left out to keep it short.
      </p>
      {noteCount > 0 && (
        <label className={styles.notesToggle}>
          <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />
          <span>Include my notes ({noteCount})</span>
        </label>
      )}
      {noteCount > 0 && !includeNotes && <p className={styles.hint}>Your notes are left out of this link. They stay on your sheet and in your saved files.</p>}
      <label className={styles.labelField}>
        <span>My DM or campaign (a reminder only, kept on this device)</span>
        <input
          type="text"
          className={styles.labelInput}
          value={dmLabel.label}
          maxLength={DM_LABEL_MAX}
          placeholder="Your table or campaign name"
          onChange={(e) => setDmLabel({ ...dmLabel, label: e.target.value })}
          onBlur={saveLabel}
        />
      </label>
      {dmLabel.sentAt !== null && (
        <p className={styles.hint}>
          Last sent{dmLabel.label.trim() === '' ? '' : ` to ${dmLabel.label.trim()}`}: {formatSnapshotDate(new Date(dmLabel.sentAt).toISOString())}. A new link is always built from the sheet as it is now.
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => void doCopy(false)} disabled={busy || !gzipOk}>
          <LinkIcon size={16} aria-hidden="true" />
          {busy ? 'Building link…' : 'Copy link for my DM'}
        </Button>
        <Button variant="secondary" onClick={() => void doCopy(true)} disabled={busy || !gzipOk}>
          Send to my DM
        </Button>
      </div>
      {!gzipOk && (
        <p className={styles.ok} role="status">
          Share links are not available in this browser. Use Save to file in Data &amp; Backup to send a file instead.
        </p>
      )}
      {status.kind !== 'idle' && (
        <p className={status.kind === 'warn' ? styles.warn : styles.ok} role={status.kind === 'warn' ? 'alert' : 'status'}>
          {status.text}
        </p>
      )}
      {snapshot && status.kind !== 'idle' && <p className={styles.ok}>Snapshot taken {snapshot}.</p>}
      {showLink && link && (
        <input
          type="text"
          readOnly
          className={styles.link}
          value={link.href}
          aria-label="Link for my DM"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
