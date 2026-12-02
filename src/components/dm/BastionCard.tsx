import { useState } from 'react';
import { Castle } from 'lucide-react';
import type { DmBastion, DmCampaign } from '../../types/dm';
import type { DmApi } from './dmApi';
import {
  MAX_BASTION_DEFENDERS,
  MAX_BASTION_FACILITIES,
  addBastionFacility,
  removeBastion,
  removeBastionFacility,
  restoreBastionFacility,
  setFacilityNote,
  updateBastion,
} from '../../logic/dm-bastion';
import { clockOf } from '../../logic/dm-clock';
import { clockNow } from '../../logic/dm-mode';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import { BastionTurn } from './BastionTurn';
import styles from './dm.module.css';
interface BastionCardProps {
  dm: DmApi;
  campaign: DmCampaign;
  bastion: DmBastion;
  onNotify: (text: string) => void;
  /** Called after the Bastion is removed, so the page (which outlives the card) can offer Undo. */
  onRemoved: (bastion: DmBastion, index: number) => void;
}
/** One Bastion's record, mirroring the printed Bastion Tracker sheet (DMG 2024 p.353), with its turn panel and log. */
export function BastionCard({ dm, campaign, bastion, onNotify, onRemoved }: BastionCardProps) {
  const undoToast = useUndoToast();
  const [facilityName, setFacilityName] = useState('');
  const [facilityKind, setFacilityKind] = useState<'basic' | 'special'>('special');
  const clock = clockOf(campaign);
  const patch = (p: Parameters<typeof updateBastion>[3]) => dm.update((d) => updateBastion(d, campaign.id, bastion.id, p, clockNow()));
  const index = (campaign.ext?.bastions ?? []).findIndex((b) => b.id === bastion.id);
  const remove = () => {
    dm.update((d) => removeBastion(d, campaign.id, bastion.id, clockNow()));
    onRemoved(bastion, index);
  };
  const addFacility = () => {
    const name = facilityName.trim();
    if (name === '') return;
    dm.update((d) => addBastionFacility(d, campaign.id, bastion.id, { id: crypto.randomUUID(), name, kind: facilityKind }, clockNow()));
    setFacilityName('');
  };
  const removeFacility = (id: string) => {
    const at = bastion.facilities.findIndex((f) => f.id === id);
    const facility = bastion.facilities[at];
    if (!facility) return;
    dm.update((d) => removeBastionFacility(d, campaign.id, bastion.id, id, clockNow()));
    undoToast.show(`${facility.name} removed`, facility, at, (item, i) => {
      dm.update((d) => restoreBastionFacility(d, campaign.id, bastion.id, item as typeof facility, i, clockNow()));
    });
  };
  const since =
    bastion.lastTurnDay === null
      ? null
      : {
          total: clock.day - bastion.lastTurnDay,
          components: [
            { label: 'Campaign day now', value: clock.day },
            { label: 'Day of the last Bastion turn', value: -bastion.lastTurnDay },
          ],
        };
  const party = campaign.party;
  const basic = bastion.facilities.filter((f) => f.kind === 'basic');
  const special = bastion.facilities.filter((f) => f.kind === 'special');
  const facilityItem = (f: DmBastion['facilities'][number]) => (
    <li key={f.id} className={styles.row} data-testid="bastion-facility">
      <span className={styles.statLabel}>{f.name}</span>
      <label className={`${styles.field} ${styles.fieldMd}`}>
        <span className={styles.fieldLabel}>Note</span>
        <input
          key={`${f.id}-${f.note}`}
          className={styles.input}
          defaultValue={f.note}
          maxLength={300}
          aria-label={`${f.name} note`}
          onBlur={(e) => {
            if (e.currentTarget.value !== f.note) dm.update((d) => setFacilityNote(d, campaign.id, bastion.id, f.id, e.currentTarget.value, clockNow()));
          }}
        />
      </label>
      <button type="button" className={styles.btnDanger} onClick={() => removeFacility(f.id)}>
        Remove
      </button>
    </li>
  );
  return (
    <Card>
      <SectionHeader icon={Castle} title={bastion.name} />
      <div className={styles.stack} data-testid="bastion-card">
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Bastion&apos;s name</span>
            <input
              key={`name-${bastion.id}-${bastion.name}`}
              className={styles.input}
              defaultValue={bastion.name}
              maxLength={80}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                if (v === '') e.currentTarget.value = bastion.name;
                else if (v !== bastion.name) patch({ name: v });
              }}
            />
          </label>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Character&apos;s name</span>
            <input
              key={`owner-${bastion.id}-${bastion.ownerName}`}
              className={styles.input}
              defaultValue={bastion.ownerName}
              maxLength={80}
              list={`bastion-owner-${bastion.id}`}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                if (v === bastion.ownerName) return;
                const member = party.find((m) => m.name === v);
                patch({ ownerName: v, memberId: member ? member.id : null });
              }}
            />
            <datalist id={`bastion-owner-${bastion.id}`}>
              {party.map((m) => (
                <option key={m.id} value={m.name} />
              ))}
            </datalist>
          </label>
          <label className={`${styles.field} ${styles.fieldXs}`}>
            <span className={styles.fieldLabel}>Level</span>
            <input
              type="number"
              className={styles.input}
              min={1}
              max={20}
              value={bastion.level}
              aria-label={`${bastion.name} owner level`}
              onChange={(e) => patch({ level: Number.parseInt(e.target.value, 10) || 1 })}
            />
          </label>
          <label className={`${styles.field} ${styles.fieldXs}`}>
            <span className={styles.fieldLabel}>Bastion Defenders</span>
            <input
              type="number"
              className={styles.input}
              min={0}
              max={MAX_BASTION_DEFENDERS}
              value={bastion.defenders}
              aria-label={`${bastion.name} Bastion Defenders`}
              onChange={(e) => patch({ defenders: Number.parseInt(e.target.value, 10) || 0 })}
            />
          </label>
        </div>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Hirelings</span>
          <textarea
            key={`hire-${bastion.id}`}
            className={styles.textareaShort}
            defaultValue={bastion.hirelings}
            maxLength={2000}
            onBlur={(e) => {
              if (e.currentTarget.value !== bastion.hirelings) patch({ hirelings: e.currentTarget.value });
            }}
          />
        </label>
        <div className={styles.row}>
          {since ? (
            <span>
              Last Bastion turn on day {bastion.lastTurnDay}, {' '}
              <CalculatedValue label="Days since this Bastion's last turn" breakdown={since}>
                {since.total} {since.total === 1 ? 'day' : 'days'} ago
              </CalculatedValue>
            </span>
          ) : (
            <span className={styles.muted}>No Bastion turn recorded for this Bastion yet.</span>
          )}
        </div>
        <h3 className={styles.fieldLabel}>Facilities</h3>
        {bastion.facilities.length === 0 ? (
          <p className={styles.muted}>No facilities yet.</p>
        ) : (
          <>
            {basic.length > 0 && (
              <ul className={styles.stack} aria-label={`${bastion.name} basic facilities`}>
                {basic.map(facilityItem)}
              </ul>
            )}
            {special.length > 0 && (
              <ul className={styles.stack} aria-label={`${bastion.name} special facilities`}>
                {special.map(facilityItem)}
              </ul>
            )}
          </>
        )}
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Facility name</span>
            <input
              className={styles.input}
              value={facilityName}
              maxLength={80}
              aria-label={`${bastion.name} new facility name`}
              onChange={(e) => setFacilityName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addFacility();
                }
              }}
            />
          </label>
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Kind</span>
            <select
              className={styles.input}
              value={facilityKind}
              aria-label={`${bastion.name} new facility kind`}
              onChange={(e) => setFacilityKind(e.target.value === 'basic' ? 'basic' : 'special')}
            >
              <option value="special">Special</option>
              <option value="basic">Basic</option>
            </select>
          </label>
          <button
            type="button"
            className={styles.btn}
            disabled={facilityName.trim() === '' || bastion.facilities.length >= MAX_BASTION_FACILITIES}
            onClick={addFacility}
          >
            Add facility
          </button>
        </div>
        <h3 className={styles.fieldLabel}>Bastion turn</h3>
        <BastionTurn dm={dm} campaignId={campaign.id} bastion={bastion} onNotify={onNotify} orders={[]} maintain />
        {bastion.log.length > 0 && (
          <>
            <h3 className={styles.fieldLabel}>Turn log</h3>
            <ul className={styles.logList} aria-label={`${bastion.name} turn log`}>
              {[...bastion.log].reverse().map((e) => (
                <li key={e.id}>
                  {e.day !== null ? `Day ${e.day}: ` : ''}
                  {e.maintain ? 'Maintain' : e.orders.map((o) => `${o.order} at ${o.facilityName}`).join('; ')}
                  {e.event ? `. Event (${e.event.roll}): ${e.event.name}` : ''}
                  {e.defendersLost ? `. Defenders lost: ${e.defendersLost}` : ''}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className={styles.row}>
          <button type="button" className={styles.btnDanger} onClick={remove}>
            Remove this Bastion
          </button>
        </div>
      </div>
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </Card>
  );
}
