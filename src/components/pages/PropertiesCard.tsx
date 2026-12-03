import { useState } from 'react';
import { Castle } from 'lucide-react';
import type { Character } from '../../types/character';
import type { DmBastionOrderEntry } from '../../types/dm';
import { MAX_BASTION_DEFENDERS, MAX_BASTION_FACILITIES } from '../../logic/dm-bastion';
import {
  addBasicFacilityCost,
  basicFacility,
  facilityFromCatalog,
  levelAllows,
  ordersForFacility,
  specialFacilityCount,
} from '../../logic/dm-bastion-facilities';
import {
  BASTION_MIN_LEVEL,
  addPlayerFacility,
  bastionOf,
  bastionsEnabled,
  recordPlayerBastionTurn,
  removePlayerFacility,
  restorePlayerFacility,
  setPlayerFacilityNote,
  updatePlayerBastion,
} from '../../logic/player-bastion';
import {
  BASIC_FACILITIES,
  FACILITY_SPACE,
  SPECIAL_FACILITIES,
  SPECIAL_FACILITIES_TABLE_PAGE,
  specialFacilityById,
} from '../../data/dmg-bastions/facilities';
import type { FacilitySpace } from '../../data/dmg-bastions/facilities';
import { BASTION_ORDERS, orderById } from '../../data/dmg-bastions/orders';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import { BastionTurn } from '../dm/BastionTurn';
// The Bastion forms are the DM page's: same fields, same look, so a Bastion reads the same on both sides.
import styles from '../dm/dm.module.css';

export interface PropertiesCardProps {
  character: Character;
  onChange: (next: Character) => void;
  onNotify?: (message: string) => void;
}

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

/**
 * Properties (player improvements O29): the character's own Bastion (DMG 2024 chapter 8), shown on Inventory only
 * while the optional Bastions house rule is on (Settings > This character). It reuses the DM side's catalog, event
 * table and turn panel, so the rules are the same on both sides.
 */
export function PropertiesCard({ character, onChange, onNotify }: PropertiesCardProps) {
  const undoToast = useUndoToast();
  const [facilityName, setFacilityName] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [basicName, setBasicName] = useState<(typeof BASIC_FACILITIES)[number]>('Bedroom');
  const [basicSpace, setBasicSpace] = useState<FacilitySpace>('cramped');
  const [mode, setMode] = useState<'maintain' | 'orders'>('maintain');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  if (!bastionsEnabled(character)) return null;

  const bastion = bastionOf(character);
  const level = character.level;
  const basic = bastion.facilities.filter((f) => f.kind === 'basic');
  const special = bastion.facilities.filter((f) => f.kind === 'special');
  const count = specialFacilityCount({ facilities: bastion.facilities, level });
  const full = bastion.facilities.length >= MAX_BASTION_FACILITIES;
  const orders: DmBastionOrderEntry[] = special.flatMap((f) => {
    const order = chosen[f.id];
    return order && ordersForFacility(f).includes(order as never) ? [{ facilityName: f.name, order }] : [];
  });

  const addCatalogFacility = () => {
    const record = facilityFromCatalog(catalogId, crypto.randomUUID());
    if (!record) return;
    onChange(addPlayerFacility(character, record));
    setCatalogId('');
  };
  const addTyped = () => {
    const name = facilityName.trim();
    if (name === '') return;
    onChange(addPlayerFacility(character, { id: crypto.randomUUID(), name, kind: 'special', note: '' }));
    setFacilityName('');
  };
  const removeFacility = (id: string) => {
    const at = bastion.facilities.findIndex((f) => f.id === id);
    const facility = bastion.facilities[at];
    if (!facility) return;
    onChange(removePlayerFacility(character, id));
    undoToast.show(`${facility.name} removed`, facility, at, (item, i) => {
      onChange(restorePlayerFacility(character, item as typeof facility, i));
    });
  };

  const facilityItem = (f: (typeof bastion.facilities)[number]) => (
    <li key={f.id} className={styles.row} data-testid="property-facility">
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
            if (e.currentTarget.value !== f.note) onChange(setPlayerFacilityNote(character, f.id, e.currentTarget.value));
          }}
        />
      </label>
      <button type="button" className={styles.btnDanger} onClick={() => removeFacility(f.id)}>
        Remove
      </button>
    </li>
  );

  return (
    <Card id="inventory-section-properties">
      <SectionHeader icon={Castle} title="Properties" />
      <div className={styles.stack} data-testid="properties-card">
        <p className={styles.muted}>
          Your Bastion (optional rule, DMG 2024 chapter 8). A character gains a Bastion at level {BASTION_MIN_LEVEL}; a
          Bastion turn happens every 7 days of in-game time (pp.333-334). Bastion events happen when the Maintain order is
          issued.
          {level < BASTION_MIN_LEVEL ? ` You are level ${level}, so ask your DM before using it yet.` : ''}
        </p>
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Bastion&apos;s name</span>
            <input
              key={`name-${bastion.name}`}
              className={styles.input}
              defaultValue={bastion.name}
              maxLength={80}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                if (v === '') e.currentTarget.value = bastion.name;
                else if (v !== bastion.name) onChange(updatePlayerBastion(character, { name: v }));
              }}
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
              aria-label="Bastion Defenders"
              onChange={(e) => onChange(updatePlayerBastion(character, { defenders: Number.parseInt(e.target.value, 10) || 0 }))}
            />
          </label>
          <span data-testid="bastion-turn-counter">
            Bastion turns taken: <strong>{bastion.turns}</strong>
          </span>
        </div>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Hirelings</span>
          <textarea
            key="hirelings"
            className={styles.textareaShort}
            defaultValue={bastion.hirelings}
            maxLength={2000}
            aria-label="Bastion hirelings"
            onBlur={(e) => {
              if (e.currentTarget.value !== bastion.hirelings) onChange(updatePlayerBastion(character, { hirelings: e.currentTarget.value }));
            }}
          />
        </label>

        <h3 className={styles.fieldLabel}>Facilities</h3>
        <p className={styles.muted}>
          Special facilities:{' '}
          <CalculatedValue label="Special facilities allowed at this level" breakdown={count.allowed}>
            {count.used} of {count.allowed.total}
          </CalculatedValue>{' '}
          (DMG 2024 p.335). A Bastion starts with two free basic facilities, one Cramped and one Roomy.
        </p>
        {bastion.facilities.length === 0 ? (
          <p className={styles.muted}>No facilities yet.</p>
        ) : (
          <>
            {basic.length > 0 && (
              <ul className={styles.stack} aria-label="Basic facilities">
                {basic.map(facilityItem)}
              </ul>
            )}
            {special.length > 0 && (
              <ul className={styles.stack} aria-label="Special facilities">
                {special.map(facilityItem)}
              </ul>
            )}
          </>
        )}
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldLg}`}>
            <span className={styles.fieldLabel}>Special facility from the book</span>
            <select
              className={styles.input}
              value={catalogId}
              aria-label="Special facility to add"
              onChange={(e) => setCatalogId(e.target.value)}
            >
              <option value="">Choose a facility</option>
              {SPECIAL_FACILITIES.map((f) => (
                <option key={f.id} value={f.id} disabled={!levelAllows(f, level)}>
                  {`${f.name} (level ${f.level}, ${FACILITY_SPACE[f.space].label}, ${f.order})`}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.btn} disabled={catalogId === '' || full} onClick={addCatalogFacility}>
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
              aria-label="Basic facility to add"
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
            <select className={styles.input} value={basicSpace} aria-label="Basic facility space" onChange={(e) => setBasicSpace(e.target.value as FacilitySpace)}>
              {(Object.keys(FACILITY_SPACE) as FacilitySpace[]).map((s) => (
                <option key={s} value={s}>
                  {`${FACILITY_SPACE[s].label} (${FACILITY_SPACE[s].squares} squares)`}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={styles.btn}
            disabled={full}
            onClick={() => onChange(addPlayerFacility(character, basicFacility(basicName, basicSpace, crypto.randomUUID())))}
          >
            Add basic facility
          </button>
          <span className={styles.muted}>{`Adding later costs ${addBasicFacilityCost(basicSpace).gp.toLocaleString('en-US')} GP and ${addBasicFacilityCost(basicSpace).days} days (DMG 2024 p.335).`}</span>
        </div>
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Other special facility (name)</span>
            <input
              className={styles.input}
              value={facilityName}
              maxLength={80}
              aria-label="New facility name"
              onChange={(e) => setFacilityName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTyped();
                }
              }}
            />
          </label>
          <button type="button" className={styles.btn} disabled={facilityName.trim() === '' || full} onClick={addTyped}>
            Add facility
          </button>
        </div>

        <h3 className={styles.fieldLabel}>Bastion turn</h3>
        <div className={styles.row} role="radiogroup" aria-label="Bastion turn type">
          <label className={styles.row}>
            <input type="radio" name="bastion-mode" checked={mode === 'maintain'} onChange={() => setMode('maintain')} />
            Maintain order (whole Bastion, rolls an event)
          </label>
          <label className={styles.row}>
            <input type="radio" name="bastion-mode" checked={mode === 'orders'} onChange={() => setMode('orders')} />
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
          onRecord={(input) => onChange(recordPlayerBastionTurn(character, input))}
          onNotify={(text) => onNotify?.(text)}
          orders={orders}
          maintain={mode === 'maintain'}
          onRecorded={() => setChosen({})}
        />
        {bastion.log.length > 0 && (
          <>
            <h3 className={styles.fieldLabel}>Turn log</h3>
            <ul className={styles.logList} aria-label="Bastion turn log">
              {[...bastion.log].reverse().map((e) => (
                <li key={e.id}>
                  {e.maintain ? 'Maintain' : e.orders.map((o) => `${o.order} at ${o.facilityName}`).join('; ')}
                  {e.event ? `. Event (${e.event.roll}): ${e.event.name}` : ''}
                  {e.defendersLost ? `. Defenders lost: ${e.defendersLost}` : ''}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </Card>
  );
}
