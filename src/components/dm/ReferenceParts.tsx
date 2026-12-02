/**
 * Shared pieces of the DM Reference page: a plain data table, the entry action buttons (copy, add to session note,
 * add to encounter) and the search row. Nothing here computes a number, so there is no calculated-totals breakdown.
 */
import { useState } from 'react';
import { Copy } from 'lucide-react';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { addHazardToEncounter } from '../../logic/dm-reference';
import { clockNow } from '../../logic/dm-mode';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { copyResultText, copyText } from './copyText';
import { AddToSessionNoteButton } from './GeneratorActions';
import styles from './dm.module.css';
import pr from './prices.module.css';

export interface RefTable {
  caption: string;
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}

export function RefTableView({ table }: { table: RefTable }) {
  return (
    <div className={pr.tableWrap}>
      <table className={pr.table}>
        <caption className={styles.muted}>{table.caption}</caption>
        <thead>
          <tr>
            {table.headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface EntryActionsProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  name: string;
  text: string;
  /** When set, shows "Add to encounter" and adds the entry as this kind of combatant. */
  combatantKind?: 'Hazard' | 'Trap';
}

export function EntryActions({ dm, onNotify, name, text, combatantKind }: EntryActionsProps) {
  const campaign = activeCampaign(dm.data);
  const [asking, setAsking] = useState(false);
  const copy = async () => onNotify(copyResultText(await copyText(text)));
  const attempt = (createIfNone: boolean) => {
    if (!combatantKind) return;
    const now = clockNow();
    const r = addHazardToEncounter(dm.data, { name }, combatantKind, { combatant: crypto.randomUUID(), encounter: crypto.randomUUID() }, now, createIfNone);
    if (r.ok) {
      dm.replace(r.data);
      onNotify(`${name} added to ${r.encounterCreated ? 'the new encounter ' : ''}"${r.encounterName}". Set its Initiative count there.`);
    } else if (r.reason === 'no-encounter') {
      setAsking(true);
    } else {
      onNotify(r.error);
    }
  };
  return (
    <div className={styles.row}>
      <button type="button" className={styles.btn} onClick={copy} aria-label={`Copy ${name}`}>
        <Copy size={16} aria-hidden="true" /> Copy text
      </button>
      <AddToSessionNoteButton dm={dm} onNotify={onNotify} text={text} />
      {combatantKind && (
        <button type="button" className={styles.btn} onClick={() => attempt(false)} disabled={!campaign} aria-label={`Add ${name} to encounter`}>
          Add to encounter
        </button>
      )}
      {asking && (
        <ConfirmDialog
          title="No open encounter"
          message={`There is no open encounter. Create a new one and add ${name} to it?`}
          confirmLabel="Create and add"
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            attempt(true);
          }}
        />
      )}
    </div>
  );
}

interface SearchRowProps {
  query: string;
  onQuery: (q: string) => void;
  label: string;
  /** Optional severity filter. */
  severity?: { value: string; onChange: (v: string) => void };
  count: number;
}

export function SearchRow({ query, onQuery, label, severity, count }: SearchRowProps) {
  return (
    <>
      <div className={pr.filters}>
        <label className={`${styles.field} ${pr.grow}`}>
          <span className={styles.fieldLabel}>{label}</span>
          <input className={styles.input} type="search" value={query} onChange={(e) => onQuery(e.target.value)} />
        </label>
        {severity && (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Severity</span>
            <select className={styles.input} value={severity.value} onChange={(e) => severity.onChange(e.target.value)}>
              <option value="">All</option>
              <option value="nuisance">Nuisance</option>
              <option value="deadly">Deadly</option>
            </select>
          </label>
        )}
      </div>
      <p className={styles.muted} aria-live="polite" data-testid="result-count">
        {count === 0 ? 'No matches.' : `${count} shown.`}
      </p>
    </>
  );
}
