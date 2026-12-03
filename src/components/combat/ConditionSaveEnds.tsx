import { useId, useState } from 'react';
import type { ActiveCondition, Character } from '../../types/character';
import { ABILITIES, ABILITY_ABBR, ABILITY_NAMES } from '../../types/character';
import { getCondition } from '../../data/conditions';
import { dropCondition, exhaustionLevelOf } from '../../logic/conditions';
import { describeRoll } from '../../logic/one-tap-roll';
import { allSavingThrowBreakdowns } from '../../logic/saving-throws';
import { saveConditionEffects } from '../../logic/save-conditions';
import { isSaveAbility, isValidSaveDc, saveEndsSucceeded, setConditionSave, MAX_SAVE_DC, MIN_SAVE_DC } from '../../logic/save-ends';
import { useD20Roller } from '../shared/useD20Roller';
import styles from './ConditionSaveEnds.module.css';

export interface ConditionSaveEndsProps {
  character: Character;
  condition: ActiveCondition;
  onChange: (next: Character) => void;
}

/**
 * "Save ends" helper for one active condition. The player types the saving throw
 * and DC that the spell or feature text gives; one tap then rolls that save (honouring
 * the manual-dice setting, Exhaustion and conditions that change the save) and, when
 * it meets the DC, offers to remove the condition. Nothing is removed automatically
 * and no end-of-turn rule is assumed (logic/save-ends.ts).
 */
export function ConditionSaveEnds({ character, condition, onChange }: ConditionSaveEndsProps) {
  const name = getCondition(condition.id)?.name ?? condition.id;
  const abilityId = useId();
  const dcId = useId();
  const [result, setResult] = useState<{ text: string; success: boolean } | null>(null);
  const ability = condition.saveAbility;
  const dc = condition.saveDc;

  const roller = useD20Roller((roll) => {
    if (!ability || dc === undefined) return;
    const autoFail = saveConditionEffects(character, ability).autoFailFrom.length > 0;
    const success = saveEndsSucceeded(roll.total, dc, autoFail);
    setResult({
      text: `${ABILITY_NAMES[ability]} save ${describeRoll(roll)} against DC ${dc}: ${autoFail ? 'automatic failure' : success ? 'success' : 'failure'}`,
      success,
    });
  });

  const roll = () => {
    if (!ability || dc === undefined) return;
    const fx = saveConditionEffects(character, ability);
    roller.start({
      title: `${name}: ${ABILITY_NAMES[ability]} saving throw (DC ${dc})`,
      exhaustionLevel: exhaustionLevelOf(character),
      modifiers: allSavingThrowBreakdowns(character, { exhaustion: false })[ability].components,
      initialMode: fx.autoFailFrom.length === 0 && fx.disadvantageFrom.length > 0 ? 'disadvantage' : 'normal',
      hint:
        fx.autoFailFrom.length > 0
          ? `${fx.autoFailFrom.join(', ')}: you automatically fail ${ABILITY_NAMES[ability]} saving throws.`
          : undefined,
      confirmLabel: 'Done',
    });
  };

  return (
    <div className={styles.wrap} data-testid={`save-ends-${condition.id}`}>
      <span className={styles.label}>Save ends</span>
      <div className={styles.setter}>
        <label className={styles.field} htmlFor={abilityId}>
          Save
          <select
            id={abilityId}
            className={styles.input}
            value={ability ?? ''}
            aria-label={`${name} save ability`}
            onChange={(e) => {
              setResult(null);
              onChange(setConditionSave(character, condition.id, { saveAbility: isSaveAbility(e.target.value) ? e.target.value : undefined }));
            }}
          >
            <option value="">None</option>
            {ABILITIES.map((a) => (
              <option key={a} value={a}>
                {ABILITY_ABBR[a]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field} htmlFor={dcId}>
          DC
          <input
            id={dcId}
            className={styles.input}
            type="number"
            inputMode="numeric"
            min={MIN_SAVE_DC}
            max={MAX_SAVE_DC}
            value={dc ?? ''}
            aria-label={`${name} save DC`}
            onChange={(e) => {
              setResult(null);
              const n = e.target.value === '' ? undefined : Number(e.target.value);
              onChange(setConditionSave(character, condition.id, { saveDc: isValidSaveDc(n) ? n : undefined }));
            }}
          />
        </label>
        <button type="button" className={styles.btn} disabled={!ability || dc === undefined} onClick={roll} aria-label={`Roll ${name} save`}>
          Roll save
        </button>
      </div>
      {result && (
        <p className={styles.result} role="status" aria-live="polite">
          {result.text}
          {result.success && (
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setResult(null);
                roller.dismiss();
                onChange(dropCondition(character, condition.id));
              }}
            >
              {`End ${name}`}
            </button>
          )}
        </p>
      )}
      {roller.chips}
      {roller.prompt}
    </div>
  );
}
