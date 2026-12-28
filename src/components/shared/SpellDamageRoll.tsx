import { useMemo, useState } from 'react';
import { Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import type { DamageType } from '../../data/damage-types';
import { totalLevel } from '../../logic/classes';
import { createDefaultRng } from '../../logic/random';
import {
  damageDiceFor,
  resolveSpellDamage,
  rollSpellDamage,
  singleHitPlan,
  type RolledSpellDamage,
  type SpellDamageChoices,
  type SpellDamagePlan,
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

/** Rolls are kept by key: 'all' for the whole spell, 'beam-N' for one beam rolled on its own. */
type RollKey = string;

/**
 * "Roll damage" for a spell that was just cast (player UX report O32). Rolls the dice the PHB 2024 spell
 * text gives for the slot level used (extra dice per higher slot level, cantrip tiers by character level),
 * with the shared dice-entry preference: with physical dice it shows what to roll and takes the dice
 * total. The result is written to the roll history and has a breakdown tooltip. It does not change hit
 * points or any target. Renders nothing for a spell without damage data.
 *
 * Spells with several beams, darts or rays (Eldritch Blast, Magic Missile, Scorching Ray) show how many there
 * are and why. A spell with a separate attack roll per beam also gets one button per beam, because each beam
 * can hit or miss on its own. Class-feature modifiers (Agonizing Blast and the others in
 * logic/spell-damage-modifiers.ts) are listed with their amounts, 0 when the character lacks the feature.
 */
export function SpellDamageRoll({ character, spellId, slotLevel }: SpellDamageRollProps) {
  const { logRoll } = useRollLog();
  const { mode } = useDiceEntryMode();
  const level = totalLevel(character);
  const [choice, setChoice] = useState<SpellDamageChoices>({});
  const plan = useMemo(
    () => damageDiceFor(spellId, slotLevel, level, character, choice),
    [spellId, slotLevel, level, character, choice],
  );
  const [results, setResults] = useState<Record<RollKey, RolledSpellDamage>>({});
  const [oneRollBeam, setOneRollBeam] = useState<number | null>(null);
  const [asking, setAsking] = useState<{ key: RollKey; plan: SpellDamagePlan; beam: number | null } | null>(null);
  const [typed, setTyped] = useState<string[]>([]);
  const [error, setError] = useState('');
  if (!plan) return null;
  const perBeam = plan.projectiles?.separateAttackRolls === true;
  const noun = plan.projectiles?.noun ?? '';

  /** The plan for one beam rolled alone: the amounts for one roll only go to the first beam rolled. */
  const beamPlan = (index: number) => singleHitPlan(plan, index, oneRollBeam !== null && oneRollBeam !== index);

  const record = (key: RollKey, name: string, beam: number | null, rolled: RolledSpellDamage) => {
    setResults((prev) => ({ ...prev, [key]: rolled }));
    if (beam !== null && oneRollBeam === null) setOneRollBeam(beam);
    setAsking(null);
    setError('');
    logRoll({
      name,
      total: rolled.total,
      natural: rolled.diceTotal,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
      kind: 'damage',
      detail: rolled.detail,
    });
  };
  const start = (key: RollKey, name: string, forPlan: SpellDamagePlan, beam: number | null) => {
    if (mode === 'manual') {
      setResults((prev) => {
        const { [key]: _gone, ...rest } = prev;
        return rest;
      });
      setTyped(forPlan.hits.map(() => ''));
      setAsking({ key, plan: forPlan, beam });
      return;
    }
    record(key, name, beam, rollSpellDamage(forPlan, createDefaultRng()));
  };
  const onRecord = () => {
    if (!asking) return;
    const totals = typed.map((v) => (/^\s*\d+\s*$/.test(v) ? Number.parseInt(v, 10) : null));
    if (totals.some((t) => t === null)) {
      setError('Enter the dice total for each damage roll as a whole number.');
      return;
    }
    const name = asking.beam === null ? `${plan.spellName} damage` : `${plan.spellName} ${noun} ${asking.beam + 1} damage`;
    record(
      asking.key,
      name,
      asking.beam,
      resolveSpellDamage(asking.plan, totals.map((diceTotal) => ({ diceTotal: diceTotal as number }))),
    );
  };
  const pick = (next: SpellDamageChoices) => {
    setChoice((prev) => ({ ...prev, ...next }));
    setResults({});
    setOneRollBeam(null);
    setAsking(null);
  };
  const count = plan.projectiles?.count ?? 1;
  const resultKeys = Object.keys(results);
  return (
    <span className={styles.wrap} role="group" aria-label={`Damage for ${plan.spellName}`}>
      {plan.choices?.types && (
        <label className={styles.field}>
          Damage type
          <select
            className={styles.select}
            value={plan.choices.type}
            onChange={(e) => pick({ type: e.target.value as DamageType })}
          >
            {plan.choices.types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      {plan.choices?.variants && (
        <label className={styles.field}>
          Damage die
          <select
            className={styles.select}
            value={plan.choices.variantId}
            onChange={(e) => pick({ variantId: e.target.value })}
          >
            {plan.choices.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        className={styles.rollBtn}
        aria-label={`Roll damage for ${plan.spellName}`}
        onClick={() => start('all', `${plan.spellName} damage`, plan, null)}
      >
        <Dices size={14} aria-hidden="true" /> {perBeam ? `Roll all ${count} ${noun}${count === 1 ? '' : 's'}` : 'Roll damage'}
      </button>
      {perBeam &&
        count > 1 &&
        plan.hits.map((h, i) => (
          <button
            key={h.label ?? i}
            type="button"
            className={styles.rollBtn}
            aria-label={`Roll damage for ${noun} ${i + 1} of ${plan.spellName}`}
            onClick={() => start(`beam-${i}`, `${plan.spellName} ${noun} ${i + 1} damage`, beamPlan(i), i)}
          >
            <Dices size={14} aria-hidden="true" /> {noun[0].toUpperCase() + noun.slice(1)} {i + 1}
          </button>
        ))}
      <span className={styles.dice}>
        {plan.projectiles && (
          <>
            <CalculatedValue label={`Number of ${noun}s`} breakdown={plan.projectiles.breakdown}>
              {count}
            </CalculatedValue>{' '}
            {count === 1 ? noun : `${noun}s`}
            {plan.projectiles.separateAttackRolls ? ', a separate attack roll for each' : ''}.{' '}
          </>
        )}
        {plan.text}.
        {plan.how && <> {plan.how}</>}
        {plan.abilityMod && (
          <>
            {' '}
            Your spellcasting ability adds{' '}
            <CalculatedValue label={`${plan.spellName} ability modifier`} breakdown={plan.abilityMod}>
              {plan.abilityMod.total}
            </CalculatedValue>
            .
          </>
        )}
        {plan.later?.map((l) => (
          <span key={l.label}>
            {' '}
            Later: {l.text}
            {l.label ? ` (${l.label})` : ''}.
          </span>
        ))}{' '}
        <SpellName id={spellId} /> has the full text.
        {plan.modifierBreakdown && (
          <>
            {' '}
            Class features add{' '}
            <CalculatedValue label={`${plan.spellName} damage modifiers`} breakdown={plan.modifierBreakdown}>
              {plan.modifierBreakdown.total}
            </CalculatedValue>
            .
          </>
        )}
        {plan.explode && (
          <>
            {' '}
            A {plan.explode.face} on a d{plan.explode.face} lets you roll another d{plan.explode.face} and add it, up to{' '}
            <CalculatedValue label="Extra dice allowed" breakdown={plan.explode.breakdown}>
              {plan.explode.maxExtra}
            </CalculatedValue>{' '}
            extra {plan.explode.maxExtra === 1 ? 'die' : 'dice'}.
          </>
        )}
        {plan.note && <> {plan.note}</>}
      </span>
      {asking && (
        <span className={styles.entry}>
          <span className={styles.entryText}>
            Roll {asking.plan.text} and enter the dice total for each roll (the app adds any fixed amount
            {plan.explode ? ', and you add any extra dice yourself' : ''}).
          </span>
          {asking.plan.hits.map((h, i) => (
            <label key={h.label ?? `${h.type}-${i}`} className={styles.field}>
              {h.label ?? h.type} dice total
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
          <button type="button" className={styles.rollBtn} onClick={() => setAsking(null)}>
            Cancel
          </button>
          {error && (
            <span className={styles.error} role="alert">
              {error}
            </span>
          )}
        </span>
      )}
      {resultKeys.map((key) => {
        const result = results[key];
        const beam = key.startsWith('beam-') ? Number(key.slice(5)) : null;
        const label = beam === null ? `${plan.spellName} damage` : `${plan.spellName} ${noun} ${beam + 1} damage`;
        return (
          <span key={key} className={styles.result} role="status" aria-live="polite">
            {beam === null ? 'Damage' : `${noun[0].toUpperCase() + noun.slice(1)} ${beam + 1}`}:{' '}
            <CalculatedValue label={label} breakdown={result.breakdown}>
              {result.total}
            </CalculatedValue>{' '}
            {result.hits.map((h) => `${h.total} ${h.type}`).join(', ')}. Not applied to hit points.
          </span>
        );
      })}
      <DiceModeChip />
    </span>
  );
}