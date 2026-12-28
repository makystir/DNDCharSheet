import { useState } from 'react';
import { Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import type { DamageType } from '../../data/damage-types';
import { createDefaultRng } from '../../logic/random';
import {
  resolveFeatureRoll,
  rollFeatureOption,
  type ClassSaveDc,
  type FeatureRollEntry,
  type FeatureRollOption,
  type FeatureRollResult,
} from '../../logic/feature-rolls';
import { formatSigned } from '../../logic/breakdown';
import { regainResource, spendResource, usesUnitLabel } from '../../logic/resources';
import { useDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { CalculatedValue } from '../shared/CalculatedValue';
import { DiceModeChip } from '../shared/DiceModeChip';
import { useRollLog } from '../shared/rollLogContext';
import styles from './FeatureRolls.module.css';

interface RollButtonProps {
  entry: FeatureRollEntry;
  option: FeatureRollOption;
  /** Called when a roll lands, so the row can spend the feature's use once (owner decision D-5). */
  onRolled?: () => void;
}

/**
 * One dice roll of a feature (damage or healing). The app rolls, or with the "I roll dice" preference it asks
 * for the dice total and adds the fixed amount. The result goes to the roll history. It never changes hit
 * points or targets; the row spends the feature's use when the roll lands.
 */
function FeatureRollButton({ entry, option, onRolled }: RollButtonProps) {
  const { logRoll } = useRollLog();
  const { mode } = useDiceEntryMode();
  const [type, setType] = useState<DamageType | undefined>(option.types?.[0]);
  const [result, setResult] = useState<FeatureRollResult | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const title = `${entry.name} ${option.label.toLowerCase()}`;
  const record = (r: FeatureRollResult) => {
    setResult(r);
    onRolled?.();
    setAsking(false);
    setError('');
    logRoll({
      name: title,
      total: r.total,
      natural: r.diceTotal,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
      kind: 'damage',
      detail: r.detail,
    });
  };
  const start = () => {
    if (mode === 'manual') {
      setResult(null);
      setTyped('');
      setAsking(true);
      return;
    }
    record(rollFeatureOption(option, type, createDefaultRng()));
  };
  const onRecord = () => {
    if (!/^\s*\d+\s*$/.test(typed)) {
      setError('Enter the dice total as a whole number.');
      return;
    }
    record(resolveFeatureRoll(option, type, Number.parseInt(typed, 10)));
  };
  const typeText = type ? ` ${type}` : '';
  return (
    <div className={styles.roll} role="group" aria-label={`${entry.name} ${option.label}`}>
      {option.types && option.types.length > 1 && (
        <label className={styles.field}>
          Damage type
          <select
            className={styles.select}
            value={type}
            onChange={(e) => {
              setType(e.target.value as DamageType);
              setResult(null);
            }}
          >
            {option.types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" className={styles.btn} aria-label={`Roll ${title}`} onClick={start}>
        <Dices size={14} aria-hidden="true" /> Roll {option.label.toLowerCase()}
      </button>
      <span className={styles.text}>
        <CalculatedValue label={`${title}, number of dice`} breakdown={option.count}>
          {option.count.total}
        </CalculatedValue>
        d{option.sides}
        {option.flat.components.length > 0 && (
          <>
            {' + '}
            <CalculatedValue label={`${title}, fixed amount`} breakdown={option.flat}>
              {option.flat.total}
            </CalculatedValue>
          </>
        )}
        {typeText}
        {option.halfOnSave ? ', half on a successful save' : ''}
      </span>
      {asking && (
        <span className={styles.entry}>
          <label className={styles.field}>
            Dice total ({option.count.total}d{option.sides})
            <input
              type="text"
              inputMode="numeric"
              className={styles.input}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <button type="button" className={styles.btn} onClick={onRecord}>
            Record
          </button>
          <button type="button" className={styles.btn} onClick={() => setAsking(false)}>
            Cancel
          </button>
          {error && (
            <span className={styles.error} role="alert">
              {error}
            </span>
          )}
        </span>
      )}
      {result && (
        <span className={styles.result} role="status" aria-live="polite">
          {option.label}:{' '}
          <CalculatedValue label={title} breakdown={result.breakdown}>
            {result.total}
          </CalculatedValue>
          {typeText}
          {result.half && (
            <>
              {'; on a successful save '}
              <CalculatedValue label={`${title} after a successful save`} breakdown={result.half}>
                {result.half.total}
              </CalculatedValue>
            </>
          )}
          . Not applied to hit points.
        </span>
      )}
    </div>
  );
}

export interface FeatureRollRowProps {
  character: Character;
  entry: FeatureRollEntry;
  onChange: (next: Character) => void;
}

/**
 * One feature: its save DC or spell attack, its rolls, and what it costs. The first roll of a use spends it
 * (owner decision D-5, the same spend and give-back the damage riders use: `spendResource` and
 * `regainResource`); a second roll of the same use spends nothing. Unticking "Use spent" gives the use back,
 * and "Next use" makes the next roll spend again.
 */
export function FeatureRollRow({ character, entry, onChange }: FeatureRollRowProps) {
  const cost = entry.cost;
  const left = cost?.resource?.remaining;
  // Uses left right after this row spent the current use; null when no use is spent. If the count later goes
  // above it (a rest, or a use given back on the Resources card), the spent state no longer holds.
  const [spentAt, setSpentAt] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  // The count rose above the spent mark (rest, Resources card, Undo): forget the old spend so a later spend of
  // the same resource by another row cannot make this row look spent.
  if (spentAt !== null && left !== undefined && left > spentAt) {
    setSpentAt(null);
    setMsg('');
  }
  const spent = spentAt !== null && left !== undefined && left <= spentAt;
  const spendUse = () => {
    if (!cost?.resource || left === undefined) return;
    if (left < cost.amount) {
      setMsg(`No ${cost.name} uses left, so nothing was spent.`);
      return;
    }
    onChange(spendResource(character, cost.resourceId, cost.amount));
    setSpentAt(left - cost.amount);
    setMsg(`Spent ${cost.amount} use of ${cost.name}. Untick it to get the use back.`);
  };
  const giveBack = () => {
    if (!cost?.resource) return;
    onChange(regainResource(character, cost.resourceId, cost.amount));
    setSpentAt(null);
    setMsg(`Use of ${cost.name} given back.`);
  };
  const onRolled = () => {
    if (!spent) spendUse();
  };
  return (
    <li className={styles.row} data-testid={`feature-roll-${entry.id}`}>
      <div className={styles.head}>
        <span className={styles.name}>{entry.name}</span>
        <span className={styles.meta}>
          {entry.origin} · {entry.activation === 'action' ? 'Action' : 'Bonus Action'}
        </span>
      </div>
      <div className={styles.numbers}>
        {entry.save && (
          <span>
            {entry.save.ability} save DC{' '}
            <CalculatedValue label={`${entry.name} save DC`} breakdown={entry.save.dc}>
              {entry.save.dc.total}
            </CalculatedValue>
            . On a failed save: {entry.save.onFail}.
          </span>
        )}
        {entry.attack && (
          <span>
            Spell attack{' '}
            <CalculatedValue label={`${entry.name} attack bonus`} breakdown={entry.attack}>
              {formatSigned(entry.attack.total)}
            </CalculatedValue>
          </span>
        )}
      </div>
      {entry.rolls.map((o) => (
        <FeatureRollButton key={o.key} entry={entry} option={o} onRolled={onRolled} />
      ))}
      {cost && (
        <div className={styles.cost}>
          <span>
            Costs {cost.amount} {cost.name} {cost.amount === 1 ? 'use' : 'uses'}
            {cost.resource ? ` (${left} of ${cost.resource.max} left)` : ''}.
          </span>
          {cost.resource && (
            <>
              <label className={` ${styles.check}`}>
                <input
                  type="checkbox"
                  checked={spent}
                  disabled={!spent && (left ?? 0) < cost.amount}
                  aria-label={`Use spent for ${entry.name}`}
                  onChange={(e) => (e.target.checked ? spendUse() : giveBack())}
                />
                {spent
                  ? `Already spent for this use (${cost.amount} ${usesUnitLabel(cost.resource, cost.amount)})`
                  : `Spent when you roll (${cost.amount} ${usesUnitLabel(cost.resource, cost.amount)})`}
              </label>
              {spent && (
                <button
                  type="button"
                  className={styles.btn}
                  aria-label={`Start a new use of ${entry.name}`}
                  onClick={() => {
                    setSpentAt(null);
                    setMsg('');
                  }}
                >
                  Next use
                </button>
              )}
              {msg && (
                <span className={styles.result} role="status" aria-live="polite">
                  {msg}
                </span>
              )}
            </>
          )}
        </div>
      )}
      {entry.note && <p className={styles.note}>{entry.note}</p>}
    </li>
  );
}

/** The "Rolls and save DCs" list; renders nothing when the character has none of these features. */
export function FeatureRollList({ character, entries, onChange }: { character: Character; entries: FeatureRollEntry[]; onChange: (next: Character) => void }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="turn-feature-rolls">
      <h4 id="turn-feature-rolls" className={styles.heading}>
        Feature rolls
      </h4>
      <ul className={styles.list} aria-label="Feature rolls">
        {entries.map((e) => (
          <FeatureRollRow key={e.id} character={character} entry={e} onChange={onChange} />
        ))}
      </ul>
      <DiceModeChip />
    </section>
  );
}

/** The "Class save DCs" row; renders nothing when the character has none of these features. */
export function ClassSaveDcs({ dcs }: { dcs: ClassSaveDc[] }) {
  if (dcs.length === 0) return null;
  return (
    <section aria-labelledby="turn-class-dcs" data-testid="class-save-dcs">
      <h4 id="turn-class-dcs" className={styles.heading}>
        Class save DCs
      </h4>
      <ul className={styles.dcList} aria-label="Class save DCs">
        {dcs.map((d) => (
          <li key={d.id} className={styles.dc} data-testid={`class-dc-${d.id}`}>
            <span className={styles.name}>{d.name}</span>
            <CalculatedValue label={d.name} breakdown={d.dc}>
              {d.dc.total}
            </CalculatedValue>
            <span className={styles.meta}>{d.uses}</span>
            {d.note && <span className={styles.meta}>{d.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
