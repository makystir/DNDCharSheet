import { useState } from 'react';
import { Swords, Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import type { BreakdownComponent } from '../../logic/breakdown';
import type { WeaponDamage } from '../../logic/attacks';
import { doubleDice, rollWeaponDamage } from '../../logic/attacks';
import { attackModeAdvice, attackNaturalNote, criticalRange, criticalRangeNote, isCriticalFace } from '../../logic/attack-rolls';
import { exhaustionLevelOf } from '../../logic/conditions';
import { formatSigned } from '../../logic/breakdown';
import { createDefaultRng } from '../../logic/random';
import { bonusText } from '../../logic/one-tap-roll';
import { getDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { riderOptions, riderRollText, rollWeaponDamageWithRiders } from '../../logic/damage-riders';
import type { RiderContext } from '../../logic/damage-riders';
import { regainResource, spendResource } from '../../logic/resources';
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
  /**
   * Called once a rolled attack is kept (for example to use one piece of ammunition). It receives the
   * character after any unused rider use was given back, so the caller builds on that one.
   */
  onAttackRolled?: (current: Character) => void;
  /**
   * Saves a changed character. A rider that spends a use of a resource (Fire's Burn and similar) needs it
   * to spend and give back that use; without it those riders are not offered.
   */
  onCharacterChange?: (next: Character) => void;
  /** What kind of attack this is, so riders that need a Heavy weapon, an Unarmed Strike or a pact weapon show only here. */
  riderContext?: RiderContext;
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
  onCharacterChange,
  riderContext,
}: AttackRollControlsProps) {
  const { logRoll } = useRollLog();
  const [crit, setCrit] = useState(false);
  const [attackLine, setAttackLine] = useState('');
  const [damageLine, setDamageLine] = useState('');
  // Riders (O34): ids the player ticked; a result with riders keeps its breakdown for the tooltip.
  const [ticked, setTicked] = useState<string[]>([]);
  const [riderResult, setRiderResult] = useState<{ total: number; text: string; breakdown: Breakdown } | null>(null);
  // Riders that spend a use (decision A4): `spentIds` had their use spent by ticking, `usedIds` also had their
  // damage rolled. Un-ticking gives the use back. A new attack gives back a use whose damage was never rolled.
  const [spentIds, setSpentIds] = useState<string[]>([]);
  const [usedIds, setUsedIds] = useState<string[]>([]);
  const [riderMsg, setRiderMsg] = useState('');
  const available = riderOptions(character, riderContext).filter((o) => !o.spend || onCharacterChange !== undefined);
  const chosen = available.filter((o) => !o.disabledReason && ticked.includes(o.rider.id));
  const toggleRider = (o: (typeof available)[number], on: boolean) => {
    const id = o.rider.id;
    if (on) {
      if (o.spend && onCharacterChange) {
        if (o.spend.emptyReason) return;
        onCharacterChange(spendResource(character, o.spend.resourceId, o.spend.amount));
        setSpentIds((prev) => [...prev, id]);
        setRiderMsg(`${o.rider.label}: spent ${o.spend.amount} use of ${o.spend.name}. Untick it to get the use back.`);
      }
      setTicked((prev) => [...prev, id]);
      return;
    }
    if (o.spend && onCharacterChange && spentIds.includes(id)) {
      onCharacterChange(regainResource(character, o.spend.resourceId, o.spend.amount));
      setSpentIds((prev) => prev.filter((x) => x !== id));
      setUsedIds((prev) => prev.filter((x) => x !== id));
      setRiderMsg(`${o.rider.label}: use of ${o.spend.name} given back.`);
    }
    setTicked((prev) => prev.filter((x) => x !== id));
  };
  const markUsed = () => {
    const ids = chosen.filter((o) => o.spend).map((o) => o.rider.id);
    if (ids.length > 0) setUsedIds((prev) => [...new Set([...prev, ...ids])]);
  };
  // Damage for a second creature (Sweeping Attack) is rolled with the rest but kept out of the total.
  const secondText = (parts: ReadonlyArray<{ label: string; total: number }>) =>
    parts.length > 0 ? `. A second creature takes ${parts.map((p) => `${p.total} (${p.label})`).join(' and ')}, not added to the total` : '';
  const noteText = () => chosen.filter((o) => o.effectNote).map((o) => o.effectNote).join(' ');
  const advice = attackModeAdvice(character);
  const critRange = criticalRange(character);
  const critNote = criticalRangeNote(critRange);
  const manual = getDiceEntryMode() === 'manual';
  const dice = crit ? doubleDice(damage.dice) : damage.dice;
  const fixed = /^\d+$/.test(damage.dice);

  const handleAttack: D20RollHandler = (roll, info) => {
    // A reroll (Adv or Dis chip) changes the mode of the same attack, so only the first roll uses ammunition.
    if (!info.reroll) {
      // A new attack: spend riders whose damage was rolled are finished; ones never rolled get their use back.
      let current = character;
      const spendRiders = available.filter((o) => o.spend && spentIds.includes(o.rider.id));
      const returned = spendRiders.filter((o) => !usedIds.includes(o.rider.id));
      if (returned.length > 0 && onCharacterChange) {
        for (const o of returned) current = regainResource(current, o.spend!.resourceId, o.spend!.amount);
        onCharacterChange(current);
      }
      if (spendRiders.length > 0) {
        const ids = spendRiders.map((o) => o.rider.id);
        setTicked((prev) => prev.filter((x) => !ids.includes(x)));
        setSpentIds([]);
        setUsedIds([]);
        setRiderMsg(returned.length > 0 ? `New attack: ${returned.map((o) => o.rider.label).join(', ')} was not used, so the use was given back.` : '');
      }
      onAttackRolled?.(current);
    }
    const note = attackNaturalNote(roll.natural, critRange.min);
    setCrit(isCriticalFace(roll.natural, critRange));
    setDamageLine('');
    setRiderResult(null);
    setAttackLine(`Attack: ${roll.total} (rolled ${roll.natural}${bonusText(roll.bonus)})${note ? `. ${note}` : ''}`);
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
        hint: critNote ? `Tell your DM the total. ${critNote}; a natural 1 misses.` : 'Tell your DM the total. A natural 20 is a Critical Hit; a natural 1 misses.',
        critMin: critRange.min,
        attack: true,
        notice: advice.notes.length > 0 ? advice.notes.join(' ') : undefined,
        confirmLabel: 'Done',
      },
      name,
    );
  const handleDamage = () => {
    setRiderResult(null);
    if (manual) {
      const base = `${damageText(dice, damage.flat)} ${damage.damageType}`;
      setDamageLine(`Roll ${chosen.length > 0 ? riderRollText(base, chosen, crit) : base}${crit ? ' (Critical Hit)' : ''}.${noteText() ? ` ${noteText()}` : ''}`);
      markUsed();
      return;
    }
    if (chosen.length > 0) {
      const r = rollWeaponDamageWithRiders(name, damage, crit, chosen, createDefaultRng());
      setDamageLine('');
      setRiderResult({
        total: r.total,
        text: ` ${damage.damageType} (${r.detail})${crit ? ', Critical Hit' : ''}${secondText(r.separate)}${noteText() ? `. ${noteText()}` : ''}`,
        breakdown: r.breakdown,
      });
      markUsed();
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
            const spentNow = spentIds.includes(o.rider.id);
            // A rider whose use is already spent stays tickable so it can be un-ticked (the undo).
            const emptyReason = o.spend?.emptyReason && !spentNow ? o.spend.emptyReason : undefined;
            // PHB 2024 Battle Master: "You can use only one maneuver per attack" (L4235).
            const groupReason =
              o.rider.group && available.some((x) => x.rider.group === o.rider.group && x.rider.id !== o.rider.id && ticked.includes(x.rider.id) && !x.disabledReason)
                ? 'You can use only one maneuver per attack. Untick the other one first.'
                : undefined;
            const unavailable = o.disabledReason ?? emptyReason ?? (ticked.includes(o.rider.id) ? undefined : groupReason);
            return (
              <li key={o.rider.id} className={styles.rider}>
                <label className={styles.riderLabel}>
                  <input
                    type="checkbox"
                    checked={!o.disabledReason && ticked.includes(o.rider.id)}
                    disabled={Boolean(unavailable)}
                    aria-describedby={unavailable ? reasonId : undefined}
                    aria-label={`${o.noteOnly ? 'Use' : 'Add'} ${o.text}${o.noteOnly ? '' : ` to ${name} damage`}`}
                    onChange={(e) => toggleRider(o, e.target.checked)}
                  />
                  {o.text}
                </label>
                <ContentTooltip
                  ariaLabel={`About ${o.rider.label}`}
                  content={{
                    title: o.rider.label,
                    sections: [
                      ...(o.noteOnly ? [] : [{ label: 'Amount', text: `${o.amountNote ?? `${o.amount} at ${o.levelNote}`}, ${o.rider.damageType}` }]),
                      ...(o.spend ? [{ label: 'Cost', text: `${o.spend.text}. Un-ticking gives the use back.` }] : []),
                      ...(o.effectNote ? [{ label: 'Effect', text: o.effectNote }] : []),
                      { label: 'When', text: o.rider.condition },
                      ...(o.rider.oncePerTurn ? [{ label: 'Limit', text: 'Once on each of your turns.' }] : []),
                      { label: 'Source', text: o.rider.cite },
                    ],
                  }}
                >
                  Details
                </ContentTooltip>
                {o.rider.oncePerTurn && <span className={styles.riderNote}>once per turn</span>}
                {unavailable && (
                  <span id={reasonId} className={styles.riderNote}>
                    {unavailable}
                  </span>
                )}
                {o.spend && !unavailable && (
                  <span className={styles.riderNote} data-testid={`rider-spend-${o.rider.id}`}>
                    {spentNow ? `Spent ${o.spend.amount} use of ${o.spend.name} (${o.spend.remaining} of ${o.spend.max} left). Untick to get it back.` : o.spend.text}
                  </span>
                )}
                {o.effectNote && ticked.includes(o.rider.id) && <span className={styles.riderNote}>{o.effectNote}</span>}
                {o.extra && (
                  <span className={styles.riderNote}>
                    {o.extra.label}:{' '}
                    <CalculatedValue label={`${o.rider.label} ${o.extra.label}`} breakdown={o.extra.breakdown}>
                      {o.extra.value}
                    </CalculatedValue>
                    . {o.extra.text}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.riderStatus} role="status" aria-live="polite" data-testid={`rider-status-${name}`}>
        {riderMsg}
      </p>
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
