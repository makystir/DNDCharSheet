import { useMemo, useState } from 'react';
import { Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import { totalLevel } from '../../logic/classes';
import { createDefaultRng } from '../../logic/random';
import {
  damageDiceFor,
  resolveSpellDamage,
  rollSpellDamage,
  type RolledSpellDamage,
} from '../../logic/spell-damage-roll';
import { useDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { CalculatedValue } from './CalculatedValue';
import { DiceModeChip } from './DiceModeChip';
import { SpellName } from './SpellName';
import { useRollLog } from './rollLogContext';
import styles from './SpellDamageRoll.module.css';
export interface SpellDamageRollProps {
  character: Character;
  spellId: string;
  /** The slot level the spell was just cast with; ignored for a cantrip. */
  slotLevel: number;
}
/**
 * "Roll damage" for a spell that was just cast (player UX report O32). Rolls the dice the PHB 2024 spell
 * text gives for the slot level used (extra dice per higher slot level, cantrip tiers by character level),
 * with the shared dice-entry preference: with physical dice it shows what to roll and takes the dice
 * total. The result is written to the roll history and has a breakdown tooltip. It does not change hit
 * points or any target. Renders nothing for a spell without damage data.
 */
export function SpellDamageRoll({ character, spellId, slotLevel }: SpellDamageRollProps) {
  const { logRoll } = useRollLog();
  const { mode } = useDiceEntryMode();
  const level = totalLevel(character);
  const plan = useMemo(() => damageDiceFor(spellId, slotLevel, level), [spellId, slotLevel, level]);
  const [result, setResult] = useState<RolledSpellDamage | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState<string[]>([]);
  const [error, setError] = useState('');
  if (!plan) return null;
  const record = (rolled: RolledSpellDamage) => {
    setResult(rolled);
    setAsking(false);
    setError('');
    logRoll({
      name: `${plan.spellName} damage`,
      total: rolled.total,
      natural: rolled.diceTotal,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
      kind: 'damage',
      detail: rolled.detail,
    });
  };
  const onRoll = () => {
    if (mode === 'manual') {
      setResult(null);
      setTyped(plan.hits.map(() => ''));
      setAsking(true);
      return;
    }
    record(rollSpellDamage(plan, createDefaultRng()));
  };
  const onRecord = () => {
    const totals = typed.map((v) => (/^\s*\d+\s*$/.test(v) ? Number.parseInt(v, 10) : null));
    if (totals.some((t) => t === null)) {
      setError('Enter the dice total for each damage type as a whole number.');
      return;
    }
    record(resolveSpellDamage(plan, totals.map((diceTotal) => ({ diceTotal: diceTotal as number }))));
  };
  return (
    <span className={styles.wrap} role="group" aria-label={`Damage for ${plan.spellName}`}>
      <button
        type="button"
        className={styles.rollBtn}
        aria-label={`Roll damage for ${plan.spellName}`}
        onClick={onRoll}
      >
        <Dices size={14} aria-hidden="true" /> Roll damage
      </button>
      <span className={styles.dice}>
        {plan.text}. <SpellName id={spellId} /> has the full text.
      </span>
      {asking && (
        <span className={styles.entry}>
          <span className={styles.entryText}>Roll {plan.text} and enter the dice total for each type (the app adds any fixed amount).</span>
          {plan.hits.map((h, i) => (
            <label key={h.type} className={styles.field}>
              {h.type} dice total
              <input
                type="text"
                inputMode="numeric"
                className={styles.input}
                value={typed[i] ?? ''}
                onChange={(e) => setTyped((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
          <button type="button" className={styles.rollBtn} onClick={onRecord}>
            Record
          </button>
          <button type="button" className={styles.rollBtn} onClick={() => setAsking(false)}>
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
          Damage:{' '}
          <CalculatedValue label={`${plan.spellName} damage`} breakdown={result.breakdown}>
            {result.total}
          </CalculatedValue>{' '}
          {result.hits.map((h) => `${h.total} ${h.type}`).join(', ')}. Not applied to hit points.
        </span>
      )}
      <DiceModeChip />
    </span>
  );
}
