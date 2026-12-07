import type { SkillId } from '../../types/character';
import { SKILLS } from '../../types/character';
import { getFeat } from '../../data/feats';
import { originFeatNeeds, TOOL_NAMES } from '../../logic/origin-feats';
import { resolveFeatTooltip } from '../../logic/tooltip-content';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './CreationWizard.module.css';

/** The proficiency picks an Origin feat asks for, as the wizard holds them. */
export interface OriginFeatPicks {
  skills: SkillId[];
  tools: string[];
}

export interface OriginFeatChoicesProps {
  /** The Origin feat the picks belong to. */
  featId: string;
  /** Where the feat comes from, e.g. "background" or "Versatile". */
  source: string;
  picks: OriginFeatPicks;
  onChange: (next: OriginFeatPicks) => void;
  /** Skills that cannot be picked, each with what already grants it (see skillsAlreadyGranted). */
  unavailableSkills: Partial<Record<SkillId, string>>;
  /** Tools that cannot be picked (the background's tool, the other feat's picks). */
  unavailableTools: readonly string[];
}

const SKILL_PREFIX = 'skill:';
const TOOL_PREFIX = 'tool:';

/**
 * The proficiency picks of an Origin feat, shared by the Background step (the
 * background's feat) and the Species step (Human Versatile): Crafter picks three
 * different Artisan's Tools from the Fast Crafting table (PHB 2024 L8474),
 * Musician three Musical Instruments (L8520), Skilled any three skills or tools
 * (L8536). Skills already granted are disabled with the reason. Magic Initiate's
 * spell picks are not collected here yet, so it shows a note instead.
 *
 * No rule is computed here: the counts and lists come from logic/origin-feats.
 */
export function OriginFeatChoices({
  featId,
  source,
  picks,
  onChange,
  unavailableSkills,
  unavailableTools,
}: OriginFeatChoicesProps) {
  const feat = getFeat(featId);
  const needs = originFeatNeeds(featId);
  if (!feat || (needs.tools === 0 && needs.skillsOrTools === 0 && !needs.spellsLater)) return null;

  const tip = resolveFeatTooltip(feat.id);
  const name = tip ? <ContentTooltip content={tip}>{feat.name}</ContentTooltip> : feat.name;
  const count = needs.tools > 0 ? needs.tools : needs.skillsOrTools;
  const taken = new Set(unavailableTools);

  /** The slots of a Skilled pick: skills first, then tools. */
  const entries = [...picks.skills.map((s) => `${SKILL_PREFIX}${s}`), ...picks.tools.map((t) => `${TOOL_PREFIX}${t}`)];
  const setEntries = (next: string[]) => {
    const kept = next.filter(Boolean);
    onChange({
      skills: kept.filter((e) => e.startsWith(SKILL_PREFIX)).map((e) => e.slice(SKILL_PREFIX.length) as SkillId),
      tools: kept.filter((e) => e.startsWith(TOOL_PREFIX)).map((e) => e.slice(TOOL_PREFIX.length)),
    });
  };
  const setSlot = (list: string[], index: number, value: string): string[] => {
    const next = [...list];
    if (value === '') next.splice(index, 1);
    else next[index] = value;
    return next;
  };

  return (
    <fieldset className={styles.fieldset} data-testid={`origin-feat-${source}`}>
      <legend className={styles.fieldLabel}>
        {name} ({source} feat)
      </legend>
      <p className={styles.hint}>{feat.effect}</p>
      {needs.spellsLater && (
        <p className={styles.hint} role="note">
          The spells for {feat.name} are not chosen in this step yet.
        </p>
      )}
      {needs.tools > 0 && (
        <>
          <p className={styles.hint}>
            Choose {needs.tools} {featId === 'musician' ? 'Musical Instruments' : "Artisan's Tools from the Fast Crafting table"}.{' '}
            {picks.tools.length} of {needs.tools} chosen.
          </p>
          {Array.from({ length: needs.tools }).map((_, i) => (
            <select
              key={i}
              className={styles.select}
              value={picks.tools[i] ?? ''}
              aria-label={`${feat.name} pick ${i + 1} (${source})`}
              onChange={(e) => onChange({ ...picks, tools: setSlot(picks.tools, i, e.target.value) })}
            >
              <option value="">— Choose —</option>
              {needs.toolOptions.map((tool) => {
                const own = picks.tools[i] === tool;
                const reason = taken.has(tool)
                  ? ' (already proficient)'
                  : picks.tools.includes(tool) && !own
                    ? ' (already picked)'
                    : '';
                return (
                  <option key={tool} value={tool} disabled={reason !== '' && !own}>
                    {tool}
                    {reason}
                  </option>
                );
              })}
            </select>
          ))}
        </>
      )}
      {needs.skillsOrTools > 0 && (
        <>
          <p className={styles.hint}>
            Choose {count} skills or tools, in any combination. {entries.length} of {count} chosen.
          </p>
          {Array.from({ length: count }).map((_, i) => (
            <select
              key={i}
              className={styles.select}
              value={entries[i] ?? ''}
              aria-label={`${feat.name} pick ${i + 1} (${source})`}
              onChange={(e) => setEntries(setSlot(entries, i, e.target.value))}
            >
              <option value="">— Choose a skill or tool —</option>
              <optgroup label="Skills">
                {SKILLS.map((s) => {
                  const value = `${SKILL_PREFIX}${s.id}`;
                  const granted = unavailableSkills[s.id];
                  const reason =
                    granted !== undefined
                      ? ` (already granted by ${granted})`
                      : entries.includes(value) && entries[i] !== value
                        ? ' (already picked)'
                        : '';
                  return (
                    <option key={s.id} value={value} disabled={reason !== '' && entries[i] !== value}>
                      {s.name}
                      {reason}
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label="Tools">
                {TOOL_NAMES.map((tool) => {
                  const value = `${TOOL_PREFIX}${tool}`;
                  const reason = taken.has(tool)
                    ? ' (already proficient)'
                    : entries.includes(value) && entries[i] !== value
                      ? ' (already picked)'
                      : '';
                  return (
                    <option key={tool} value={value} disabled={reason !== '' && entries[i] !== value}>
                      {tool}
                      {reason}
                    </option>
                  );
                })}
              </optgroup>
            </select>
          ))}
        </>
      )}
    </fieldset>
  );
}
