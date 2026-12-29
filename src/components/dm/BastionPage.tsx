import { useState } from 'react';
import { activeCampaign } from '../../logic/dm-campaign';
import { MAX_BASTIONS, addBastion, bastionsOf, restoreBastion } from '../../logic/dm-bastion';
import { clockNow } from '../../logic/dm-mode';
import { rulesOf } from '../../logic/dm-rules';
import { FALL_OF_A_BASTION } from '../../data/dmg-bastions/events';
import { advanceBastionTurn, bastionCountdown, clockOf, formatDayLabel } from '../../logic/dm-clock';
import { CalculatedValue } from '../shared/CalculatedValue';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { Toast } from '../shared/Toast';
import type { DmBastion } from '../../types/dm';
import type { DmApi } from './dmApi';
import { BastionCard } from './BastionCard';
import styles from './dm.module.css';
import { CreateCampaignButton } from './CreateCampaignButton';
interface BastionPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenCampaign: () => void;
}
/** The Bastions page (DMG 2024 chapter 8): one record per player character's Bastion. Shown only while the optional rule is on. */
export function BastionPage({ dm, onNotify, onOpenCampaign }: BastionPageProps) {
  const campaign = activeCampaign(dm.data);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const undoToast = useUndoToast();
  if (!campaign) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>Bastions</h1>
        <p className={styles.muted}>Create a campaign first.</p>
        <CreateCampaignButton dm={dm} onNotify={onNotify} />
        <button type="button" className={styles.btn} onClick={onOpenCampaign}>
          Open campaign
        </button>
      </div>
    );
  }
  if (!rulesOf(campaign).bastions) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>Bastions</h1>
        <p className={styles.muted}>
          Bastions are an optional rule (DMG 2024, chapter 8) and are off for this campaign. Turn them on under Campaign setup,
          Optional rules, on the Campaign page.
        </p>
        <button type="button" className={styles.btn} onClick={onOpenCampaign}>
          Open campaign
        </button>
      </div>
    );
  }
  const list = bastionsOf(campaign);
  const clock = clockOf(campaign);
  const countdown = bastionCountdown(clock);
  const add = () => {
    const bastionName = name.trim();
    if (bastionName === '') return;
    const member = campaign.party.find((m) => m.name === owner.trim());
    dm.update((d) =>
      addBastion(d, campaign.id, {
        id: crypto.randomUUID(),
        name: bastionName,
        ownerName: owner.trim(),
        memberId: member?.id,
        level: 5,
        now: clockNow(),
      }),
    );
    setName('');
    setOwner('');
    onNotify(`${bastionName} added.`);
  };
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Bastions</h1>
      </div>
      <p className={styles.muted}>
        A Bastion belongs to a player character who has reached level 5. By default a Bastion turn occurs every 7 days of in-game
        time (DMG 2024 pp.333-334). Bastion events happen when a Bastion is under the Maintain order.
      </p>
      <Card>
        <div className={styles.row} data-testid="bastion-clock">
          <span>{formatDayLabel(clock.day)}.</span>
          {countdown ? (
            <span>
              Next Bastion turn in{' '}
              <CalculatedValue label="Days until the next Bastion turn" breakdown={countdown}>
                {countdown.total <= 0 ? 'now (due)' : `${countdown.total} ${countdown.total === 1 ? 'day' : 'days'}`}
              </CalculatedValue>
            </span>
          ) : (
            <span className={styles.muted}>No Bastion turn recorded yet.</span>
          )}
          <button type="button" className={styles.btn} onClick={() => dm.update((d) => advanceBastionTurn(d, campaign.id, clockNow()))}>
            Advance 7 days for a Bastion turn
          </button>
        </div>
      </Card>
      <Card>
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>New Bastion name</span>
            <input className={styles.input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Character&apos;s name</span>
            <input className={styles.input} value={owner} maxLength={80} list="bastion-new-owner" onChange={(e) => setOwner(e.target.value)} />
            <datalist id="bastion-new-owner">
              {campaign.party.map((m) => (
                <option key={m.id} value={m.name} />
              ))}
            </datalist>
          </label>
          <button type="button" className={styles.btnPrimary} disabled={name.trim() === '' || list.length >= MAX_BASTIONS} onClick={add}>
            Add Bastion
          </button>
        </div>
      </Card>
      {list.length === 0 && <p className={styles.muted}>No Bastions yet.</p>}
      {list.map((b) => (
        <BastionCard key={b.id} dm={dm} campaign={campaign} bastion={b}
          onNotify={onNotify}
          onRemoved={(removed, index) =>
            undoToast.show(`${removed.name} removed`, removed, index, (item, at) => {
              dm.update((d) => restoreBastion(d, campaign.id, item as DmBastion, at, clockNow()));
            })
          }
        />
      ))}
      <Card>
        <h2 className={styles.fieldLabel}>Fall of a Bastion (DMG 2024 p.352)</h2>
        <ul className={styles.stack}>
          {FALL_OF_A_BASTION.map((f) => (
            <li key={f.name}>
              <strong>{f.name}.</strong> {f.text}
            </li>
          ))}
        </ul>
      </Card>
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </div>
  );
}
