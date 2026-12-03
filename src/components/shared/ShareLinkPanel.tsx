import { useRef, useState } from 'react';
import { Link as LinkIcon, Share2 } from 'lucide-react';
import type { Character } from '../../types/character';
import { isGzipSupported } from '../../logic/gzip';
import { classifyLinkLength } from '../../logic/share-portrait';
import {
  buildShareLink,
  canWebShare,
  copyText,
  formatSnapshotDate,
  shareDataFor,
  shareViaSheet,
  type BuiltShareLink,
} from '../../logic/share-link';
import styles from './ShareLinkPanel.module.css';

export interface ShareLinkPanelProps {
  /** The active character to share. */
  character: Character;
}

type Status = { kind: 'idle' } | { kind: 'ok'; text: string } | { kind: 'warn'; text: string };

/**
 * Share a read-only snapshot of the character (UX report P21). Where the browser has a share sheet
 * (Web Share) a Share button opens it; Copy link works everywhere. The link is built when the button is
 * tapped; the built link is kept for the same character, so a second tap needs no waiting (Safari on
 * iPhone and iPad only opens the clipboard or share sheet during a fresh tap). When the browser refuses,
 * the link is shown in a field to copy by hand. The recipient sees a snapshot that does not update.
 */
export function ShareLinkPanel({ character }: ShareLinkPanelProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<BuiltShareLink | null>(null);
  const [showLink, setShowLink] = useState(false);
  // The link last built, and the exact character it was built for. A changed character needs a new link.
  const built = useRef<{ for: Character; link: BuiltShareLink } | null>(null);
  const gzipOk = isGzipSupported();
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const webShare = canWebShare(nav, shareDataFor(character.name, typeof location === 'undefined' ? 'https://example.invalid/' : location.href));

  const cached = (): BuiltShareLink | null => (built.current && built.current.for === character ? built.current.link : null);

  const build = async (): Promise<BuiltShareLink> => {
    const l = await buildShareLink(character);
    built.current = { for: character, link: l };
    setLink(l);
    return l;
  };

  const lengthNote = (href: string): string | null => {
    const length = classifyLinkLength(href.length);
    if (length === 'hard') return 'The link is very long and may not open reliably everywhere. Consider sharing an exported file instead.';
    if (length === 'soft') return 'The link is on the long side. If the recipient has trouble opening it, share an exported file instead.';
    return null;
  };

  const doCopy = async () => {
    setStatus({ kind: 'idle' });
    setBusy(true);
    try {
      const have = cached();
      // With nothing built yet, hand the clipboard a promise so the tap stays active while the link is made.
      const source = have ? have.href : build().then((l) => l.href);
      const { outcome, text } = await copyText(source);
      if (outcome === 'copied') {
        setShowLink(false);
        const note = lengthNote(text);
        setStatus(note ? { kind: 'warn', text: `Link copied. ${note}` } : { kind: 'ok', text: 'Read-only link copied.' });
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

  const doShare = async () => {
    setStatus({ kind: 'idle' });
    setBusy(true);
    try {
      // A link already built for this character is shared straight away, inside the tap.
      const l = cached() ?? (await build());
      const outcome = await shareViaSheet(nav, shareDataFor(character.name, l.href));
      if (outcome === 'shared') {
        const note = lengthNote(l.href);
        setStatus(note ? { kind: 'warn', text: note } : { kind: 'ok', text: 'Shared.' });
      } else if (outcome === 'blocked') {
        setStatus({ kind: 'ok', text: 'The link is ready. Tap Share once more to choose where to send it.' });
      } else if (outcome === 'failed' || outcome === 'unsupported') {
        setShowLink(true);
        setStatus({ kind: 'warn', text: 'The share sheet did not open. Use Copy link, or copy the link below.' });
      }
      // 'cancelled': the person closed the share sheet; nothing to report.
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
        Sends a <strong>read-only snapshot</strong> of {character.name.trim() === '' ? 'this character' : character.name} as it is now. It does not update, so make a new link after
        you level up or your HP changes. The whole character is inside the link (no account or server); the portrait is left out to keep it short.
      </p>
      <div className={styles.actions}>
        {webShare && (
          <button type="button" className={styles.button} onClick={() => void doShare()} disabled={busy || !gzipOk}>
            <Share2 size={16} aria-hidden="true" />
            Share
          </button>
        )}
        <button type="button" className={styles.button} onClick={() => void doCopy()} disabled={busy || !gzipOk}>
          <LinkIcon size={16} aria-hidden="true" />
          {busy ? 'Building link…' : 'Copy read-only link'}
        </button>
      </div>
      {!gzipOk && (
        <p className={styles.ok} role="status">
          Share links are not available in this browser. Use Data &amp; Backup to share a file instead.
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
          aria-label="Read-only share link"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
