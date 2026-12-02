import { useState } from 'react';
import { Table2 } from 'lucide-react';
import type { DmTable, DmTableRow } from '../../types/dm';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import {
  MAX_TABLES,
  MAX_TABLE_ROWS,
  MAX_TABLE_SIDES,
  blankTable,
  deleteTable,
  numberRows,
  restoreTable,
  rollLine,
  rollTable,
  rowWeight,
  saveTable,
  tablesOf,
  validateTable,
  weightBreakdown,
  type TableRollResult,
} from '../../logic/dm-tables';
import { clockNow } from '../../logic/dm-mode';
import { createDefaultRng } from '../../logic/random';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import { AddToSessionNoteButton } from './GeneratorActions';
import styles from './dm.module.css';

type OkRoll = Extract<TableRollResult, { ok: true }>;
interface HistoryEntry {
  table: DmTable;
  result: OkRoll;
}

const HISTORY_LIMIT = 5;

/** Parse a typed whole number; an empty or invalid box means "not set". */
function wholeNumber(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const n = Math.trunc(Number(text));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * "My tables": random tables the Dungeon Master writes and rolls (DMG 2024 ch.3 "Random Encounters"). A list table
 * picks by weight, a die table rolls a die and reads the row whose typed range holds the result. Nothing is
 * pre-filled: the book prints no sample table to copy.
 */
export function CustomTablesCard({
  dm,
  onNotify,
  initialTableId,
}: {
  dm: DmApi;
  onNotify: (text: string) => void;
  /** A table to open selected (handed over by a palette search result); give the card a new key to select another. */
  initialTableId?: string;
}) {
  const campaign = activeCampaign(dm.data);
  const tables = tablesOf(campaign);
  const [selectedId, setSelectedId] = useState<string | null>(initialTableId ?? null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const undoToast = useUndoToast();

  if (!campaign) return null;
  const selected = tables.find((t) => t.id === selectedId) ?? null;
  const problems = selected ? validateTable(selected) : [];
  const latest = history[0];

  const save = (table: DmTable) => dm.update((d) => saveTable(d, campaign.id, table, clockNow()));
  const patchRow = (table: DmTable, index: number, patch: Partial<DmTableRow>) => {
    const rows = table.rows.map((r, i) => (i === index ? { ...r, ...patch } : r));
    save({ ...table, rows });
  };
  const create = (mode: 'list' | 'die') => {
    if (tables.length >= MAX_TABLES) {
      onNotify(`You can keep up to ${MAX_TABLES} tables in a campaign.`);
      return;
    }
    const table = blankTable(crypto.randomUUID(), mode);
    save(table);
    setSelectedId(table.id);
  };
  const roll = (table: DmTable) => {
    const result = rollTable(table, createDefaultRng());
    if (!result.ok) {
      onNotify(result.errors[0]);
      return;
    }
    setHistory((cur) => [{ table, result }, ...cur].slice(0, HISTORY_LIMIT));
  };
  const remove = (table: DmTable) => {
    const index = tables.findIndex((t) => t.id === table.id);
    dm.update((d) => deleteTable(d, campaign.id, table.id, clockNow()));
    setSelectedId(null);
    undoToast.show(`"${table.name}" deleted`, table, index, (item, at) => {
      dm.update((d) => restoreTable(d, campaign.id, item as DmTable, at, clockNow()));
      setSelectedId((item as DmTable).id);
    });
  };

  return (
    <Card>
      <SectionHeader icon={Table2} title="My tables" />
      <p className={styles.muted}>
        Write your own random tables and roll them. A list table picks a row by weight; a die table rolls a die and uses the
        rolls you give each row.
      </p>
      <div className={styles.row}>
        <button type="button" className={styles.btnPrimary} onClick={() => create('list')}>
          New list table
        </button>
        <button type="button" className={styles.btn} onClick={() => create('die')}>
          New die table
        </button>
      </div>
      {tables.length === 0 ? (
        <p className={styles.muted}>No tables yet.</p>
      ) : (
        <div className={styles.row} role="group" aria-label="Your tables">
          {tables.map((t) => (
            <button
              key={t.id}
              type="button"
              className={t.id === selectedId ? styles.btnPrimary : styles.btn}
              aria-pressed={t.id === selectedId}
              onClick={() => setSelectedId(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className={styles.stack} data-testid="custom-table-editor">
          <div className={styles.row}>
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Table name</span>
              <input
                className={styles.input}
                value={selected.name}
                maxLength={60}
                onChange={(e) => save({ ...selected, name: e.target.value })}
              />
            </label>
            {selected.mode === 'die' && (
              <label className={`${styles.field} ${styles.fieldXs}`}>
                <span className={styles.fieldLabel}>Die sides</span>
                <input
                  className={styles.input}
                  type="number"
                  min={2}
                  max={MAX_TABLE_SIDES}
                  value={selected.sides ?? ''}
                  onChange={(e) => save({ ...selected, sides: wholeNumber(e.target.value) })}
                />
              </label>
            )}
          </div>

          <ul className={styles.stack} aria-label="Rows">
            {selected.rows.map((row, i) => (
              <li key={i} className={styles.row}>
                <label className={`${styles.field} ${styles.fieldLg}`}>
                  <span className={styles.fieldLabel}>Row {i + 1}</span>
                  <input
                    className={styles.input}
                    value={row.text}
                    maxLength={200}
                    onChange={(e) => patchRow(selected, i, { text: e.target.value })}
                  />
                </label>
                {selected.mode === 'list' ? (
                  <label className={`${styles.field} ${styles.fieldXs}`}>
                    <span className={styles.fieldLabel}>Weight</span>
                    <input
                      className={styles.input}
                      type="number"
                      min={1}
                      value={row.weight ?? ''}
                      placeholder="1"
                      onChange={(e) => patchRow(selected, i, { weight: wholeNumber(e.target.value) })}
                    />
                  </label>
                ) : (
                  <>
                    <label className={`${styles.field} ${styles.fieldXs}`}>
                      <span className={styles.fieldLabel}>From</span>
                      <input
                        className={styles.input}
                        type="number"
                        min={1}
                        value={row.from ?? ''}
                        onChange={(e) => patchRow(selected, i, { from: wholeNumber(e.target.value) })}
                      />
                    </label>
                    <label className={`${styles.field} ${styles.fieldXs}`}>
                      <span className={styles.fieldLabel}>To</span>
                      <input
                        className={styles.input}
                        type="number"
                        min={1}
                        value={row.to ?? ''}
                        onChange={(e) => patchRow(selected, i, { to: wholeNumber(e.target.value) })}
                      />
                    </label>
                  </>
                )}
                <button
                  type="button"
                  className={styles.btn}
                  aria-label={`Remove row ${i + 1}`}
                  onClick={() => save({ ...selected, rows: selected.rows.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.row}>
            <button
              type="button"
              className={styles.btn}
              disabled={selected.rows.length >= MAX_TABLE_ROWS}
              onClick={() => save({ ...selected, rows: [...selected.rows, { text: '' }] })}
            >
              Add row
            </button>
            {selected.mode === 'die' && (
              <button type="button" className={styles.btn} onClick={() => save(numberRows(selected))}>
                Number rows 1, 2, 3...
              </button>
            )}
            {selected.mode === 'list' && selected.rows.length > 0 && (
              <span className={styles.muted}>
                <CalculatedValue label="Total weight" breakdown={weightBreakdown(selected)}>
                  Total weight {weightBreakdown(selected).total}
                </CalculatedValue>
                {selected.rows.some((r) => rowWeight(r) > 1) ? '' : ' (every row counts once)'}
              </span>
            )}
          </div>

          {problems.length > 0 && (
            <ul className={styles.error} aria-label="Problems with this table">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}

          <div className={styles.row}>
            <button type="button" className={styles.btnPrimary} disabled={problems.length > 0} onClick={() => roll(selected)}>
              Roll
            </button>
            <button type="button" className={styles.btnDanger} onClick={() => remove(selected)}>
              Delete table
            </button>
          </div>
        </div>
      )}

      {latest && (
        <div className={styles.stack} aria-live="polite" data-testid="custom-table-result">
          <strong>
            {latest.table.name}: {latest.result.text}
          </strong>
          <span className={styles.muted}>
            {latest.table.mode === 'die' ? `d${latest.table.sides} rolled ${latest.result.roll}` : `Row ${latest.result.rowIndex + 1}`}
          </span>
          <div className={styles.row}>
            <AddToSessionNoteButton dm={dm} onNotify={onNotify} text={rollLine(latest.table, latest.result)} />
          </div>
          {history.length > 1 && (
            <ul aria-label="Earlier rolls" className={styles.muted}>
              {history.slice(1).map((h, i) => (
                <li key={i}>{rollLine(h.table, h.result)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </Card>
  );
}
