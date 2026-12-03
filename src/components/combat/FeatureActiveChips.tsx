import type { Character } from '../../types/character';
import { featureActiveOptions, startFeatureEffect } from '../../logic/feature-active';
import type { FeatureActiveOption } from '../../logic/feature-active';
import type { TooltipContent } from '../../logic/tooltip-content';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './ResourcesCard.module.css';

export interface FeatureActiveChipsProps {
  character: Character;
  onChange: (next: Character) => void;
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `effect-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function tooltipFor(option: FeatureActiveOption): TooltipContent {
  return {
    title: option.entry.featureName,
    sections: [
      { label: 'Effect', text: option.feature.effect },
      { label: 'Duration', text: option.entry.note },
      { label: 'Source', text: option.entry.cite },
    ],
  };
}

/**
 * "Start Rage" style buttons (O04): each spends one use of the feature's pool and adds a timed
 * effect with the duration the PHB prints. Renders nothing when no reached feature has one.
 */
export function FeatureActiveChips({ character, onChange }: FeatureActiveChipsProps) {
  const options = featureActiveOptions(character);
  if (options.length === 0) return null;
  return (
    <section className={styles.group} aria-label="Start a feature">
      <h3 className={styles.groupTitle}>Start a feature</h3>
      <ul className={styles.list}>
        {options.map((option) => {
          const { entry } = option;
          const reasonId = `feature-active-reason-${entry.featureId.replace('/', '-')}`;
          return (
            <li key={entry.featureId} className={styles.row} data-testid="feature-active-row">
              <div className={styles.head}>
                <span className={styles.name}>
                  <ContentTooltip content={tooltipFor(option)}>{entry.featureName}</ContentTooltip>
                </span>
                <span className={styles.count}>
                  <CalculatedValue label={`${entry.featureName} duration in rounds`} breakdown={option.breakdown}>
                    {option.rounds}
                  </CalculatedValue>{' '}
                  rounds
                </span>
              </div>
              <div className={styles.controls}>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={option.disabledReason !== undefined}
                  aria-describedby={option.disabledReason ? reasonId : undefined}
                  onClick={() => {
                    const result = startFeatureEffect(character, entry.featureId, newId());
                    if (result.started) onChange(result.character);
                  }}
                >
                  Start {entry.featureName}
                </button>
              </div>
              {option.disabledReason && (
                <p id={reasonId} className={styles.note}>
                  {option.disabledReason}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
