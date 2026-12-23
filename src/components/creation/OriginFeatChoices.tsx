import type { Ability, SkillId } from '../../types/character';
import { ABILITY_NAMES, SKILLS } from '../../types/character';
import { spellsForClass, type SpellId } from '../../data/spells';
import { getFeat } from '../../data/feats';
import { originFeatNeeds, originFeatProgress, originToolPool, TOOL_NAMES } from '../../logic/origin-feats';
import { alreadyGrantedText, grantedReason, replacementLabel } from '../../logic/proficiency-granted';
import { resolveFeatTooltip } from '../../logic/tooltip-content';
import { ContentTooltip } from '../shared/ContentTooltip';
import { SpellPickList } from '../shared/SpellPickList';
import styles from './CreationWizard.module.css';

/** The proficiency picks an Origin feat asks for, as the wizard holds them. */
export interface OriginFeatPicks {
  skills: SkillId[];
  tools: string[];
  /** Magic Initiate: two cantrips, one level 1 spell, and the spellcasting ability (PHB 2024 p.201). */
  spells?: { cantrips: SpellId[]; level1: SpellId[]; ability?: Ability };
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
  /** Tools that cannot be picked, by lowercase name with what already grants each (see proficienciesAlreadyGranted). */
  unavailableTools: Readonly<Record<string, string>>;
  /** Magic Initiate spells another source already grants, by spell id with the source named. */
  unavailableSpells?: Readonly<Record<string, string>>;
  /** House rule "Replacement proficiency when a list is exhausted" (default on). */
  replacementRule?: boolean;
  /** Show only the chosen Magic Initiate spells and fold the rest (the sheet). Needs `sessionKey`; the wizard leaves it off. */
  collapseSpells?: boolean;
  /** Identifies the folds in sessionStorage; include the character id and the feat source. */
  sessionKey?: string;
}

const SKILL_PREFIX = 'skill:';
const TOOL_PREFIX = 'tool:';

/**
 * The proficiency picks of an Origin feat, shared by the Background step (the
 * background's feat) and the Species step (Human Versatile): Crafter picks three
 * different Artisan's Tools from the Fast Crafting table (PHB 2024 L8474),
 * Musician three Musical Instruments (L8520), Skilled any three skills or tools
 * (L8536). Skills already granted are disabled with the reason. Magic Initiate
 * (PHB 2024 p.201) takes two cantrips and one level 1 spell from its list plus a
 * spellcasting ability (Int, Wis or Cha).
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
  unavailableSpells = {},
  replacementRule = true,
  collapseSpells = false,
  sessionKey,
}: OriginFeatChoicesProps) {
  const feat = getFeat(featId);
  const needs = originFeatNeeds(featId);
  if (!feat || (needs.tools === 0 && needs.skillsOrTools === 0 && !needs.spellList)) return null;

  const tip = resolveFeatTooltip(feat.id);
  const name = tip ? <ContentTooltip content={tip}>{feat.name}</ContentTooltip> : feat.name;
  const count = needs.tools > 0 ? needs.tools : needs.skillsOrTools;
  // Crafter / Musician: when the own list has too few unused tools, the rest open to any tool (house rule), or the
  // requirement is lowered when the rule is off (see originToolPool).
  const toolPool = originToolPool(featId, unavailableTools, replacementRule);
  const toolProgress = originFeatProgress(featId, { tools: picks.tools }, unavailableTools, replacementRule);
  const replPicked = picks.tools.filter((t) => toolPool?.replacements.includes(t)).length;
  const ownFreePicked = picks.tools.filter((t) => toolPool?.freeOwn.includes(t)).length;
  const canPickReplacement = toolPool !== undefined && ownFreePicked >= toolPool.freeOwn.length && replPicked < toolPool.replacementsAllowed;
  /** " (already granted by X)" for a tool another source grants, else ''. */
  const toolReason = (tool: string): string => {
    const source = grantedReason(unavailableTools, tool);
    return source === undefined ? '' : ` (${alreadyGrantedText(source)})`;
  };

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
      {needs.spellList && (() => {
        const spells = picks.spells ?? { cantrips: [], level1: [] };
        const list = needs.spellList!;
        const listName = list.charAt(0).toUpperCase() + list.slice(1);
        const pool = spellsForClass(list);
        const set = (next: Partial<NonNullable<OriginFeatPicks['spells']>>) => onChange({ ...picks, spells: { ...spells, ...next } });
        const toggle = (ids: SpellId[], id: SpellId, on: boolean) => (on ? [...ids, id] : ids.filter((x) => x !== id));
        return (
          <>
            <p className={styles.hint}>
              Choose 2 {listName} cantrips, 1 level 1 {listName} spell and a spellcasting ability. {spells.cantrips.length} of 2
              cantrips, {spells.level1.length} of 1 spell chosen.
            </p>
            <label className={styles.fieldLabel} htmlFor={`mi-ability-${source}`}>
              {feat.name} spellcasting ability
            </label>
            <select
              id={`mi-ability-${source}`}
              className={styles.select}
              value={spells.ability ?? ''}
              aria-label={`${feat.name} spellcasting ability (${source})`}
              onChange={(e) => {
                const { ability: _drop, ...rest } = spells;
                onChange({ ...picks, spells: e.target.value ? { ...rest, ability: e.target.value as Ability } : rest });
              }}
            >
              <option value="">— Choose —</option>
              {(['int', 'wis', 'cha'] as const).map((a) => (
                <option key={a} value={a}>
                  {ABILITY_NAMES[a]}
                </option>
              ))}
            </select>
            <h4 className={styles.fieldLabel}>{listName} cantrips ({source})</h4>
            <SpellPickList
              spells={pool.filter((s) => s.level === 0)}
              selectedIds={spells.cantrips}
              atCap={spells.cantrips.length >= 2}
              showDetails
              filterable
              filterLabel={`${feat.name} cantrips (${source})`}
              unavailableIds={unavailableSpells}
              collapseUnselected={
                collapseSpells && sessionKey !== undefined
                  ? { label: 'cantrips you can learn', sessionKey: `${sessionKey}:cantrips`, chosen: spells.cantrips.length, cap: 2 }
                  : undefined
              }
              onToggle={(id, on) => set({ cantrips: toggle(spells.cantrips, id, on) })}
            />
            <h4 className={styles.fieldLabel}>{listName} level 1 spell ({source})</h4>
            <SpellPickList
              spells={pool.filter((s) => s.level === 1)}
              selectedIds={spells.level1}
              atCap={spells.level1.length >= 1}
              showDetails
              filterable
              filterLabel={`${feat.name} level 1 spells (${source})`}
              unavailableIds={unavailableSpells}
              collapseUnselected={
                collapseSpells && sessionKey !== undefined
                  ? { label: 'level 1 spells you can learn', sessionKey: `${sessionKey}:level1`, chosen: spells.level1.length, cap: 1 }
                  : undefined
              }
              onToggle={(id, on) => set({ level1: toggle(spells.level1, id, on) })}
            />
          </>
        );
      })()}
      {needs.tools > 0 && (
        <>
          <p className={styles.hint}>
            Choose {needs.tools} {featId === 'musician' ? 'Musical Instruments' : "Artisan's Tools from the Fast Crafting table"}.{' '}
            {toolProgress.have} of {toolProgress.need} chosen.
          </p>
          {toolPool?.note && (
            <p className={styles.hint} role="note" data-testid={`origin-tool-note-${source}`}>
              {toolPool.note}
            </p>
          )}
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
                const reason =
                  toolReason(tool) || (picks.tools.includes(tool) && !own ? ' (already picked)' : '');
                return (
                  <option key={tool} value={tool} disabled={reason !== '' && !own}>
                    {tool}
                    {reason}
                  </option>
                );
              })}
              {toolPool && toolPool.replacements.length > 0 && (
                <optgroup label="Any other tool instead">
                  {toolPool.replacements.map((tool) => {
                    const own = picks.tools[i] === tool;
                    const blocked = !own && (picks.tools.includes(tool) || !canPickReplacement);
                    return (
                      <option key={`replacement-${tool}`} value={tool} disabled={blocked}>
                        {replacementLabel(tool, 'tool')}
                      </option>
                    );
                  })}
                </optgroup>
              )}
            </select>
          ))}
        </>
      )}
      {needs.skillsOrTools > 0 && (
        <>
          <p className={styles.hint}>
            Choose {count} skills or tools, in any combination. {originFeatProgress(featId, { skills: picks.skills, tools: picks.tools }).have} of {count} chosen.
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
                  const reason =
                    toolReason(tool) || (entries.includes(value) && entries[i] !== value ? ' (already picked)' : '');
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
