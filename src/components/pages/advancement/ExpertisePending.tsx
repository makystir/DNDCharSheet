import type { Character, SkillId } from '../../../types/character';
import { SKILLS } from '../../../types/character';
import { expertiseStatus, setSkillExpertise } from '../../../logic/expertise';
import type { ExpertiseStatus } from '../../../logic/expertise';
import { effectiveSkillTraining } from '../../../logic/skills';
import { alreadyGrantedText, expertiseAlreadyGranted } from '../../../logic/proficiency-granted';
import styles from './ExpertisePending.module.css';

/** Skills whose Expertise a feat grants (the class flag is the player's own pick and stays editable). */
function featExpertiseSources(character: Character): Partial<Record<SkillId, string>> {
  const held = expertiseAlreadyGranted(character);
  const out: Partial<Record<SkillId, string>> = {};
  for (const [id, source] of Object.entries(held)) if (source.endsWith(' feat')) out[id as SkillId] = source;
  return out;
}

export interface ExpertisePendingProps {
  character: Character;
  onChange: (next: Character) => void;
  status?: ExpertiseStatus;
}

/**
 * The Expertise pick in the Advancement "Choices Pending" list. Shown only
 * while picks remain; the skills tab checkbox stays available for manual edits.
 * Counts come from logic/expertise.ts (class features: PHB 2024 Bard, Ranger,
 * Rogue, Wizard). Checking more than are granted is allowed — see
 * {@link ExpertiseOverNote} for the warning.
 */
export function ExpertisePending({ character, onChange, status }: ExpertisePendingProps) {
  const s = status ?? expertiseStatus(character);
  // Expertise needs proficiency: with too few proficient skills the requirement was lowered, and the note says so.
  if (s.remaining === 0) {
    return s.note ? (
      <li className={styles.item} data-testid="pending-expertise-note" role="note">
        {s.note}
      </li>
    ) : null;
  }

  const sources = s.earned
    .map((e) => (e.grant.count > 1 ? `${e.label} (${e.grant.count})` : e.label))
    .join(', ');
  // Skills worth showing: proficient ones (with or without Expertise yet). If
  // every outstanding grant is restricted (Wizard Scholar) only those skills.
  const choices = SKILLS.filter((skill) => {
    const t = effectiveSkillTraining(character, skill.id);
    if (!t.proficient) return false;
    return s.restrictedTo === undefined || s.restrictedTo.includes(skill.id);
  });

  const featHeld = featExpertiseSources(character);
  const toggle = (id: SkillId, value: boolean) => onChange(setSkillExpertise(character, id, value));

  return (
    <li className={styles.item} data-testid="pending-expertise" id="fix-expertise" tabIndex={-1}>
      <span>
        Choose {s.remaining} more Expertise skill{s.remaining === 1 ? '' : 's'} ({s.chosen} of{' '}
        {s.owed} chosen) — from {sources}
      </span>
      {choices.length === 0 ? (
        <span className={styles.hint}>
          No eligible skills: Expertise needs a skill you are proficient in.
        </span>
      ) : (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Expertise skills</legend>
          {choices.map((skill) => {
            const t = effectiveSkillTraining(character, skill.id);
            // Expertise a feat already grants cannot be taken again in the same skill (PHB 2024 glossary).
            const fromFeat = featHeld[skill.id];
            return (
              <label key={skill.id} className={styles.option}>
                <input
                  type="checkbox"
                  checked={t.expertise}
                  disabled={fromFeat !== undefined}
                  onChange={(e) => toggle(skill.id, e.target.checked)}
                />
                {skill.name}
                {fromFeat !== undefined && <span> ({alreadyGrantedText(fromFeat)})</span>}
              </label>
            );
          })}
        </fieldset>
      )}
    </li>
  );
}

/** A non-blocking warning when more Expertise is marked than the classes grant. */
export function ExpertiseOverNote({ status }: { status: ExpertiseStatus }) {
  if (status.over === 0) return null;
  return (
    <p className={styles.warning} role="note" data-testid="expertise-over-note">
      Expertise: {status.chosen} skills marked, but your class features grant {status.owed}. Feats,
      subclass features or house rules can account for the difference; otherwise untick the extras
      in the Overview's Abilities, Saves &amp; Skills card (Edit).
    </p>
  );
}
