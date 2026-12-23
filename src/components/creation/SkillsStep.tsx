import { useState } from 'react';
import type { Ability, Character, SkillId } from '../../types/character';
import { ABILITY_ABBR, ABILITY_NAMES, SKILLS } from '../../types/character';
import { getClass } from '../../data/classes';
import { getBackground } from '../../data/backgrounds';
import type { BackgroundId } from '../../data/backgrounds';
import { getFeat } from '../../data/feats';
import type { SpeciesId } from '../../data/species';
import { speciesGrantedSkills } from '../../logic/skills';
import { skillsAlreadyGranted, type RemovedSkillPick } from '../../logic/skill-picks';
import { replacementLabel, replacementReason, type PickOptionsResult } from '../../logic/proficiency-granted';
import {
  resolveFeatTooltip,
  resolveSaveTooltip,
  resolveSkillTooltip,
} from '../../logic/tooltip-content';
import { skillsUsingPrimaryAbility } from '../../logic/creation-guidance';
import { TrainingList } from './TrainingList';
import { classGuidance } from '../../logic/class-guidance';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import styles from './CreationWizard.module.css';

export interface SkillsStepProps {
  classId: string;
  backgroundId: BackgroundId | '';
  speciesId: SpeciesId | '';
  /** Species sub-choices picked on the Species step (e.g. skillfulSkill). */
  speciesChoices: Record<string, string>;
  /** Skills picked for an Origin feat (Skilled) on the Background step or Human Versatile. */
  originSkills?: readonly SkillId[];
  /** The class skills picked so far. */
  chosen: SkillId[];
  onChange: (next: SkillId[]) => void;
  /** Picks removed because the background or species now grants the skill. */
  removed?: RemovedSkillPick[];
  /**
   * What the class list can still supply (pickOptions, own source 'class-skills' left out). When the class list has
   * fewer unused skills than the class needs, the rest open up to eplacementOptions (house rule).
   */
  pool?: PickOptionsResult;
}

const SKILL_NAME = Object.fromEntries(SKILLS.map((s) => [s.id, s.name])) as Record<SkillId, string>;


/**
 * Wizard "Skills" step. PHB 2024 Core <Class> Traits: the class grants two
 * Saving Throw Proficiencies automatically and lets you choose N skills from its
 * list (any skill for the Bard). Nothing here blocks the Next button: unfinished
 * picks are reminded about on the Overview ("Finish setting up").
 *
 * The PHB prints no "pick a different skill if you already have it" rule, only
 * that the Proficiency Bonus is never added twice (PHB 2024 "Proficiency
 * Bonus"), so a skill already granted by the background or species is disabled
 * with the reason (a pick there would be wasted).
 */
export function SkillsStep({
  classId,
  backgroundId,
  speciesId,
  speciesChoices,
  originSkills = [],
  chosen,
  onChange,
  removed = [],
  pool,
}: SkillsStepProps) {
  // One tap picks the suggested skills (the ones that use the class's main ability) up to the picks still owed.
  const [applied, setApplied] = useState(false);
  const cls = getClass(classId);
  const background = getBackground(backgroundId || undefined);
  if (!cls) return <p className={styles.hint}>Choose a class first.</p>;

  const { count, from } = cls.skillChoices;
  const options: SkillId[] = from === 'any' ? SKILLS.map((s) => s.id) : from;
  // Picks that count: every free class-list skill, plus replacements up to what the class list is short by.
  const ownFree = pool ? new Set<string>(pool.options) : undefined;
  const replacements = (pool ? pool.replacementOptions : []) as SkillId[];
  const replacementSet = new Set<string>(replacements);
  const ownPicked = ownFree ? chosen.filter((s) => ownFree.has(s)).length : chosen.length;
  const replPicked = chosen.filter((s) => replacementSet.has(s)).length;
  const need = pool ? pool.effectiveNeed : count;
  const valid = pool ? Math.min(need, ownPicked + Math.min(replPicked, pool.replacementsAllowed)) : chosen.length;
  const atCap = valid >= need;
  // A replacement can be picked only once every free class-list skill is picked.
  const canPickReplacement = pool !== undefined && !atCap && ownPicked >= pool.options.length && replPicked < pool.replacementsAllowed;

  // Skills already held from the background or species, with the source named.
  // A held skill cannot be picked again: it would add nothing (see skill-picks.ts).
  const held = skillsAlreadyGranted({ backgroundId, speciesId, speciesChoices, classSkills: chosen, originSkills }, 'class');
  const speciesSkills = speciesGrantedSkills({
    species: speciesId === '' ? undefined : { id: speciesId, ...speciesChoices },
  } as Character);

  const toggle = (skill: SkillId, checked: boolean) => {
    if (checked) {
      if (chosen.includes(skill) || atCap) return;
      if (replacementSet.has(skill) && !canPickReplacement) return;
      // A skill another source already grants is never a pick (duplicates are refused).
      if (held[skill] !== undefined) return;
      onChange([...chosen, skill]);
    } else {
      onChange(chosen.filter((s) => s !== skill));
    }
  };

  const feat = background ? getFeat(background.originFeatId) : undefined;
  // Suggest (never pick) the class skills that use the class's primary ability,
  // leaving out ones already held, so the player starts good at them.
  const suggested = skillsUsingPrimaryAbility(classId, options).filter((s) => held[s] === undefined);
  const primaryNames = cls.primaryAbilities
    .map((a) => ABILITY_NAMES[a as Ability])
    .join(classGuidance(classId)?.primaryIsOr ? ' or ' : ' and ');
  const savingThrows = cls.savingThrows as Ability[];
  const suggestedToAdd = suggested
    .filter((s) => !chosen.includes(s) && (ownFree === undefined || ownFree.has(s)))
    .slice(0, Math.max(0, need - valid));

  return (
    <>
      <section className={styles.grantedPanel} aria-label="Granted automatically">
        <h3 className={styles.guidanceTitle}>Granted automatically</h3>
        <p className={styles.hint}>You don&apos;t choose these. You are already proficient.</p>
        <ul className={styles.grantedList}>
          <li>
            Saving throws ({cls.name}):{' '}
            {savingThrows.map((a, i) => (
              <span key={a}>
                {i > 0 && ' & '}
                <MaybeContentTooltip content={resolveSaveTooltip(a)} ariaLabel={`About ${ABILITY_NAMES[a]} saving throw`}>
                  {ABILITY_NAMES[a]}
                </MaybeContentTooltip>
              </span>
            ))}
          </li>
          {cls.armorTraining.length > 0 && (
            <li>
              Armor training: <TrainingList entries={cls.armorTraining} />
            </li>
          )}
          {cls.weaponProficiencies.length > 0 && (
            <li>
              Weapons: <TrainingList entries={cls.weaponProficiencies} />
            </li>
          )}
          {cls.toolProficiencies.length > 0 && (
            <li>
              Tools: {cls.toolProficiencies.join(', ')}
              {(cls.id === 'bard' || cls.id === 'monk') && ' (you pick them on the Class Features step)'}
            </li>
          )}
          {background && (
            <li>
              Background skills ({background.name}):{' '}
              {background.skills.map((s, i) => (
                <span key={s}>
                  {i > 0 && ' & '}
                  <MaybeContentTooltip content={resolveSkillTooltip(s)} ariaLabel={`About ${SKILL_NAME[s]}`}>
                    {SKILL_NAME[s]}
                  </MaybeContentTooltip>
                </span>
              ))}
            </li>
          )}
          {background && feat && <li>
              Origin feat:{' '}
              <MaybeContentTooltip content={resolveFeatTooltip(feat.id)} ariaLabel={`About ${feat.name}`}>
                {feat.name}
              </MaybeContentTooltip>
            </li>}
          {Object.entries(speciesSkills).map(([skill, label]) => (
            <li key={skill}>
              Species skill ({label}):{' '}
              <MaybeContentTooltip content={resolveSkillTooltip(skill as SkillId)} ariaLabel={`About ${SKILL_NAME[skill as SkillId]}`}>
                {SKILL_NAME[skill as SkillId]}
              </MaybeContentTooltip>
            </li>
          ))}
        </ul>
      </section>

      <fieldset className={styles.fieldset}>
        <legend className={styles.fieldLabel}>
          Choose {need} class skill{need === 1 ? '' : 's'}
          {from === 'any' ? ' (any skill)' : ''}
        </legend>
        <p className={styles.hint} role="status" data-testid="skills-counter">
          {valid < need ? `Pick ${need - valid} more: ` : ''}
          {valid} of {need} chosen
          {valid < need ? '. You can finish this later.' : ''}
        </p>
        {pool?.note && (
          <p className={styles.hint} role="note" data-testid="skills-pool-note">
            {pool.note}
          </p>
        )}
        {removed.length > 0 && (
          <p className={styles.hint} role="alert" data-testid="skills-removed">
            {removed
              .map(
                (r) =>
                  `${SKILL_NAME[r.skill]} was removed from your ${r.from === 'class' ? 'class skill picks' : 'species skill choice'} because ${r.grantedBy} already grants it.`,
              )
              .join(' ')}{' '}
            Choose a replacement.
          </p>
        )}
        {suggested.length > 0 && (
          <div data-testid="skills-suggestion">
            <button
              type="button"
              className={styles.recommendBtn}
              disabled={suggestedToAdd.length === 0}
              onClick={() => {
                onChange([...chosen, ...suggestedToAdd]);
                setApplied(true);
              }}
            >
              Use suggestions
            </button>
            <p className={styles.hint}>
              Suggested for a {cls.name}: skills that use {primaryNames}, your main abilit{primaryNames.includes(' and ') ? 'ies' : 'y'}. They are tagged
              Suggested below. Hover or tap a skill to see what it&apos;s for.
            </p>
            <p className={styles.hint} role="status">
              {applied ? 'Suggestions applied. Change any of them.' : ''}
            </p>
          </div>
        )}
        <div className={styles.skillGrid}>
          {options.map((skill) => {
            const selected = chosen.includes(skill);
            const abilityAbbr = ABILITY_ABBR[SKILLS.find((s) => s.id === skill)!.ability];
            const source = held[skill];
            return (
              <div key={skill} className={styles.skillCell}>
                <label className={styles.skillRow}>
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={!selected && (atCap || source !== undefined)}
                    aria-label={SKILL_NAME[skill]}
                    onChange={(e) => toggle(skill, e.target.checked)}
                  />
                  <MaybeContentTooltip content={resolveSkillTooltip(skill)} ariaLabel={`About ${SKILL_NAME[skill]}`}>{SKILL_NAME[skill]}</MaybeContentTooltip>{' '}<span className={styles.skillAbility}>({abilityAbbr})</span>
                  {suggested.includes(skill) && (
                    <span className={`${styles.tag} ${styles.tagPrimary}`} data-testid={`skill-suggested-${skill}`}>
                      Suggested
                    </span>
                  )}
                </label>
                {source !== undefined && (
                  <span className={styles.skillNote}>
                    already granted by {source}
                    {selected ? ': uncheck it and pick another' : ': pick a different skill'} (Proficiency Bonus
                    isn&apos;t added twice)
                  </span>
                )}
              </div>
            );
          })}
          {replacements.map((skill) => {
            const selected = chosen.includes(skill);
            const abilityAbbr = ABILITY_ABBR[SKILLS.find((s) => s.id === skill)!.ability];
            return (
              <div key={`replacement-${skill}`} className={styles.skillCell}>
                <label className={styles.skillRow}>
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={!selected && !canPickReplacement}
                    aria-label={replacementLabel(SKILL_NAME[skill], 'skill')}
                    onChange={(e) => toggle(skill, e.target.checked)}
                  />
                  <span data-testid={`skill-replacement-${skill}`} title={replacementReason(cls.name, 'skill')}>
                    {replacementLabel(SKILL_NAME[skill], 'skill')}
                  </span>{' '}
                  <span className={styles.skillAbility}>({abilityAbbr})</span>
                </label>
              </div>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}
