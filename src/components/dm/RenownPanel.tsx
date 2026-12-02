import { useState } from 'react';
import type { DmCampaign, DmNote } from '../../types/dm';
import type { DmApi } from './dmApi';
import {
  LEVEL_BASED_RENOWN,
  RENOWN_GAINS,
  RENOWN_THRESHOLDS,
  adjustRenown,
  levelBasedEquivalent,
  removeRenownRecord,
  renownRecordFor,
  renownRecordsOf,
  setRenownScore,
} from '../../logic/dm-renown';
import { clockNow } from '../../logic/dm-mode';
import styles from './dm.module.css';

/**
 * Renown tracking for one faction journal entry (DMG 2024 "Renown", p.92). Shown only when the Renown optional
 * rule is on, attached to the faction's journal entry. A faction can have one party-wide score and any number of
 * per-member scores (each member is named by hand, since the DM may track Renown for hirelings or NPCs too).
 */
export function RenownPanel({ dm, campaign, note }: { dm: DmApi; campaign: DmCampaign; note: DmNote }) {
  const [memberName, setMemberName] = useState('');
  const records = renownRecordsOf(campaign).filter((r) => r.factionId === note.id);
  const party = renownRecordFor(records, note.id, 'party');
  const members = records.filter((r) => r.scope !== 'party');

  const adjust = (scope: string, delta: number) => {
    dm.update((d) => adjustRenown(d, campaign.id, { id: crypto.randomUUID(), factionId: note.id, scope, delta, now: clockNow() }));
  };
  const setScore = (recordId: string, score: number) => {
    dm.update((d) => setRenownScore(d, campaign.id, recordId, score, clockNow()));
  };
  const addMember = () => {
    const trimmed = memberName.trim();
    if (trimmed === '') return;
    dm.update((d) => adjustRenown(d, campaign.id, { id: crypto.randomUUID(), factionId: note.id, scope: trimmed, delta: 0, now: clockNow() }));
    setMemberName('');
  };

  const row = (label: string, record: { id: string; score: number } | undefined, scope: string) => {
    const score = record?.score ?? 0;
    const level = levelBasedEquivalent(score);
    return (
      <li key={scope} className={styles.row} data-testid="renown-record">
        <span className={styles.statLabel}>{label}</span>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Renown Score</span>
          <input
            type="number"
            className={styles.input}
            style={{ width: '4em' }}
            min={0}
            value={score}
            aria-label={`${label} Renown Score`}
            onChange={(e) => {
              const n = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(n)) {
                if (record) setScore(record.id, n);
                else adjust(scope, n);
              }
            }}
          />
        </label>
        {RENOWN_GAINS.map((g) => (
          <button key={g.id} type="button" className={styles.btn} onClick={() => adjust(scope, g.amount)}>
            {g.label} (+{g.amount})
          </button>
        ))}
        {level !== null && (
          <span className={styles.muted}>Level-Based Renown equivalent: level {level}+ (DMG p.92).</span>
        )}
        {record && scope !== 'party' && (
          <button type="button" className={styles.btnDanger} onClick={() => dm.update((d) => removeRenownRecord(d, campaign.id, record.id, clockNow()))}>
            Remove
          </button>
        )}
      </li>
    );
  };

  return (
    <section aria-label="Renown">
      <h3 className={styles.statLabel}>Renown with {note.title}</h3>
      <ul className={styles.stack} aria-label="Renown trackers">
        {row('The party', party, 'party')}
        {members.map((m) => row(m.scope, m, m.scope))}
      </ul>
      <div className={styles.row}>
        <label className={`${styles.field} ${styles.fieldMd}`}>
          <span className={styles.fieldLabel}>Track a member by name</span>
          <input
            className={styles.input}
            value={memberName}
            maxLength={80}
            onChange={(e) => setMemberName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addMember();
              }
            }}
          />
        </label>
        <button type="button" className={styles.btn} style={{ alignSelf: 'flex-end' }} disabled={memberName.trim() === ''} onClick={addMember}>
          Add
        </button>
      </div>
      <details>
        <summary className={styles.muted}>Thresholds and Level-Based Renown (DMG p.92)</summary>
        <ul className={styles.muted}>
          {RENOWN_THRESHOLDS.map((t, i) => (
            <li key={i}>{t.text}</li>
          ))}
          <li>
            Level-Based Renown shorthand: {LEVEL_BASED_RENOWN.map((r) => `${r.score} = level ${r.level}`).join(', ')}.
          </li>
        </ul>
      </details>
    </section>
  );
}
