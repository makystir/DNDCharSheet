import { useState } from 'react';
import type { Character } from '../../types/character';
import { applyHealingToCharacter, hitPointMaxOf } from '../../logic/hit-points-state';
import { potionHealingComponents, rollPotionDice, type PotionHealing } from '../../logic/usable-items';
import { createDefaultRng } from '../../logic/random';
import { getDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { CalculatedValue } from '../shared/CalculatedValue';
import { Button } from '../shared/Button';
import styles from './PotionHealingPanel.module.css';
export interface PotionHealingPanelProps {
  character: Character;
  potion: PotionHealing;
  onChange: (next: Character) => void;
  onDismiss: () => void;
}
/**
 * After Use on a Potion of Healing (improvement program A5): roll its printed healing and offer to apply it to
 * Hit Points. PHB 2024 "Potion of Healing" (p. 228): regains 2d4 + 2; DMG 2024 "Potions of Healing" (p. 288) gives the
 * greater, superior and supreme grades. Healing never goes above the Hit Point maximum (applyHealingToCharacter).
 * With manual dice the player types the dice total instead of rolling. The potion is already used up; nothing here
 * is required, and the player can ignore the panel and edit Hit Points by hand.
 */
export function PotionHealingPanel({ character, potion, onChange, onDismiss }: PotionHealingPanelProps) {
  const manual = getDiceEntryMode() === 'manual';
  const [diceTotal, setDiceTotal] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [applied, setApplied] = useState<string | null>(null);
  const [rng] = useState(() => createDefaultRng());
  const label = `${potion.name}: ${potion.count}d4 + ${potion.flat}`;
  const minDice = potion.count;
  const maxDice = potion.count * 4;
  const typedValue = /^\d+$/.test(typed.trim()) ? Number(typed.trim()) : null;
  const typedValid = typedValue !== null && typedValue >= minDice && typedValue <= maxDice;
  const components = diceTotal === null ? null : potionHealingComponents(potion, diceTotal);
  const total = diceTotal === null ? 0 : diceTotal + potion.flat;
  const canHeal = hitPointMaxOf(character) !== undefined;
  const apply = () => {
    if (diceTotal === null) return;
    const out = applyHealingToCharacter(character, total);
    if (!out) {
      setApplied('Hit Points could not be changed (set Hit Points first, or the character is dead).');
      return;
    }
    onChange(out.character);
    setApplied(`Regained ${out.result.regained} Hit Points (the potion rolled ${total}; healing stops at your maximum).`);
  };
  return (
    <div className={styles.panel} role="group" aria-label={`${potion.name} healing`} data-testid="potion-healing-panel">
      <p className={styles.title}>{label}</p>
      {applied ? (
        <p className={styles.text} role="status">
          {applied}
        </p>
      ) : components === null ? (
        manual ? (
          <div className={styles.row}>
            <label className={styles.field}>
              <span>Dice total ({minDice} to {maxDice})</span>
              <input
                className={styles.input}
                type="number"
                min={minDice}
                max={maxDice}
                value={typed}
                aria-label="Healing dice total"
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <Button variant="primary" disabled={!typedValid} onClick={() => typedValid && setDiceTotal(typedValue)}>
              Use this total
            </Button>
          </div>
        ) : (
          <div className={styles.row}>
            <Button variant="primary" onClick={() => setDiceTotal(rollPotionDice(potion, rng).total)}>
              Roll healing
            </Button>
          </div>
        )
      ) : (
        <div className={styles.row}>
          <span className={styles.total} data-testid="potion-healing-total">
            <CalculatedValue label={`${potion.name} healing`} breakdown={{ total, components }} />
          </span>
          <Button variant="primary" disabled={!canHeal} onClick={apply}>
            Apply {total} to Hit Points
          </Button>
        </div>
      )}
      <Button variant="secondary" onClick={onDismiss}>
        {applied ? 'Close' : 'Skip'}
      </Button>
    </div>
  );
}