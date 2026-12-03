import { useState } from 'react';
import { Castle } from 'lucide-react';
import type { DmBastion, DmCampaign } from '../../types/dm';
import type { DmApi } from './dmApi';
import {
  MAX_BASTION_DEFENDERS,
  MAX_BASTION_FACILITIES,
  addBastionFacility,
  removeBastion,
  recordBastionTurn,
  removeBastionFacility,
  restoreBastionFacility,
  setFacilityNote,
  turnText,
  updateBastion,
} from '../../logic/dm-bastion';
import { appendToLatestSession } from '../../logic/dm-journal';
import { clockOf } from '../../logic/dm-clock';
import { clockNow } from '../../logic/dm-mode';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import { BastionTurn } from './BastionTurn';
import { BASTION_ORDERS, orderById } from '../../data/dmg-bastions/orders';
import {
  BASIC_FACILITIES,
  FACILITY_SPACE,
  SPECIAL_FACILITIES,
  SPECIAL_FACILITIES_TABLE_PAGE,
  specialFacilityById,
} from '../../data/dmg-bastions/facilities';
import type { FacilitySpace } from '../../data/dmg-bastions/facilities';
import {
  addBasicFacilityCost,
  basicFacility,
  facilityFromCatalog,
  levelAllows,
  ordersForFacility,
  specialFacilityCount,
} from '../../logic/dm-bastion-facilities';
import type { DmBastionOrderEntry } from '../../types/dm';
import styles from './dm.module.css';
/** What the book prints about a special facility, shown before it is added. The description text is in the book. */
function CatalogDetail({ id }: { id: string }) {
  const f = specialFacilityById(id);
  if (!f) return null;
  return (
    <p className={styles.muted} data-testid="catalog-detail">
      {`${f.name}: level ${f.level}. Prerequisite: ${f.prerequisite ?? 'None'}${f.orderPrerequisites ? ' (certain orders have additional prerequisites)' : ''}. Space: ${FACILITY_SPACE[f.space].label}. Hirelings: ${f.hirelings}. Order: ${orderById(f.order)?.name ?? f.order}. Read its description on DMG 2024 p.${f.page}; the table is on p.${SPECIAL_FACILITIES_TABLE_PAGE}.`}
    </p>
  );
}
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
  const [catalogId, setCatalogId] = useState('');
  const [basicName, setBasicName] = useState<(typeof BASIC_FACILITIES)[number]>('Bedroom');
  const [basicSpace, setBasicSpace] = useState<FacilitySpace>('cramped');
  const [mode, setMode] = useState<'maintain' | 'orders'>('maintain');
  // The order chosen for each special facility on the turn being prepared (facility id -> order id).
  const [chosen, setChosen] = useState<Record<string, string>>({});  const clock = clockOf(campaign);
  const basic = bastion.facilities.filter((f) => f.kind === 'basic');
  const special = bastion.facilities.filter((f) => f.kind === 'special');
  const patch = (p: Parameters<typeof updateBastion>[3]) => dm.update((d) => updateBastion(d, campaign.id, bastion.id, p, clockNow()));
  const index = (campaign.ext?.bastions ?? []).findIndex((b) => b.id === bastion.id);
  const remove = () => {
    dm.update((d) => removeBastion(d, campaign.id, bastion.id, clockNow()));
    onRemoved(bastion, index);
  };
  const addCatalogFacility = () => {
    const record = facilityFromCatalog(catalogId, crypto.randomUUID());
    if (!record) return;
    dm.update((d) => addBastionFacility(d, campaign.id, bastion.id, record, clockNow()));
    setCatalogId('');
  };
  const addBasic = () => {
    const record = basicFacility(basicName, basicSpace, crypto.randomUUID());
    dm.update((d) => addBastionFacility(d, campaign.id, bastion.id, record, clockNow()));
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
  const count = specialFacilityCount(bastion);
  const orders: DmBastionOrderEntry[] = special.flatMap((f) => {
    const order = chosen[f.id];
    return order && ordersForFacility(f).includes(order as never) ? [{ facilityName: f.name, order }] : [];
  });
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
        <p className={styles.muted}>
          Special facilities:{' '}
          <CalculatedValue label="Special facilities allowed at this level" breakdown={count.allowed}>
            {count.used} of {count.allowed.total}
          </CalculatedValue>{' '}
          (DMG 2024 p.335). A Bastion starts with two free basic facilities, one Cramped and one Roomy.
        </p>        {bastion.facilities.length === 0 ? (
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
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldLg}`}>
            <span className={styles.fieldLabel}>Special facility from the book</span>
            <select
              className={styles.input}
              value={catalogId}
              aria-label={`${bastion.name} special facility to add`}
              onChange={(e) => setCatalogId(e.target.value)}
            >
              <option value="">Choose a facility</option>
              {SPECIAL_FACILITIES.map((f) => (
                <option key={f.id} value={f.id} disabled={!levelAllows(f, bastion.level)}>
                  {`${f.name} (level ${f.level}, ${FACILITY_SPACE[f.space].label}, ${f.order})`}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.btn} disabled={catalogId === '' || bastion.facilities.length >= MAX_BASTION_FACILITIES} onClick={addCatalogFacility}>
            Add special facility
          </button>
        </div>
        {catalogId !== '' && <CatalogDetail id={catalogId} />}
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Basic facility</span>
            <select
              className={styles.input}
              value={basicName}
              aria-label={`${bastion.name} basic facility to add`}
              onChange={(e) => setBasicName(e.target.value as (typeof BASIC_FACILITIES)[number])}
            >
              {BASIC_FACILITIES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Space</span>
            <select className={styles.input} value={basicSpace} aria-label={`${bastion.name} basic facility space`} onChange={(e) => setBasicSpace(e.target.value as FacilitySpace)}>
              {(Object.keys(FACILITY_SPACE) as FacilitySpace[]).map((s) => (
                <option key={s} value={s}>
                  {`${FACILITY_SPACE[s].label} (${FACILITY_SPACE[s].squares} squares)`}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.btn} disabled={bastion.facilities.length >= MAX_BASTION_FACILITIES} onClick={addBasic}>
            Add basic facility
          </button>
          <span className={styles.muted}>{`Adding later costs ${addBasicFacilityCost(basicSpace).gp.toLocaleString('en-US')} GP and ${addBasicFacilityCost(basicSpace).days} days (DMG 2024 p.335).`}</span>
        </div>
        <h3 className={styles.fieldLabel}>Bastion turn</h3>
        <div className={styles.row} role="radiogroup" aria-label={`${bastion.name} turn type`}>
          <label className={styles.row}>
            <input type="radio" name={`mode-${bastion.id}`} checked={mode === 'maintain'} onChange={() => setMode('maintain')} />
            Maintain order (whole Bastion, rolls an event)
          </label>
          <label className={styles.row}>
            <input type="radio" name={`mode-${bastion.id}`} checked={mode === 'orders'} onChange={() => setMode('orders')} />
            Orders to special facilities
          </label>
        </div>
        {mode === 'orders' && (
          <div className={styles.stack}>
            {special.length === 0 && <p className={styles.muted}>Add a special facility to give it an order.</p>}
            {special.map((f) => (
              <label key={f.id} className={`${styles.field} ${styles.fieldMd}`}>
                <span className={styles.fieldLabel}>{f.name}</span>
                <select
                  className={styles.input}
                  value={chosen[f.id] ?? ''}
                  aria-label={`${f.name} order`}
                  onChange={(e) => setChosen((cur) => ({ ...cur, [f.id]: e.target.value }))}
                >
                  <option value="">No order</option>
                  {ordersForFacility(f).map((o) => (
                    <option key={o} value={o}>
                      {orderById(o)?.name ?? o}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <details>
              <summary>What the orders do (DMG 2024 p.336)</summary>
              <ul className={styles.stack}>
                {BASTION_ORDERS.map((o) => (
                  <li key={o.id}>
                    <strong>{o.name}.</strong> {o.text}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
        <BastionTurn
          bastion={bastion}
          onRecord={(input) => dm.update((d) => recordBastionTurn(d, campaign.id, bastion.id, input))}
          onSaveToJournal={() => {
            const lastEntry = bastion.log.at(-1);
            if (!lastEntry) return;
            const result = appendToLatestSession(dm.data, campaign.id, turnText(bastion, lastEntry), crypto.randomUUID(), clockNow());
            dm.replace(result.data);
            onNotify(`Added to ${result.created ? 'the new session note' : 'session note'} "${result.title}".`);
          }}
          onNotify={onNotify}
          orders={orders}
          maintain={mode === 'maintain'}
          onRecorded={() => setChosen({})}
        />        {bastion.log.length > 0 && (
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
