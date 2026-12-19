import { useState } from 'react';
import type { Ability, Character } from '../../../types/character';
import { ABILITY_ABBR, ABILITY_NAMES } from '../../../types/character';
import type { BackgroundData } from '../../../data/backgrounds';
import { effectiveAbilityScores } from '../../../logic/feats';
import { isBackgroundAbilityAllocationValid } from '../../../logic/backgrounds';
import type { BackgroundAbilityAllocation } from '../../../logic/backgrounds';
import { setBackgroundAbilities } from '../../../logic/origin-sheet-edits';
import { CalculatedValue } from '../../shared/CalculatedValue';
import styles from './BackgroundAbilitiesEditor.module.css';

interface BackgroundAbilitiesEditorProps {
  character: Character;
  background: BackgroundData;
  onChange: (next: Character) => void;
}

/**
 * The background's ability increases on the sheet (G-03 of the assistant nudge audit): +2 to one and +1 to another of the
 * three listed abilities, or +1 to all three, none above 20 (PHB 2024 "Parts of a Background" and "Adjust Ability Scores").
 * The split is held as a draft and saved with one button once it is legal, so a half-made choice never changes a score.
 * The score shown beside each row is a calculated value: the score without this background plus the increase.
 */
export function BackgroundAbilitiesEditor({ character, background, onChange }: BackgroundAbilitiesEditorProps) {
  const saved = character.backgroundSelection?.abilities ?? [];
  const [draft, setDraft] = useState<Partial<Record<Ability, number>>>(() =>
    Object.fromEntries(saved.map((a) => [a.ability, a.amount])),
  );
  // The scores without this background's increase: the base the allocation is capped against.
  const before = effectiveAbilityScores(setBackgroundAbilities(character, [], 0));
  const allocation: BackgroundAbilityAllocation[] = background.abilities
    .filter((a) => (draft[a] ?? 0) > 0)
    .map((ability) => ({ ability, amount: draft[ability] as number }));
  const valid = isBackgroundAbilityAllocationValid(background.abilities, allocation, before);
  const savedValid = isBackgroundAbilityAllocationValid(background.abilities, saved, before);
  const set = (ability: Ability, amount: number) =>
    setDraft((prev) => {
      const next = { ...prev };
      if (amount === 0) delete next[ability];
      else next[ability] = amount;
      return next;
    });
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{background.name} ability increases</legend>
      <p className={styles.hint}>
        Add +2 to one and +1 to another of these abilities, or +1 to all three. A score cannot go above 20.
      </p>
      <div className={styles.rows}>
        {background.abilities.map((ability) => {
          const amount = draft[ability] ?? 0;
          const start = before[ability];
          return (
            <div key={ability} className={styles.row}>
              <span className={styles.abilityLabel}>{ABILITY_NAMES[ability]}</span>
              <div className={styles.steps} role="group" aria-label={`${ABILITY_NAMES[ability]} increase`}>
                {[0, 1, 2].map((step) => (
                  <button
                    key={step}
                    type="button"
                    className={`${styles.stepBtn} ${amount === step ? styles.stepBtnActive : ''}`}
                    aria-pressed={amount === step}
                    disabled={start + step > 20}
                    onClick={() => set(ability, step)}
                  >
                    +{step}
                  </button>
                ))}
              </div>
              <CalculatedValue
                label={`${ABILITY_NAMES[ability]} with this background`}
                breakdown={{
                  total: start + amount,
                  components: [
                    { label: 'Score without the background', value: start },
                    { label: `${background.name} increase`, value: amount },
                  ],
                }}
                className={styles.score}
              >
                {ABILITY_ABBR[ability]} {start + amount}
              </CalculatedValue>
            </div>
          );
        })}
      </div>
      {!valid && <p className={styles.hint}>Choose +2 and +1 on two abilities, or +1 on all three.</p>}
      <button
        type="button"
        className={styles.saveBtn}
        disabled={!valid}
        onClick={() => onChange(setBackgroundAbilities(character, allocation, Date.now()))}
      >
        {savedValid ? 'Update increases' : 'Save increases'}
      </button>
    </fieldset>
  );
}
