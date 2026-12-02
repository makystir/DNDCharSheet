import { useState } from 'react';
import type { DmBastion, DmBastionOrderEntry } from '../../types/dm';
import type { DmApi } from './dmApi';
import type { BastionEvent } from '../../data/dmg-bastions/events';
import {
  bastionEventEntry,
  recordBastionTurn,
  resolveRequestForAid,
  rollBastionEvent,
  rollEventDetails,
  turnText,
} from '../../logic/dm-bastion';
import { appendToLatestSession } from '../../logic/dm-journal';
import { clockNow } from '../../logic/dm-mode';
import { createDefaultRng } from '../../logic/random';
import { orderById } from '../../data/dmg-bastions/orders';
import styles from './dm.module.css';
/** One step of the event chain: Extraordinary Opportunity can roll again, so a turn can hold more than one. */
interface EventStep {
  roll: number;
  event: BastionEvent;
  lines: string[];
}
interface Pending {
  steps: EventStep[];
  defendersLost: number;
  defendersGained: number;
  /** A choice is still open (send Defenders on a Request for Aid, or seize an Extraordinary Opportunity). */
  choice?: 'aid' | 'opportunity';
}
interface BastionTurnProps {
  dm: DmApi;
  campaignId: string;
  bastion: DmBastion;
  onNotify: (text: string) => void;
  /** Orders chosen for the turn (empty when the Maintain order is issued). */
  orders: DmBastionOrderEntry[];
  /** True when the Maintain order is issued to the whole Bastion. */
  maintain: boolean;
  /** Called after a turn is recorded, so the card can clear its chosen orders. */
  onRecorded?: () => void;
}
/**
 * The turn panel of one Bastion (DMG 2024 ch. 8, "Bastion Turns", "Orders", "Bastion Events"): rolls the 1d100 event
 * when the Maintain order is issued, shows the printed event text and the dice it calls for, then records the turn.
 */
export function BastionTurn({ dm, campaignId, bastion, onNotify, orders, maintain, onRecorded }: BastionTurnProps) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [armoryStocked, setArmoryStocked] = useState(false);
  const [walled, setWalled] = useState(false);
  const [sent, setSent] = useState('1');
  const special = bastion.facilities.filter((f) => f.kind === 'special').map((f) => f.name);
  const ctx = (defenders: number) => ({ defenders, armoryStocked, walled, specialFacilities: special });
  const rollEvent = () => {
    const rng = createDefaultRng();
    const first = rollBastionEvent(rng);
    const res = rollEventDetails(first.event, rng, ctx(bastion.defenders));
    setPending({
      steps: [{ roll: first.roll, event: first.event, lines: res.lines }],
      defendersLost: res.defendersLost,
      defendersGained: res.defendersGained,
      choice: res.choice,
    });
  };
  const seize = () => {
    if (!pending) return;
    const rng = createDefaultRng();
    const next = rollBastionEvent(rng, 'extraordinary-opportunity');
    const res = rollEventDetails(next.event, rng, ctx(Math.max(0, bastion.defenders - pending.defendersLost)));
    const steps = pending.steps.map((s, i) =>
      i === pending.steps.length - 1 ? { ...s, lines: [...s.lines, 'Seized: 500 GP paid. The DM rolls again on the Bastion Events table.'] } : s,
    );
    setPending({
      steps: [...steps, { roll: next.roll, event: next.event, lines: res.lines }],
      defendersLost: pending.defendersLost + res.defendersLost,
      defendersGained: pending.defendersGained + res.defendersGained,
      choice: res.choice,
    });
  };
  const decline = () => {
    if (!pending) return;
    const steps = pending.steps.map((s, i) =>
      i === pending.steps.length - 1 ? { ...s, lines: [...s.lines, "Declined: no money is paid and nothing else happens."] } : s,
    );
    setPending({ ...pending, steps, choice: undefined });
  };
  const sendForAid = () => {
    if (!pending) return;
    const available = Math.max(0, bastion.defenders - pending.defendersLost);
    const res = resolveRequestForAid(createDefaultRng(), Number.parseInt(sent, 10) || 0, available);
    const steps = pending.steps.map((s, i) => (i === pending.steps.length - 1 ? { ...s, lines: [...s.lines, ...res.lines] } : s));
    setPending({ ...pending, steps, defendersLost: pending.defendersLost + res.defendersLost, choice: undefined });
  };
  const declineAid = () => {
    if (!pending) return;
    const steps = pending.steps.map((s, i) =>
      i === pending.steps.length - 1 ? { ...s, lines: [...s.lines, 'You chose not to help: nothing else happens.'] } : s,
    );
    setPending({ ...pending, steps, choice: undefined });
  };
  const record = () => {
    const now = clockNow();
    const id = crypto.randomUUID();
    const first = pending?.steps[0];
    const event =
      pending && first
        ? bastionEventEntry(
            first.roll,
            first.event,
            pending.steps.flatMap((s, i) => (i === 0 ? s.lines : [`Rolled again (1d100 = ${s.roll}): ${s.event.name}.`, ...s.lines])),
          )
        : undefined;
    if (event && pending && pending.steps.length > 1) event.name = pending.steps.map((s) => s.event.name).join(', then ');
    dm.update((d) =>
      recordBastionTurn(d, campaignId, bastion.id, {
        id,
        now,
        maintain,
        orders,
        event,
        defendersLost: pending?.defendersLost,
        defendersGained: pending?.defendersGained,
      }),
    );
    setPending(null);
    onRecorded?.();
    onNotify(`Bastion turn recorded for ${bastion.name}.`);
  };
  const lastEntry = bastion.log.at(-1);
  const saveToJournal = () => {
    if (!lastEntry) return;
    const result = appendToLatestSession(dm.data, campaignId, turnText(bastion, lastEntry), crypto.randomUUID(), clockNow());
    dm.replace(result.data);
    onNotify(`Added to ${result.created ? 'the new session note' : 'session note'} "${result.title}".`);
  };
  const open = pending?.choice !== undefined;
  const canRecord = maintain ? pending !== null && !open : orders.length > 0;
  return (
    <div className={styles.stack} data-testid="bastion-turn">
      {maintain && (
        <>
          <p className={styles.muted}>
            The Maintain order is issued to the whole Bastion, so no other orders are issued this turn. The DM rolls once on
            the Bastion Events table (DMG 2024 p.350).
          </p>
          <div className={styles.row}>
            <label className={styles.row}>
              <input type="checkbox" checked={armoryStocked} onChange={(e) => setArmoryStocked(e.target.checked)} />
              Armory is stocked (1d8 in place of each d6 for the Attack roll)
            </label>
            <label className={styles.row}>
              <input type="checkbox" checked={walled} onChange={(e) => setWalled(e.target.checked)} />
              Completely enclosed by defensive walls (two fewer dice)
            </label>
          </div>
          <div className={styles.row}>
            <button type="button" className={styles.btnPrimary} onClick={rollEvent} disabled={open}>
              {pending ? 'Roll the event again' : 'Roll Bastion event (1d100)'}
            </button>
          </div>
        </>
      )}
      {pending?.steps.map((s, i) => (
        <div key={`${s.roll}-${i}`} className={styles.dashItem} data-testid="bastion-event">
          <span className={styles.fieldLabel}>
            {`1d100 = ${s.roll}: ${s.event.name}`}
          </span>
          <p className={styles.dashText}>{s.event.text}</p>
          {s.lines.map((line, j) => (
            <p key={j} className={styles.dashText}>
              {line}
            </p>
          ))}
          <span className={styles.muted}>{`DMG 2024 p.${s.event.page}`}</span>
        </div>
      ))}
      {pending?.choice === 'opportunity' && (
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={seize}>
            Seize it (pay 500 GP) and roll again
          </button>
          <button type="button" className={styles.btn} onClick={decline}>
            Decline
          </button>
        </div>
      )}
      {pending?.choice === 'aid' && (
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldXs}`}>
            <span className={styles.fieldLabel}>Defenders sent</span>
            <input
              type="number"
              className={styles.input}
              min={1}
              max={Math.max(1, bastion.defenders)}
              value={sent}
              onChange={(e) => setSent(e.target.value)}
              aria-label="Bastion Defenders sent"
            />
          </label>
          <button type="button" className={styles.btn} onClick={sendForAid}>
            Send Defenders and roll
          </button>
          <button type="button" className={styles.btn} onClick={declineAid}>
            Do not help
          </button>
        </div>
      )}
      {pending && (pending.defendersLost > 0 || pending.defendersGained > 0) && !open && (
        <p className={styles.muted}>
          {pending.defendersLost > 0 && `Recording will remove ${pending.defendersLost} Bastion ${pending.defendersLost === 1 ? 'Defender' : 'Defenders'} from the roster. `}
          {pending.defendersGained > 0 && `Recording will add ${pending.defendersGained} Bastion Defender.`}
        </p>
      )}
      <div className={styles.row}>
        <button type="button" className={styles.btnPrimary} onClick={record} disabled={!canRecord}>
          Record this turn
        </button>
        {lastEntry && (
          <button type="button" className={styles.btn} onClick={saveToJournal}>
            Add last turn to session note
          </button>
        )}
      </div>
      {!maintain && orders.length === 0 && <p className={styles.muted}>Choose at least one order below, or switch to Maintain.</p>}
      {!maintain && orders.length > 0 && (
        <ul className={styles.logList} aria-label="Orders for this turn">
          {orders.map((o, i) => (
            <li key={i}>{`${orderById(o.order)?.name ?? o.order}: ${o.facilityName}`}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
