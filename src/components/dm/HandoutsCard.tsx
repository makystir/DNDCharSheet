/**
 * Campaign page "Handouts": text handouts the DM writes and sends to a player as a `HAND-` code (pasted on the
 * player's Inventory page) or copies as plain text. Text only; nothing is shared until the DM sends the code.
 */
import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import type { DmCampaign, DmHandout } from '../../types/dm';
import type { DmApi } from './dmApi';
import { clockNow } from '../../logic/dm-mode';
import {
  deleteHandout,
  encodeHandoutCode,
  handoutText,
  MAX_HAND_CODE_CHARS,
  MAX_HANDOUT_TEXT,
  MAX_HANDOUT_TITLE,
  MAX_HANDOUTS,
  restoreHandout,
  saveHandout,
} from '../../logic/dm-handouts';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { copyResultText, copyText } from './copyText';
import styles from './dm.module.css';

interface Props {
  dm: DmApi;
  campaign: DmCampaign;
  onNotify: (text: string) => void;
}

export function HandoutsCard({ dm, campaign, onNotify }: Props) {
  const list = campaign.ext?.handouts ?? [];
  const [draft, setDraft] = useState<DmHandout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<{ id: string; code: string } | null>(null);
  const undoToast = useUndoToast();

  const save = () => {
    if (!draft) return;
    const r = saveHandout(dm.data, campaign.id, draft, clockNow());
    if (!r.ok) {
      setError(r.error);
      return;
    }
    dm.replace(r.data);
    setDraft(null);
    setError(null);
    setCode(null);
  };

  const remove = (h: DmHandout) => {
    const index = list.findIndex((x) => x.id === h.id);
    dm.update((d) => deleteHandout(d, campaign.id, h.id, clockNow()));
    if (code?.id === h.id) setCode(null);
    undoToast.show(`"${h.title}" deleted`, h, index, (item, at) => dm.update((d) => restoreHandout(d, campaign.id, item as DmHandout, at, clockNow())));
  };

  const makeCode = async (h: DmHandout) => {
    const r = await encodeHandoutCode(h);
    if (!r.ok) {
      onNotify(r.error);
      return;
    }
    setCode({ id: h.id, code: r.code });
    onNotify(copyResultText(await copyText(r.code)));
  };

  return (
    <Card>
      <SectionHeader icon={ScrollText} title="Handouts" />
      <p className={styles.muted}>
        Letters, rumours and other text for the players. <strong>Create code</strong> makes a code starting with HAND- that a player
        pastes into the DM item code card on their Inventory page; <strong>Copy as text</strong> copies it to paste anywhere. Text only.
      </p>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.btn}
          disabled={list.length >= MAX_HANDOUTS}
          onClick={() => {
            const now = clockNow();
            setDraft({ id: crypto.randomUUID(), title: '', text: '', createdAt: now, updatedAt: now });
            setError(null);
          }}
        >
          New handout
        </button>
      </div>
      {draft && (
        <div className={styles.stack} role="group" aria-label="Handout editor">
          <label className={`${styles.field} ${styles.fieldXl}`}>
            <span className={styles.fieldLabel}>Handout title</span>
            <input className={styles.input} value={draft.title} maxLength={MAX_HANDOUT_TITLE} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Handout text</span>
            <textarea
              className={styles.textarea}
              rows={6}
              value={draft.text}
              maxLength={MAX_HANDOUT_TEXT}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            />
          </label>
          <span className={styles.muted}>
            {draft.text.length} of {MAX_HANDOUT_TEXT} characters.
          </span>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.row}>
            <button type="button" className={styles.btnPrimary} onClick={save}>
              Save handout
            </button>
            <button type="button" className={styles.btn} onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {list.length === 0 ? (
        <p className={styles.muted}>No handouts yet.</p>
      ) : (
        <ul className={styles.logList} aria-label="Handouts">
          {list.map((h) => (
            <li key={h.id}>
              <strong>{h.title}</strong>
              <div className={styles.row}>
                <button type="button" className={styles.btn} onClick={() => setDraft(h)} aria-label={`Edit ${h.title}`}>
                  Edit
                </button>
                <button type="button" className={styles.btn} onClick={() => void makeCode(h)} aria-label={`Create code for ${h.title}`}>
                  Create code
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  onClick={async () => onNotify(copyResultText(await copyText(handoutText(h))))}
                  aria-label={`Copy ${h.title} as text`}
                >
                  Copy as text
                </button>
                <button type="button" className={styles.btnDanger} onClick={() => remove(h)} aria-label={`Delete ${h.title}`}>
                  Delete
                </button>
              </div>
              {code?.id === h.id && (
                <>
                  <textarea
                    className={`${styles.textarea} ${styles.textareaShort}`}
                    readOnly
                    rows={3}
                    value={code.code}
                    aria-label={`Handout code for ${h.title}`}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <span className={styles.muted}>
                    {code.code.length} of {MAX_HAND_CODE_CHARS} characters.
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </Card>
  );
}
