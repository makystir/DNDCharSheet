import { useState } from 'react';
import { Swords, Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import type { BreakdownComponent } from '../../logic/breakdown';
import type { WeaponDamage } from '../../logic/attacks';
import { doubleDice, rollWeaponDamage } from '../../logic/attacks';
import { attackModeAdvice, attackNaturalNote } from '../../logic/attack-rolls';
import { exhaustionLevelOf } from '../../logic/conditions';
import { formatSigned } from '../../logic/breakdown';
import { createDefaultRng } from '../../logic/random';
import { getDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { riderOptions, riderRollText, rollWeaponDamageWithRiders } from '../../logic/damage-riders';
import type { Breakdown } from '../../logic/breakdown';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { useD20Roller, type D20RollHandler } from '../shared/useD20Roller';
import { useRollLog } from '../shared/rollLogContext';
import styles from './AttackRollControls.module.css';

export interface AttackRollControlsProps {
  character: Character;
  /** Weapon (or Unarmed Strike) name, used in labels. */
  name: string;
  /** Attack bonus components WITHOUT Exhaustion (the roll adds it once). */
  attackModifiers: BreakdownComponent[];
  damage: WeaponDamage;
  /** Why the attack cannot be made now (for example no ammunition), or null. */
  blockedReason?: string | null;
  /** Called once a rolled attack is kept (for example to use one piece of ammunition). */
  onAttackRolled?: () => void;
}

const damageText = (dice: string, flat: number) => (/^\d+$/.test(dice) ? `${Math.max(0, Number(dice) + flat)}` : `${dice}${flat !== 0 ? formatSigned(flat) : ''}`);

/**
 * "Roll attack" and "Roll damage" for one weapon. The attack roll goes through the
 * shared RollPrompt (manual dice supported, Exhaustion added once) and shows the
 * total for the DM, flagging a natural 20 or 1. Damage rolls the weapon's dice,
 * doubled when "Critical hit" is ticked (ticked for you after a natural 20). With
 * manual dice the damage button shows what to roll instead.
 */
export function AttackRollControls({
  character,
  name,
  attackModifiers,
  damage,
  blockedReason,
  onAttackRolled,
}: AttackRollControlsProps) {
  const { logRoll } = useRollLog();
  const [crit, setCrit] = useState(false);
  const [attackLine, setAttackLine] = useState('');
  const [damageLine, setDamageLine] = useState('');
  // Riders (O34): ids the player ticked; a result with riders keeps its breakdown for the tooltip.
  const [ticked, setTicked] = useState<string[]>([]);
  const [riderResult, setRiderResult] = useState<{ total: number; text: string; breakdown: Breakdown } | null>(null);
  const available = riderOptions(character);
  const chosen = available.filter((o) => !o.disabledReason && ticked.includes(o.rider.id));
  const advice = attackModeAdvice(character);
  const manual = getDiceEntryMode() === 'manual';
  const dice = crit ? doubleDice(damage.dice) : damage.dice;
  const fixed = /^\d+$/.test(damage.dice);

  const handleAttack: D20RollHandler = (roll, info) => {
    // A reroll (Adv or Dis chip) changes the mode of the same attack, so only the first roll uses ammunition.
    if (!info.reroll) onAttackRolled?.();
    const note = attackNaturalNote(roll.natural);
    setCrit(roll.natural === 20);
    setDamageLine('');
    setRiderResult(null);
    setAttackLine(`Attack: ${roll.total} (rolled ${roll.natural})${note ? `. ${note}` : ''}`);
  };

  const roller = useD20Roller(handleAttack);

  // One tap rolls in the suggested mode; manual dice open the dialog (UX report P6).
  const startAttack = () =>
    roller.start(
      {
        title: `${name} attack`,
        exhaustionLevel: exhaustionLevelOf(character),
        modifiers: attackModifiers,
        initialMode: advice.mode,
        hint: 'Tell your DM the total. A natural 20 is a Critical Hit; a natural 1 misses.',
        notice: advice.notes.length > 0 ? advice.notes.join(' ') : undefined,
        confirmLabel: 'Done',
      },
      name,
    );
  const handleDamage = () => {
    setRiderResult(null);
    if (manual) {
      const base = `${damageText(dice, damage.flat)} ${damage.damageType}`;
      setDamageLine(`Roll ${chosen.length > 0 ? riderRollText(base, chosen, crit) : base}${crit ? ' (Critical Hit)' : ''}.`);
      return;
    }
    if (chosen.length > 0) {
      const r = rollWeaponDamageWithRiders(name, damage, crit, chosen, createDefaultRng());
      setDamageLine('');
      setRiderResult({ total: r.total, text: ` ${damage.damageType} (${r.detail})${crit ? ', Critical Hit' : ''}`, breakdown: r.breakdown });
      logRoll({
        name: `${name} damage`,
        total: r.total,
        natural: r.diceTotal,
        mode: 'normal',
        isCrit: crit,
        isFumble: false,
        kind: 'damage',
        detail: `${r.detail} ${damage.damageType}`,
      });
      return;
    }
    const r = rollWeaponDamage(damage, crit, createDefaultRng());
    const parts = r.rolls.length > 0 ? `${r.dice}: ${r.rolls.join(' + ')}` : r.dice;
    const flat = r.flat !== 0 ? ` ${r.flat > 0 ? '+' : '-'} ${Math.abs(r.flat)}` : '';
    setDamageLine(`Damage: ${r.total} ${damage.damageType} (${parts}${flat})${crit ? ', Critical Hit' : ''}`);
    // Roll history (O33): the dice total is `natural`, the flat bonus is the rest of the total.
    logRoll({
      name: `${name} damage`,
      total: r.total,
      natural: r.diceTotal,
      mode: 'normal',
      isCrit: crit,
      isFumble: false,
      kind: 'damage',
      detail: `${parts}${flat} ${damage.damageType}`,
    });
  };

  return (
    <div className={styles.controls}>
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.attackBtn}
          disabled={Boolean(blockedReason)}
          aria-label={`Roll attack with ${name}`}
          onClick={startAttack}
        >
          <Swords size={16} aria-hidden="true" /> Attack
        </button>
        <button
          type="button"
          className={styles.damageBtn}
          aria-label={`Roll damage for ${name}`}
          onClick={handleDamage}
        >
          <Dices size={16} aria-hidden="true" /> Damage
        </button>
        {!fixed && (
          <label className={styles.crit}>
            <input
              type="checkbox"
              checked={crit}
              aria-label={`${name} Critical Hit (double the damage dice)`}
              onChange={(e) => setCrit(e.target.checked)}
            />
            Critical hit
          </label>
        )}
      </div>
      {available.length > 0 && (
        <ul className={styles.riders} aria-label={`Extra damage for ${name}`}>
          {available.map((o) => {
            const reasonId = `rider-reason-${name}-${o.rider.id}`.replace(/[^A-Za-z0-9_-]/g, '-');
            return (
              <li key={o.rider.id} className={styles.rider}>
                <label className={styles.riderLabel}>
                  <input
                    type="checkbox"
                    checked={!o.disabledReason && ticked.includes(o.rider.id)}
                    disabled={Boolean(o.disabledReason)}
                    aria-describedby={o.disabledReason ? reasonId : undefined}
                    aria-label={`Add ${o.text} to ${name} damage`}
                    onChange={(e) =>
                      setTicked((prev) => (e.target.checked ? [...prev, o.rider.id] : prev.filter((id) => id !== o.rider.id)))
                    }
                  />
                  {o.text}
                </label>
                <ContentTooltip
                  ariaLabel={`About ${o.rider.label}`}
                  content={{
                    title: o.rider.label,
                    sections: [
                      { label: 'Amount', text: `${o.amount} at ${o.levelNote}, ${o.rider.damageType}` },
                      { label: 'When', text: o.rider.condition },
                      ...(o.rider.oncePerTurn ? [{ label: 'Limit', text: 'Once on each of your turns.' }] : []),
                      { label: 'Source', text: o.rider.cite },
                    ],
                  }}
                >
                  Details
                </ContentTooltip>
                {o.rider.oncePerTurn && <span className={styles.riderNote}>once per turn</span>}
                {o.disabledReason && (
                  <span id={reasonId} className={styles.riderNote}>
                    {o.disabledReason}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {blockedReason && <p className={styles.blocked}>{blockedReason}</p>}
      <p className={styles.result} role="status" aria-live="polite" data-testid={`attack-result-${name}`}>
        {attackLine}
        {attackLine && (damageLine || riderResult) ? ' · ' : ''}
        {damageLine}
        {riderResult && (
          <>
            Damage:{' '}
            <CalculatedValue label={`${name} damage`} breakdown={riderResult.breakdown}>
              {riderResult.total}
            </CalculatedValue>
            {riderResult.text}
          </>
        )}
      </p>
      {roller.activeKey === name && roller.chips}
      {advice.notes.length > 0 && <p className={styles.advice}>{advice.notes.join(' ')}</p>}
      {roller.prompt}
    </div>
  );
}
