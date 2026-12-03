import { useState } from 'react';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { clampLevel } from '../../../logic/abilities';
import { rollDie } from '../../../logic/dice';
import { createDefaultRng } from '../../../logic/random';
import { resolveClasses } from '../../../logic/classes';
import { applyLevelsTo, maxLevelTarget, planLevelsTo } from '../../../logic/level-to';
import styles from '../AdvancementPage.module.css';

export interface BringToLevelProps {
  character: Character;
  /** Commits the whole batch with ONE call, so it is a single undo entry. */
  onChange: (next: Character) => void;
  now: () => number;
  /** Class that gains the levels (multiclass only); empty = the primary class. */
  classId?: ClassId | '';
  onApplied?: () => void;
}

type HpMode = 'fixed' | 'rolled';

/**
 * "Bring me to level N" (player-improvements O16). Uses the same level-up engine as the single "Level up" buttons
 * (logic/level-to.ts -> logic/advancement.ts); the choices each level owes are answered afterwards in the page's
 * Choices Pending card. Rolled HP is offered for single-class characters only, like the single-level buttons.
 */
export function BringToLevel({ character, onChange, now, classId = '', onApplied }: BringToLevelProps) {
  const level = clampLevel(character.level);
  const max = maxLevelTarget(character);
  const isMulticlass = resolveClasses(character).length >= 2;
  const [target, setTarget] = useState<number | null>(null);
  const [hpMode, setHpMode] = useState<HpMode>(() =>
    character.houseRules?.rolledHp === true && !isMulticlass ? 'rolled' : 'fixed',
  );

  if (max < level + 2) return null; // The single "Level up" buttons already cover one level.

  const chosen = Math.min(Math.max(target ?? Math.min(max, level + 4), level + 2), max);
  const plan = planLevelsTo(character, chosen, classId || undefined);
  const options: number[] = [];
  for (let n = level + 2; n <= max; n += 1) options.push(n);

  const apply = () => {
    const rng = createDefaultRng();
    const next = applyLevelsTo(character, chosen, {
      classId: classId || undefined,
      timestamp: now(),
      hp: (_lvl, hitDie) =>
        hpMode === 'rolled' && !isMulticlass && hitDie !== undefined
          ? { mode: 'rolled', face: rollDie(rng, hitDie) }
          : { mode: 'fixed' },
    });
    if (next === null) return;
    setTarget(null);
    onApplied?.();
    onChange(next);
  };

  return (
    <div className={styles.bringToLevel} data-testid="bring-to-level">
      <h5 className={styles.subHeading}>Catch up several levels</h5>
      <div className={styles.bringControls}>
        <div className={styles.field}>
        <label className={styles.fieldLabel} htmlFor="adv-bring-level">
          Bring me to level
        </label>
        <select
          id="adv-bring-level"
          className={styles.classSelect}
          value={chosen}
          onChange={(e) => setTarget(Number.parseInt(e.target.value, 10))}
        >
          {options.map((n) => (
            <option key={n} value={n}>
              Level {n}
            </option>
          ))}
        </select>
        </div>
        {!isMulticlass && (
          <select
            className={styles.classSelect}
            aria-label="Hit points for each level"
            value={hpMode}
            onChange={(e) => setHpMode(e.target.value as HpMode)}
          >
            <option value="fixed">Fixed HP each level</option>
            <option value="rolled">Roll HP each level</option>
          </select>
        )}
      </div>
      <ul className={styles.previewList} data-testid="bring-to-level-plan">
        {plan.steps.map((step) => (
          <li key={step.level}>
            Level {step.level}: {step.owed.length > 0 ? step.owed.join(', ') : 'no choices'}
          </li>
        ))}
      </ul>
      <p className={styles.hint}>
        Gains every level in one step. You then answer the choices it lists in Choices Pending. Undo reverses the
        whole batch.
      </p>
      <button type="button" className={`${styles.primaryBtn} ${styles.bringAction}`} disabled={plan.steps.length === 0} onClick={apply}>
        Bring me to level {chosen}
      </button>
    </div>
  );
}
