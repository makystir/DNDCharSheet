import { useState } from 'react';
import type { Character, ClassChoiceKey, SkillId } from '../../../types/character';
import { SKILLS } from '../../../types/character';
import {
  choiceOwedBreakdown,
  choiceStatus,
  invocationEligibility,
  parseInvocationEntry,
  removeClassChoice,
  setClassChoice,
  toggleClassChoice,
  CLASS_CHOICE_GRANTS,
} from '../../../logic/class-choices';
import type { ChoiceStatus } from '../../../logic/class-choices';
import { choiceOptionUnavailable, choiceOptionViews, choicePool, choiceReplacementViews, landGrantedSpellNames } from '../../../logic/class-choice-options';
import type { ChoiceOptionView } from '../../../logic/class-choice-options';
import { multiclassPickStatus, setMulticlassSkill } from '../../../logic/multiclass-picks';
import { alreadyGrantedText, proficienciesAlreadyGranted, replacementLabel, replacementReason } from '../../../logic/proficiency-granted';
import type { MulticlassPick } from '../../../logic/multiclass-picks';
import { applyLessonsFeat, LESSONS_INVOCATION_ID, lessonsFeatOptions, pendingLessons } from '../../../logic/invocation-feats';
import { getFeat } from '../../../data/feats';
import { effectiveAbilityScores } from '../../../logic/feats';
import { FeatAllocationDialog } from '../../shared/FeatAllocationDialog';
import { applyInvocationCantrip, invocationCantripHint, invocationCantripOptions, isCantripInvocation, pendingInvocationCantrips } from '../../../logic/invocation-params';
import { getClass } from '../../../data/classes';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { ContentTooltip } from '../../shared/ContentTooltip';
import styles from './ClassChoicesPending.module.css';

interface PickerProps {
  character: Character;
  onChange: (next: Character) => void;
  status: ChoiceStatus;
}

const grantOf = (key: ClassChoiceKey) => CLASS_CHOICE_GRANTS.find((g) => g.key === key);

function OptionName({ option }: { option: ChoiceOptionView }) {
  return (
    <ContentTooltip
      content={{
        title: option.name,
        sections: [
          { label: 'Description', text: option.summary },
          { label: 'Source', text: option.source },
        ],
      }}
    >
      {option.name}
    </ContentTooltip>
  );
}

/** Display name of a stored entry ("agonizing-blast#fire-bolt" becomes "Agonizing Blast (fire-bolt)"). */
function entryName(options: ChoiceOptionView[], key: ClassChoiceKey, entry: string): string {
  if (key === 'warlock.invocations') {
    const { id, param } = parseInvocationEntry(entry);
    const name = options.find((o) => o.id === id)?.name ?? id;
    return param ? `${name} (${param})` : name;
  }
  return options.find((o) => o.id === entry)?.name ?? entry;
}

/**
 * Cantrip invocations (Agonizing Blast, Eldritch Spear, Repelling Blast; PHB 2024 L6908-6914, L6948-6952, L7056-7060):
 * name a known Warlock cantrip for one copy. With `entry` it completes a held copy that owes a cantrip; without it
 * a new copy is added. A cantrip another copy of the same invocation already names is disabled with that copy named.
 */
function CantripInvocationPick({ character, onChange, id, name, entry }: { character: Character; onChange: (c: Character) => void; id: string; name: string; entry?: string }) {
  const [cantrip, setCantrip] = useState('');
  const options = invocationCantripOptions(character, id, entry);
  const apply = () => {
    const next = applyInvocationCantrip(character, id, cantrip, entry);
    if (next === character) return;
    onChange(next);
    setCantrip('');
  };
  return (
    <span className={styles.addRow}>
      <select
        className={styles.addInput}
        value={cantrip}
        aria-label={entry ? `${name}: cantrip for this copy` : `${name}: cantrip`}
        title={`Choose ${invocationCantripHint(id)}`}
        onChange={(e) => setCantrip(e.target.value)}
      >
        <option value="">{options.length === 0 ? 'No known Warlock cantrips' : 'Choose a cantrip'}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={o.blockedBy !== undefined}>
            {o.name}
            {o.blockedBy !== undefined ? ` (${alreadyGrantedText(o.blockedBy)})` : ''}
          </option>
        ))}
      </select>
      <button type="button" disabled={cantrip === ''} onClick={apply} aria-label={entry ? `Set cantrip for ${name}` : `Add ${name} with cantrip`}>
        {entry ? 'Set' : 'Add'}
      </button>
      <span className={styles.hint}>Needs {invocationCantripHint(id)}.</span>
    </span>
  );
}
/**
 * Lessons of the First Ones (PHB 2024 L6998-7002): pick the Origin feat one copy grants. The feat's own picks (skills,
 * tools, spells) are asked for in the feat dialog. With `entry` it completes a held copy that owes a feat; without it a
 * new copy is added. A feat another copy names, or one already held and not Repeatable, is disabled with its source.
 */
function LessonsFeatPick({ character, onChange, name, entry }: { character: Character; onChange: (c: Character) => void; name: string; entry?: string }) {
  const [featId, setFeatId] = useState('');
  const [open, setOpen] = useState(false);
  const options = lessonsFeatOptions(character, entry);
  const feat = featId ? getFeat(featId) : undefined;
  return (
    <span className={styles.addRow}>
      <select
        className={styles.addInput}
        value={featId}
        aria-label={entry ? `${name}: Origin feat for this copy` : `${name}: Origin feat`}
        onChange={(e) => setFeatId(e.target.value)}
      >
        <option value="">Choose an Origin feat</option>
        {options.map((o) => (
          <option key={o.feat.id} value={o.feat.id} disabled={o.blockedBy !== undefined}>
            {o.feat.name}
            {o.blockedBy !== undefined ? ` (${alreadyGrantedText(o.blockedBy)})` : ''}
          </option>
        ))}
      </select>
      <button type="button" disabled={feat === undefined} onClick={() => setOpen(true)} aria-label={entry ? `Set Origin feat for ${name}` : `Add ${name} with Origin feat`}>
        {entry ? 'Set' : 'Add'}
      </button>
      {open && feat && (
        <FeatAllocationDialog
          effectiveBefore={effectiveAbilityScores(character)}
          feat={feat}
          slotLevel={0}
          character={character}
          onCancel={() => setOpen(false)}
          onConfirm={(selection) => {
            setOpen(false);
            const next = applyLessonsFeat(character, selection, entry);
            if (next !== character) {
              onChange(next);
              setFeatId('');
            }
          }}
        />
      )}
    </span>
  );
}/** The option list of one choice group: checkboxes (radios for single picks), invocations show prerequisites. */
export function ChoiceGroupPicker({ character, onChange, status }: PickerProps) {
  const options = choiceOptionViews(character, status.key);
  // A skill or tool another source already grants cannot be picked again (wizard audit Q2).
  const grantedBy = choiceOptionUnavailable(character, status.key);
  const grant = grantOf(status.key);
  const pool = choicePool(character, status.key, status.owed);
  const replacementViews = choiceReplacementViews(character, status.key, status.owed);
  const held = status.entries;
  const heldBases = held.map((e) => parseInvocationEntry(e).id);
  const single = status.owed === 1 && status.key !== 'warlock.invocations';

  if (options.length === 0) {
    return (
      <span className={styles.hint}>
        {grant?.kind === 'spells'
          ? 'No eligible spells in your Wizard spellbook yet. Add spells on the Spells page.'
          : 'No options available.'}
      </span>
    );
  }
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{status.label}</legend>
      {options.map((option) => {
        const checked = held.includes(option.id);
        const isInvocation = status.key === 'warlock.invocations';
        const eligibility = isInvocation ? invocationEligibility(character, option.id, heldBases) : { ok: true, reasons: [] };
        const taken = grantedBy[option.id];
        const disabled = !checked && (!eligibility.ok || taken !== undefined);
        const onToggle = () =>
          onChange(single ? setClassChoice(character, status.key, [option.id]) : toggleClassChoice(character, status.key, option.id));
        return (
          <span key={option.id} className={`${styles.option}${disabled ? ` ${styles.optionDisabled}` : ''}`}>
            <input
              type={single ? 'radio' : 'checkbox'}
              name={`choice-${status.key}`}
              aria-label={option.name}
              checked={checked}
              disabled={disabled}
              onChange={onToggle}
            />
            <OptionName option={option} />
            {disabled && (
              <span className={styles.reason}>
                ({[...eligibility.reasons, ...(taken !== undefined ? [`already granted by ${taken}`] : [])].join('; ')})
              </span>
            )}
            {checked && taken !== undefined && (
              <span className={styles.warning} role="note">
                Duplicate: already granted by {taken}. It does not count; uncheck it and choose another.
              </span>
            )}
            {isInvocation && isCantripInvocation(option.id) && !disabled && (
              <CantripInvocationPick character={character} onChange={onChange} id={option.id} name={option.name} />
            )}
            {isInvocation && option.id === LESSONS_INVOCATION_ID && !disabled && (
              <LessonsFeatPick character={character} onChange={onChange} name={option.name} />
            )}
          </span>
        );
      })}
      {replacementViews.map((option) => {
        const checked = held.includes(option.id);
        const ownPicked = held.filter((e) => pool?.ownFree.includes(e)).length;
        const replPicked = held.filter((e) => pool?.replacementIds.includes(e)).length;
        // A replacement opens once every free own-list entry is picked, up to the replacements allowed.
        const disabled = !checked && !(pool !== undefined && ownPicked >= pool.ownFree.length && replPicked < pool.replacementsAllowed);
        const className = getClass(grant?.classId ?? 'bard')?.name ?? 'class';
        return (
          <span key={`replacement-${option.id}`} className={`${styles.option}${disabled ? ` ${styles.optionDisabled}` : ''}`}>
            <input
              type="checkbox"
              name={`choice-${status.key}`}
              aria-label={replacementLabel(option.name, pool?.kind ?? 'skill')}
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(toggleClassChoice(character, status.key, option.id))}
            />
            <span title={replacementReason(className, pool?.kind ?? 'skill')}>{replacementLabel(option.name, pool?.kind ?? 'skill')}</span>
          </span>
        );
      })}
      {pool?.note && (
        <p className={styles.hint} role="note">
          {pool.note}
        </p>
      )}
    </fieldset>
  );
}

/** The chosen entries of a group with a Remove button each (the manual edit / swap affordance). */
function ChosenList({ character, onChange, status }: PickerProps) {
  const options = choiceOptionViews(character, status.key);
  if (status.entries.length === 0) return null;
  const lessonsOwing = status.key === 'warlock.invocations' ? pendingLessons(character) : [];
  const pendingCantrips = status.key === 'warlock.invocations' ? pendingInvocationCantrips(character) : [];
  return (
    <ul className={styles.chosen} aria-label={`${status.label} chosen`}>
      {status.entries.map((entry) => {
        const name = entryName(options, status.key, entry);
        const bad = status.invalid.includes(entry);
        // A pick another source grants is kept but does not count (DuplicateFlagsNote pattern): say so, not "prerequisite".
        const grantedBy = bad ? choiceOptionUnavailable(character, status.key)[entry] : undefined;
        return (
          <li key={entry} className={styles.chip}>
            <span>{name}</span>
            {pendingCantrips.includes(entry) && (
              <CantripInvocationPick character={character} onChange={onChange} id={parseInvocationEntry(entry).id} name={name} entry={entry} />
            )}
            {lessonsOwing.includes(entry) && (
              <LessonsFeatPick character={character} onChange={onChange} name={name} entry={entry} />
            )}
            {bad && grantedBy === undefined && <span className={styles.reason}>(prerequisite not met)</span>}
            {grantedBy !== undefined && <span className={styles.reason}>(Duplicate: already granted by {grantedBy}; it does not count)</span>}
            <button
              type="button"
              className={styles.removeBtn}
              aria-label={`Remove ${name}`}
              onClick={() => onChange(removeClassChoice(character, status.key, entry))}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Class-feature choices owed but not yet made, as items for the Advancement
 * "Choices Pending" list (one per group). Same pattern as ExpertisePending.
 */
export function ClassChoicesPending({
  character,
  onChange,
  statuses,
}: {
  character: Character;
  onChange: (next: Character) => void;
  statuses?: ChoiceStatus[];
}) {
  const pending = (statuses ?? choiceStatus(character)).filter((s) => s.remaining > 0);
  return (
    <>
      {pending.map((status) => (
        <li key={status.key} className={styles.item} data-testid={`pending-choice-${status.key}`}>
          <span>
            Choose {status.remaining} more {status.label} ({status.chosen} of {status.owed} chosen)
          </span>
          <ChoiceGroupPicker character={character} onChange={onChange} status={status} />
        </li>
      ))}
    </>
  );
}

/** Non-blocking warning when more is picked than the class grants, or a held pick fails a prerequisite. */
export function ClassChoicesOverNote({ statuses }: { statuses: ChoiceStatus[] }) {
  const over = statuses.filter((s) => s.over > 0);
  const invalid = statuses.filter((s) => s.invalid.length > 0);
  if (over.length === 0 && invalid.length === 0) return null;
  return (
    <>
      {over.map((s) => (
        <p key={`over-${s.key}`} className={styles.warning} role="note" data-testid={`choice-over-note-${s.key}`}>
          {s.label}: {s.chosen} chosen, but your class grants {s.owed}. Feats, subclass features or house
          rules can account for the difference; otherwise remove the extras.
        </p>
      ))}
      {invalid.map((s) => (
        <p key={`invalid-${s.key}`} className={styles.warning} role="note" data-testid={`choice-invalid-note-${s.key}`}>
          {s.label}: {s.invalid.length} pick{s.invalid.length === 1 ? '' : 's'} no longer valid (unknown or
          prerequisite not met). They are kept until you remove them.
        </p>
      ))}
    </>
  );
}

/** Read-only list of the chosen land's spells that are always prepared at the current Druid level. */
function LandSpellsNote({ character }: { character: Character }) {
  const names = landGrantedSpellNames(character);
  if (names.length === 0) return null;
  return (
    <p className={styles.count} data-testid="land-granted-spells">
      Always prepared (Circle spells for your Druid level, not counted against your prepared spells): {names.join(', ')}.
    </p>
  );
}

/**
 * The persistent "Class Choices" list: every group with its chosen values, the
 * owed count (with its derivation) and a picker for manual edits or swaps. The
 * PHB lets some choices be replaced on level-up or rest; this is a plain
 * editable list, no swap budget is tracked.
 */
export function ClassChoicesSection({
  character,
  onChange,
  statuses,
}: {
  character: Character;
  onChange: (next: Character) => void;
  statuses?: ChoiceStatus[];
}) {
  const all = statuses ?? choiceStatus(character);
  if (all.length === 0) return null;
  return (
    <ul className={styles.sectionList} aria-label="Class choices">
      {all.map((status) => {
        const grant = grantOf(status.key);
        return (
          <li key={status.key} className={styles.sectionItem} data-testid={`class-choice-${status.key}`}>
            <div className={styles.sectionHead}>
              <span>{status.label}</span>
              <span className={styles.count}>
                <CalculatedValue label={`${status.label} owed`} breakdown={choiceOwedBreakdown(character, status.key)}>
                  {status.chosen} of {status.owed} chosen
                </CalculatedValue>
              </span>
              {grant?.swappable && (
                <span className={styles.count}>You can replace these when the rules allow; edit the list below.</span>
              )}
            </div>
            <ChosenList character={character} onChange={onChange} status={status} />
            {status.key === 'druid.landType' && <LandSpellsNote character={character} />}
            <details>
              <summary>Edit {status.label}</summary>
              <ChoiceGroupPicker character={character} onChange={onChange} status={status} />
            </details>
          </li>
        );
      })}
    </ul>
  );
}

// ── Multiclass skill / instrument picks ──────────────────────────────────────

function MulticlassSkillPicker({ character, onChange, pick }: { character: Character; onChange: (c: Character) => void; pick: MulticlassPick }) {
  const entry = (character.classes ?? []).find((e) => e.id === pick.classId);
  const current: SkillId[] = entry?.skillChoices ?? [];
  const className = getClass(pick.classId)?.name ?? pick.classId;
  // A skill another source already grants (background, species, feats, other classes) is disabled with the source.
  const taken = proficienciesAlreadyGranted(character, 'skill', [`class-skills:${pick.classId}`]);
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{className} multiclass skill</legend>
      {SKILLS.filter((s) => pick.from?.includes(s.id)).map((skill) => {
        const checked = current.includes(skill.id);
        const source = taken[skill.id];
        const duplicate = checked && source !== undefined;
        return (
          <label key={skill.id} className={styles.option}>
            <input
              type="checkbox"
              checked={checked}
              disabled={!checked && source !== undefined}
              onChange={() => onChange(setMulticlassSkill(character, pick.classId, skill.id, !checked))}
            />
            {skill.name}
            {source !== undefined && !duplicate && <span className={styles.reason}> ({alreadyGrantedText(source)})</span>}
            {duplicate && <span className={styles.warning} role="note"> Duplicate: already granted by {source}. It does not count; uncheck it and choose another.</span>}
          </label>
        );
      })}
      {pick.note && <p className={styles.reason} role="note">{pick.note}</p>}
      {SKILLS.filter((s) => pick.replacementOptions?.includes(s.id)).map((skill) => {
        const checked = current.includes(skill.id);
        const blocked = !checked && setMulticlassSkill(character, pick.classId, skill.id, true) === character;
        return (
          <label key={`replacement-${skill.id}`} className={styles.option}>
            <input
              type="checkbox"
              checked={checked}
              disabled={blocked}
              aria-label={replacementLabel(skill.name, 'skill')}
              onChange={() => onChange(setMulticlassSkill(character, pick.classId, skill.id, !checked))}
            />
            <span title={replacementReason(className, 'skill')}>{replacementLabel(skill.name, 'skill')}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
/** Multiclass proficiency picks (Bard, Ranger, Rogue taken as a non-initial class) in Choices Pending. */
export function MulticlassPicksPending({
  character,
  onChange,
}: {
  character: Character;
  onChange: (next: Character) => void;
}) {
  const pending = multiclassPickStatus(character).filter((p) => p.remaining > 0);
  return (
    <>
      {pending.map((pick) => {
        const className = getClass(pick.classId)?.name ?? pick.classId;
        const noun = pick.kind === 'skill' ? 'skill' : 'Musical Instrument';
        const status: ChoiceStatus = {
          key: 'bard.multiclassInstrument',
          label: `${className} multiclass ${noun}`,
          owed: pick.owed,
          chosen: pick.chosen,
          remaining: pick.remaining,
          over: pick.over,
          invalid: [],
          duplicates: [],
          entries: character.classChoices?.['bard.multiclassInstrument'] ?? [],
        };
        return (
          <li key={`${pick.classId}-${pick.kind}`} className={styles.item} data-testid={`pending-multiclass-${pick.classId}-${pick.kind}`}>
            <span>
              Choose {pick.remaining} more {className} multiclass {noun} ({pick.chosen} of {pick.owed} chosen)
            </span>
            {pick.kind === 'skill' ? (
              <MulticlassSkillPicker character={character} onChange={onChange} pick={pick} />
            ) : (
              <ChoiceGroupPicker character={character} onChange={onChange} status={status} />
            )}
          </li>
        );
      })}
    </>
  );
}

/** Warning for multiclass picks beyond what the class grants (non-blocking). */
export function MulticlassPicksOverNote({ character }: { character: Character }) {
  const over = multiclassPickStatus(character).filter((p) => p.over > 0);
  if (over.length === 0) return null;
  return (
    <>
      {over.map((p) => (
        <p key={`${p.classId}-${p.kind}`} className={styles.warning} role="note" data-testid={`multiclass-over-${p.classId}-${p.kind}`}>
          {getClass(p.classId)?.name ?? p.classId} multiclass {p.kind}: {p.chosen} chosen, but the class grants{' '}
          {p.owed}. Remove the extras unless a feat or house rule gives more.
        </p>
      ))}
    </>
  );
}
