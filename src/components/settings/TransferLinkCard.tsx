import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import type { Character } from '../../types/character';
import { isGzipSupported } from '../../logic/gzip';
import { classifyLinkLength } from '../../logic/share-portrait';
import { buildTransferLink, copyText, linkLimitSentence } from '../../logic/share-link';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import styles from '../shared/ShareLinkPanel.module.css';

export interface TransferLinkCardProps {
  /** The active character to move. */
  character: Character;
}

type Status = { kind: 'idle' } | { kind: 'ok'; text: string } | { kind: 'warn'; text: string };

/**
 * "Move to another device" (player gap analysis O25). Builds a link that holds the whole character (no
 * portrait, to keep it short) and that the other device adds as a NEW character: from the first screen
 * ("Add a character from a transfer link") or by opening the link itself. Same codec and size limits as
 * the read-only share link; nothing is sent anywhere, the player carries the link across.
 */
export function TransferLinkCard({ character }: TransferLinkCardProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [href, setHref] = useState<string | null>(null);
  const gzipOk = isGzipSupported();

  const doCopy = async () => {
    setStatus({ kind: 'idle' });
    setBusy(true);
    try {
      const { outcome, text } = await copyText(buildTransferLink(character).then((l) => l.href));
      setHref(text);
      const length = classifyLinkLength(text.length);
      const size =
        length === 'none'
          ? ''
          : ` The link is ${text.length.toLocaleString('en-US')} characters long. ${linkLimitSentence()} If it does not open on the other device, use Data & Backup to move a file instead.`;
      if (outcome === 'copied') {
        setStatus({ kind: length === 'none' ? 'ok' : 'warn', text: `Transfer link copied.${size}` });
      } else {
        setStatus({ kind: 'warn', text: `Your browser would not copy the link automatically. Press and hold the link below, choose Select All, then Copy.${size}` });
      }
    } catch {
      setStatus({ kind: 'warn', text: 'Could not create the transfer link. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionHeader icon={Smartphone} title="Move to another device" />
      <div className={styles.panel}>
        <p className={styles.hint}>
          Makes a link that holds all of {character.name.trim() === '' ? 'this character' : character.name}, including your notes. On the other device, choose
          &quot;Add a character from a transfer link&quot; on the first screen, or open the link there. It is added as a <strong>new</strong> character; this one
          stays here until you retire or delete it. The portrait is not included. Send the link to yourself only: anyone who has it can read your whole sheet.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => void doCopy()} disabled={busy || !gzipOk}>
            {busy ? 'Building link…' : 'Copy transfer link'}
          </button>
        </div>
        {!gzipOk && (
          <p className={styles.ok} role="status">
            Transfer links are not available in this browser. Use Data &amp; Backup to move a file instead.
          </p>
        )}
        {status.kind !== 'idle' && (
          <p className={status.kind === 'warn' ? styles.warn : styles.ok} role={status.kind === 'warn' ? 'alert' : 'status'}>
            {status.text}
          </p>
        )}
        {href && status.kind === 'warn' && (
          <input type="text" readOnly className={styles.link} value={href} aria-label="Transfer link" onFocus={(e) => e.currentTarget.select()} />
        )}
      </div>
    </Card>
  );
}
