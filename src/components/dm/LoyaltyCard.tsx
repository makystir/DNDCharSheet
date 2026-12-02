import { useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import type { DmCampaign } from '../../types/dm';
import type { DmApi } from './dmApi';
import {
  addLoyaltyRecord,
  loyaltyBand,
  loyaltyBandLabel,
  loyaltyMaximumFor,
  loyaltyRecordsOf,
  removeLoyaltyRecord,
  restoreLoyaltyRecord,
  rollLoyaltyChange,
  setLoyaltyMaxOverride,
  setLoyaltyScore,
  LOYALTY_CHANGES,
} from '../../logic/dm-loyalty';
import { LOYALTY_MAX, LOYALTY_MIN } from '../../logic/companions';
import { clockNow } from '../../logic/dm-mode';
import { createDefaultRng } from '../../logic/random';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './dm.module.css';

/**
 * Secret Loyalty Score trackers for NPC party members and hirelings (DMG 2024 "Loyalty", p.57-58). Shown only when
 * the Loyalty optional rule is on. Scores are kept out of share codes and are not shown anywhere a player would see
 * this screen; the panel hides scores behind a reveal toggle so a shared screen does not give them away by accident.
 */
export function LoyaltyCard({ dm, campaign, onNotify }: { dm: DmApi; campaign: DmCampaign; onNotify: (text: string) => void }) {
  const [name, setName] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [lastRoll, setLastRoll] = useState<Record<string, string>>({});
  const undoToast = useUndoToast();

  const records = loyaltyRecordsOf(campaign);
  const { max, breakdown, needsOverride } = loyaltyMaximumFor(campaign);
  const override = campaign.ext?.loyaltyMaxOverride;

  const add = () => {
    const trimmed = name.trim();
    if (trimmed === '') return;
    dm.update((d) => addLoyaltyRecord(d, campaign.id, { id: crypto.randomUUID(), name: trimmed, max, now: clockNow() }));
    setName('');
    onNotify(`${trimmed} added to Loyalty tracking.`);
  };

  const remove = (id: string, label: string) => {
    const record = records.find((r) => r.id === id);
    const index = records.findIndex((r) => r.id === id);
    dm.update((d) => removeLoyaltyRecord(d, campaign.id, id, clockNow()));
    if (record) {
      undoToast.show(`${label} removed from Loyalty tracking`, record, index, (item) => {
        dm.update((d) => restoreLoyaltyRecord(d, campaign.id, item as typeof record, clockNow()));
      });
    }
  };

  return (
    <Card>
      <SectionHeader icon={HeartHandshake} title="Loyalty" />
      <p className={styles.muted}>
        Secret Loyalty Scores for NPC party members and hirelings (DMG 2024 "Loyalty"). Scores are hidden by default;
        reveal them only on your own screen.
      </p>
      <div className={styles.row}>
        <span className={styles.statLabel}>
          <CalculatedValue label="Loyalty maximum" breakdown={breakdown}>
            Maximum {max}
          </CalculatedValue>
        </span>
        <label className={styles.row}>
          Highest party Charisma override
          <input
            type="number"
            className={styles.input}
            style={{ width: '5em' }}
            min={LOYALTY_MIN}
            max={LOYALTY_MAX}
            value={override ?? ''}
            placeholder="Auto"
            aria-label="Loyalty maximum override"
            onChange={(e) => {
              const raw = e.target.value.trim();
              const value = raw === '' ? undefined : Number.parseInt(raw, 10);
              dm.update((d) => setLoyaltyMaxOverride(d, campaign.id, Number.isFinite(value) ? value : undefined, clockNow()));
            }}
          />
        </label>
      </div>
      {needsOverride && (
        <p className={styles.error} role="alert">
          No party member has a Charisma score to read. Type the highest party Charisma above to set the maximum.
        </p>
      )}
      <label className={styles.row}>
        <input type="checkbox" checked={revealed} onChange={(e) => setRevealed(e.target.checked)} />
        Show scores on this screen
      </label>

      <div className={styles.row}>
        <label className={`${styles.field} ${styles.fieldMd}`}>
          <span className={styles.fieldLabel}>NPC or hireling name</span>
          <input
            className={styles.input}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
        </label>
        <button type="button" className={styles.btn} style={{ alignSelf: 'flex-end' }} disabled={name.trim() === ''} onClick={add}>
          Add tracker
        </button>
      </div>

      {records.length === 0 ? (
        <p className={styles.muted}>No Loyalty trackers yet.</p>
      ) : (
        <ul className={styles.stack} aria-label="Loyalty trackers">
          {records.map((r) => {
            const band = loyaltyBand(r.score);
            return (
              <li key={r.id} className={styles.row} data-testid="loyalty-record">
                <span className={styles.statLabel}>{r.name}</span>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Score</span>
                  <input
                    type="number"
                    className={styles.input}
                    style={{ width: '4em' }}
                    min={LOYALTY_MIN}
                    max={max}
                    value={revealed ? r.score : ''}
                    placeholder={revealed ? undefined : '\u2022\u2022'}
                    aria-label={`${r.name} Loyalty Score`}
                    onChange={(e) => {
                      const n = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(n)) dm.update((d) => setLoyaltyScore(d, campaign.id, r.id, n, max, clockNow()));
                    }}
                  />
                </label>
                {revealed && <span className={styles.chip}>{loyaltyBandLabel(band)}</span>}
                <div className={styles.row} role="group" aria-label={`${r.name} Loyalty changes`}>
                  {LOYALTY_CHANGES.map((change) => (
                    <button
                      key={change.id}
                      type="button"
                      className={styles.btn}
                      onClick={() => {
                        const result = rollLoyaltyChange(dm.data, campaign.id, r.id, change.id, max, clockNow(), createDefaultRng());
                        dm.replace(result.data);
                        setLastRoll((cur) => ({ ...cur, [r.id]: result.rollText }));
                      }}
                    >
                      {`${change.sign > 0 ? '+' : '-'}${change.dice}`}
                    </button>
                  ))}
                </div>
                <button type="button" className={styles.btnDanger} onClick={() => remove(r.id, r.name)}>
                  Remove
                </button>
                {revealed && lastRoll[r.id] && (
                  <p className={styles.muted} aria-live="polite">
                    {lastRoll[r.id]}
                  </p>
                )}
              </li>
            );
          })}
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
