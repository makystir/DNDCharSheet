import { useId } from 'react';
import type { Character } from '../../types/character';
import { checkAdvice, checkConditionEffects } from '../../logic/check-conditions';
import styles from './CheckConditionNote.module.css';

export interface CheckConditionNoteProps {
  character: Character;
  /** The player's answer about the source of fear (Frightened). */
  sourceInSight: boolean;
  onSourceInSightChange: (value: boolean) => void;
}

/**
 * What the character's conditions do to ability and skill checks, shown above the
 * one-tap check rolls: the suggested Disadvantage (Poisoned, Frightened), the
 * automatic-failure notes (Blinded, Deafened), and, only while Frightened, the tick
 * "Source of your fear is in line of sight". Renders nothing when no condition applies.
 * Rules and citations: logic/check-conditions.ts.
 */
export function CheckConditionNote({ character, sourceInSight, onSourceInSightChange }: CheckConditionNoteProps) {
  const id = useId();
  const fx = checkConditionEffects(character);
  const advice = checkAdvice(character, sourceInSight);
  const frightened = fx.disadvantageWhileInSightFrom.length > 0;
  if (!advice.hint && !frightened) return null;
  return (
    <div className={styles.note} data-testid="check-condition-note">
      {frightened && (
        <label className={styles.tick} htmlFor={id}>
          <input id={id} type="checkbox" checked={sourceInSight} onChange={(e) => onSourceInSightChange(e.target.checked)} />
          Source of your fear is in line of sight
        </label>
      )}
      {advice.hint && <p className={styles.text}>{advice.hint}</p>}
      {frightened && !sourceInSight && (
        <p className={styles.text}>{fx.disadvantageWhileInSightFrom.join(', ')}: Disadvantage on ability checks while the source of fear is in line of sight.</p>
      )}
      {advice.mode === 'disadvantage' && <p className={styles.text}>Check rolls start with Disadvantage; tap Normal or Adv after rolling to change it.</p>}
    </div>
  );
}
