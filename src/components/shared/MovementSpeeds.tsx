import type { Character } from '../../types/character';
import { movementSpeeds } from '../../logic/movement-speeds';
import { CalculatedValue } from './CalculatedValue';
import styles from './MovementSpeeds.module.css';

/**
 * The Climb Speed and Swim Speed a character has, each with a breakdown tooltip (PHB 2024 rules glossary "Climb
 * Speed", "Swim Speed"). Renders nothing when the character has neither. The numbers come from logic/movement-speeds.
 */
export function MovementSpeeds({ character }: { character: Character }) {
  const speeds = movementSpeeds(character);
  if (speeds.length === 0) return null;
  return (
    <span className={styles.list} data-testid="movement-speeds">
      {speeds.map((s) => (
        <span key={s.kind} className={styles.item}>
          {s.kind}{' '}
          <CalculatedValue label={`${s.kind} Speed`} breakdown={s.breakdown}>
            {s.breakdown.total} ft
          </CalculatedValue>
        </span>
      ))}
    </span>
  );
}
