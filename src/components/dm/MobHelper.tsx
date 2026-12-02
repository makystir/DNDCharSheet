import { useState } from 'react';
import { MOB_GROUP_SIZES, mobSuccessCount, rollNeeded, type MobGroupSize, type MobMode } from '../../logic/dm-mobs';
import { Card } from '../shared/Card';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './dm.module.css';

/** The optional Mobs rule (DMG 2024 "Mobs", Average Results): how many identical monsters succeed, from the printed table. */
export function MobHelper() {
  const [target, setTarget] = useState('');
  const [bonus, setBonus] = useState('');
  const [mode, setMode] = useState<MobMode>('normal');
  const [outOf, setOutOf] = useState<MobGroupSize>(8);
  const [count, setCount] = useState('');
  const hasInputs = target.trim() !== '' && bonus.trim() !== '';
  const needed = hasInputs ? rollNeeded(Number(target), Number(bonus)) : undefined;
  const groupCount = Math.max(0, Math.trunc(Number(count)) || 0);
  const out = needed !== undefined && Number.isFinite(needed) ? mobSuccessCount(needed, mode, outOf, groupCount) : undefined;
  return (
    <Card>
      <details>
        <summary>Mob attacks (optional rule)</summary>
        <div className={styles.stack}>
          <p className={styles.muted}>
            DMG 2024, Mobs, Average Results. Use average damage from the stat block. Roll needed = target number - monster's bonus, then
            read the Mob Results table.
          </p>
          <div className={styles.row}>
            <label className={styles.fieldSm}>
              <span className={styles.fieldLabel}>Target number (AC or save DC)</span>
              <input className={styles.input} type="number" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Mob target number" />
            </label>
            <label className={styles.fieldSm}>
              <span className={styles.fieldLabel}>Monster's bonus</span>
              <input className={styles.input} type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} aria-label="Mob monster bonus" />
            </label>
            <label className={styles.fieldSm}>
              <span className={styles.fieldLabel}>All the monsters have</span>
              <select className={styles.input} value={mode} onChange={(e) => setMode(e.target.value as MobMode)} aria-label="Mob roll mode">
                <option value="normal">Normal</option>
                <option value="advantage">Advantage</option>
                <option value="disadvantage">Disadvantage</option>
              </select>
            </label>
            <label className={styles.fieldSm}>
              <span className={styles.fieldLabel}>Table column</span>
              <select
                className={styles.input}
                value={outOf}
                onChange={(e) => setOutOf(Number(e.target.value) as MobGroupSize)}
                aria-label="Mob table column"
              >
                {MOB_GROUP_SIZES.map((n) => (
                  <option key={n} value={n}>
                    Out of {n}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.fieldSm}>
              <span className={styles.fieldLabel}>Monsters in the group</span>
              <input className={styles.input} type="number" min={0} value={count} onChange={(e) => setCount(e.target.value)} aria-label="Mob size" />
            </label>
          </div>
          {needed === undefined && <span className={styles.muted}>Enter a target number and the monster's bonus.</span>}
          {needed !== undefined && (
            <div data-testid="mob-result">
              <span>
                Roll needed:{' '}
                <CalculatedValue
                  label="Roll needed"
                  breakdown={{ total: needed, components: [{ label: 'Target number', value: Number(target) }, { label: "Monster's bonus", value: -Number(bonus) }] }}
                >
                  {needed}
                </CalculatedValue>
                .{' '}
              </span>
              {out === undefined ? (
                <span>The Mob Results table has no result for this roll needed. Use your judgment.</span>
              ) : (
                <span>
                  Table result: <strong>{out.result.fraction}</strong> of the group succeed.{' '}
                  {groupCount > 0 && (
                    <>
                      Of {groupCount}:{' '}
                      <CalculatedValue
                        label="Monsters that succeed"
                        breakdown={{
                          total: out.count,
                          components: [{ label: `${groupCount} x ${out.result.fraction}, rounded down`, value: out.count }],
                          note: 'The table gives a fraction to apply to the group (DMG 2024 Mobs: twelve zombies times 1/6 is 2).',
                        }}
                      >
                        {out.count}
                      </CalculatedValue>{' '}
                      succeed.
                    </>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </details>
    </Card>
  );
}
