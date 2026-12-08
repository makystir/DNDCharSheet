import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import type { Character, SkillId } from '../../../types/character';
import { SKILLS } from '../../../types/character';
import { resolveClasses } from '../../../logic/classes';
import {
  applySkillSwap,
  applySubclassSwap,
  payRetrainingGold,
  retrainingEnabled,
  skillSwapOptions,
  subclassSwapPreview,
} from '../../../logic/retraining';
import { alreadyGrantedText } from '../../../logic/proficiency-granted';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { CalculatedValue } from '../../shared/CalculatedValue';
import styles from '../AdvancementPage.module.css';

export interface RetrainingCardProps {
  character: Character;
  onChange: (next: Character) => void;
  now: () => number;
  onNotify?: (message: string) => void;
}

const skillName = (id: SkillId): string => SKILLS.find((s) => s.id === id)?.name ?? id;

/**
 * Retraining (player improvements O21): swap a class skill or a subclass. Shown only when the opt-in house rule
 * is on (Settings > This character > House Rules). Tasha's Cauldron of Everything (2020, 5e / 2014 rules),
 * "Changing a Skill" and "Changing Your Subclass". The numbers come from logic/retraining.ts; coins are only
 * spent when the player presses the Pay button.
 */
export function RetrainingCard({ character, onChange, now, onNotify }: RetrainingCardProps) {
  const [skillPick, setSkillPick] = useState<Record<string, SkillId>>({});
  const [subclassPick, setSubclassPick] = useState<Record<number, string>>({});
  if (!retrainingEnabled(character)) return null;

  const skillOptions = skillSwapOptions(character);
  const classes = resolveClasses(character);
  const subclassRows = classes.flatMap(({ entry, data }, classIndex) => {
    if (entry.subclassId === undefined || entry.level < data.subclassLevel) return [];
    const choices = data.subclasses.filter((s) => s.id !== entry.subclassId);
    return choices.length === 0 ? [] : [{ classIndex, data, choices }];
  });

  const pay = (gp: number) => {
    const result = payRetrainingGold(character, gp);
    if (!result.ok) {
      onNotify?.(`You only have ${result.have} gp.`);
      return;
    }
    onChange(result.character);
    onNotify?.(`Paid ${gp} gp.`);
  };

  return (
    <Card id="adv-section-retraining">
      <SectionHeader icon={GraduationCap} title="Retraining" />
      <p className={styles.hint}>
        Optional rule from Tasha's Cauldron of Everything (2020, 5e / 2014 rules). Both changes need your DM's
        approval. A convenient time for a skill change is a level that grants Ability Score Improvement.
      </p>

      <div className={styles.field} data-testid="retraining-skills">
        <span className={styles.fieldLabel}>Change a skill</span>
        {skillOptions.length === 0 ? (
          <p className={styles.hint}>No class skill can be swapped right now.</p>
        ) : (
          skillOptions.map((opt) => {
            const key = `${opt.classIndex}:${opt.current}`;
            const to = skillPick[key] ?? opt.replacements[0];
            return (
              <div key={key} className={styles.multiclassRow}>
                <span>
                  {skillName(opt.current)} ({opt.className}) becomes
                </span>
                <select
                  className={styles.classSelect}
                  aria-label={`Replace ${skillName(opt.current)} with`}
                  value={to}
                  onChange={(e) => setSkillPick({ ...skillPick, [key]: e.target.value as SkillId })}
                >
                  {opt.replacements.map((id) => (
                    <option key={id} value={id}>
                      {skillName(id)}
                    </option>
                  ))}
                  {opt.blocked.map((b) => (
                    <option key={b.id} value={b.id} disabled>
                      {skillName(b.id)} ({alreadyGrantedText(b.source)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    onChange(applySkillSwap(character, opt.classIndex, opt.current, to));
                    onNotify?.(`${skillName(opt.current)} replaced with ${skillName(to)}.`);
                  }}
                >
                  Swap skill
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className={styles.field} data-testid="retraining-subclass">
        <span className={styles.fieldLabel}>Change a subclass</span>
        {subclassRows.length === 0 ? (
          <p className={styles.hint}>A subclass can be swapped once a class has chosen one.</p>
        ) : (
          subclassRows.map(({ classIndex, data, choices }) => {
            const picked = subclassPick[classIndex] ?? choices[0].id;
            const preview = subclassSwapPreview(character, classIndex, picked);
            return (
              <div key={classIndex} className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`retrain-sub-${classIndex}`}>
                  {data.name} subclass becomes
                </label>
                <select
                  id={`retrain-sub-${classIndex}`}
                  className={styles.classSelect}
                  value={picked}
                  onChange={(e) => setSubclassPick({ ...subclassPick, [classIndex]: e.target.value })}
                >
                  {choices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {preview && (
                  <>
                    <p>
                      Training time:{' '}
                      <CalculatedValue label="Training days" breakdown={preview.days}>
                        {preview.days.total} days
                      </CalculatedValue>
                      . Cost:{' '}
                      <CalculatedValue label="Training cost" breakdown={preview.gp}>
                        {preview.gp.total} gp
                      </CalculatedValue>
                      {preview.returning ? ' (returning to a former subclass)' : ''}.
                    </p>
                    <div className={styles.multiclassRow}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => {
                          onChange(applySubclassSwap(character, classIndex, picked, now()));
                          onNotify?.(
                            `${data.name} subclass changed. Training: ${preview.days.total} days, ${preview.gp.total} gp.`,
                          );
                        }}
                      >
                        Swap subclass
                      </button>
                      {preview.gp.total > 0 && (
                        <button type="button" className={styles.secondaryBtn} onClick={() => pay(preview.gp.total)}>
                          Pay {preview.gp.total} gp from purse
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
        <p className={styles.hint}>
          Swapping does not take any coins. If your DM asks for the gold, press Pay before you swap (afterwards,
          spend it with Spend on the Loot card).
        </p>
      </div>
    </Card>
  );
}
