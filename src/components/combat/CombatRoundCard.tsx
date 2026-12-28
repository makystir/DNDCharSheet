import { useState } from 'react';
import type { Character } from '../../types/character';
import { characterInitiativeModifier, initiativeRollMode } from '../../logic/initiative-roll';
import { exhaustionLevelOf } from '../../logic/conditions';
import { alertInitiativeBonus, initiativeBreakdown } from '../../logic/initiative';
import { effectiveAbilityScores } from '../../logic/feats';
import { formatSigned } from '../../logic/breakdown';
import { CalculatedValue } from '../shared/CalculatedValue';
import {
  beginFight,
  currentRound,
  endFight,
  initiativeResult,
  isInFight,
  nextRound,
  recordInitiative,
  TURN_CHIPS,
  toggleTurnChip,
  turnChipUsed,
} from '../../logic/combat-round';
import { Card } from '../shared/Card';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { useD20Roller } from '../shared/useD20Roller';
import type { OneTapRoll } from '../../logic/one-tap-roll';
import styles from './CombatRoundCard.module.css';

export interface CombatRoundCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

const SOURCE_LABEL = {
  surprised: 'Surprised',
  incapacitated: 'Incapacitated',
  invisible: 'Invisible',
  manual: 'Manual',
} as const;

/**
 * The fight controls for the Combat page. The player resolves the fight at the
 * table, so this tracks only a round counter and the player's own Initiative:
 * "Next round" adds 1 to the round and counts down every timed condition and
 * effect; "Roll initiative" rolls through the shared RollPrompt (manual dice are
 * supported) and keeps the result. It never runs turns or an initiative order.
 * It also holds the "Used this turn" reminder chips (audit I-2), so marking an action is one tap at the top.
 */
export function CombatRoundCard({ character, onChange }: CombatRoundCardProps) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [status, setStatus] = useState('');

  const inFight = isInFight(character);
  const round = currentRound(character);
  const initiative = initiativeResult(character);
  const initMod = characterInitiativeModifier(character);
  const modeInfo = initiativeRollMode(character);
  const initDisplay = initiativeBreakdown(
    effectiveAbilityScores(character),
    character.initiativeBonus,
    exhaustionLevelOf(character),
    alertInitiativeBonus(character),
  );

  const handleNextRound = () => {
    const r = nextRound(character);
    onChange(r.character);
    setStatus(
      r.expired.length > 0
        ? `Round ${r.round}. Ended: ${r.expired.join(', ')}.`
        : `Round ${r.round}.`,
    );
  };

  const handleInitiative = (result: OneTapRoll) => {
    onChange(recordInitiative(character, result.total));
    setStatus(`Initiative ${result.total}.`);
  };

  const roller = useD20Roller(handleInitiative);
  const sources = [
    ...modeInfo.advantageFrom.map((s) => `Advantage: ${SOURCE_LABEL[s]}`),
    ...modeInfo.disadvantageFrom.map((s) => `Disadvantage: ${SOURCE_LABEL[s]}`),
  ];

  // One tap rolls in the suggested mode and keeps the result; Normal, Adv and Dis chips reroll it (UX report P6).
  const rollInitiative = () =>
    roller.start({
      title: 'Initiative',
      exhaustionLevel: exhaustionLevelOf(character),
      modifiers: initMod.components,
      initialMode: modeInfo.mode,
      hint: 'Dexterity check to decide the order of the fight.',
      notice: sources.length > 0 ? sources.join('; ') : undefined,
      confirmLabel: 'Keep result',
    });

  return (
    <Card>
      <div className={styles.row}>
        <h3 className={styles.title}>Fight</h3>
        <div className={styles.block}>
          <span className={styles.label}>Round</span>
          <span className={styles.big} data-testid="round-number">
            {inFight ? round : '-'}
          </span>
        </div>
        <div className={styles.block}>
          <span className={styles.label}>Initiative</span>
          <span className={styles.big} data-testid="initiative-result">
            {initiative !== undefined ? initiative : '-'}
          </span>
          {/* The modifier to add when rolling physical dice. Exhaustion is a D20
              Test penalty (PHB 2024 L21024), so it shows here too. */}
          <span className={styles.label} data-testid="initiative-modifier">
            Mod{' '}
            <CalculatedValue label="Initiative" breakdown={initDisplay}>
              {formatSigned(initDisplay.total)}
            </CalculatedValue>
          </span>
        </div>
        <div className={styles.buttons}>
          {!inFight && (
            <button
              type="button"
              className={styles.primary}
              title="Start counting rounds. Rolling initiative starts a fight too."
              onClick={() => {
                onChange(beginFight(character));
                setStatus('Fight started. Round 1.');
              }}
            >
              Start fight
            </button>
          )}
          {inFight && (
            <button
              type="button"
              className={styles.primary}
              title="Counts down every timed condition and effect"
              onClick={handleNextRound}
            >
              Next round
            </button>
          )}
          <button type="button" className={styles.secondary} onClick={rollInitiative}>
            Roll initiative
          </button>
          {inFight && (
            <button type="button" className={styles.secondary} onClick={() => setConfirmEnd(true)}>
              End fight
            </button>
          )}
        </div>
      </div>
      {/* Used this turn (audit I-2): reminder chips next to Next round. State is the same turn-chip state the Reactions list reads. */}
      <div className={styles.used} role="group" aria-label="Used this turn">
        {TURN_CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={styles.usedChip}
            aria-pressed={turnChipUsed(character, c.key)}
            onClick={() => onChange(toggleTurnChip(character, c.key))}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>Tap what you used this turn. A reminder only: nothing is blocked, and Next round clears it.</p>
      <p className={styles.status} role="status" aria-live="polite" data-testid="round-status">
        {status}
      </p>

      {roller.chips}
      {roller.prompt}
      {confirmEnd && (
        <ConfirmDialog
          message={`End the fight? The round counter and your initiative result are cleared. Timers on conditions and effects keep their values.${Object.keys(character.ammoFired ?? {}).length > 0 ? " The count of ammunition fired is also cleared, so use Recover half after the fight first." : ""}`}
          confirmLabel="End fight"
          onConfirm={() => {
            setConfirmEnd(false);
            onChange(endFight(character));
            setStatus('Fight ended.');
          }}
          onCancel={() => setConfirmEnd(false)}
        />
      )}
    </Card>
  );
}
