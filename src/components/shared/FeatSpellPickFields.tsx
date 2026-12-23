import type { Ability } from '../../types/character';
import { ABILITY_NAMES } from '../../types/character';
import type { SpellId } from '../../data/spells';
import {
  FEAT_SPELL_ABILITIES,
  featLevel1Count,
  featSpellOptions,
  featSpellRule,
  type FeatSpellPicks,
} from '../../logic/feat-spell-rules';
import { SpellPickList } from './SpellPickList';
import styles from './FeatSpellPickFields.module.css';

export interface FeatSpellPickFieldsProps {
  featId: string;
  featName: string;
  picks: FeatSpellPicks;
  onChange: (next: FeatSpellPicks) => void;
  /** The character level, which sets how many Ritual Caster spells are taken (the Proficiency Bonus). */
  characterLevel: number;
  /** Spells another source already grants, by spell id with the source in words (proficienciesAlreadyGranted). */
  unavailable: Readonly<Record<string, string>>;
  /** Picks that cannot be changed (a complete set without the retraining house rule). They stay ticked. */
  lockedIds?: readonly SpellId[];
  /** Show only the chosen spells and fold the rest (the sheet's card). The key identifies the folds in sessionStorage. */
  collapseKey?: string;
}

/**
 * The spell picks of one feat: Magic Initiate (two cantrips, one level 1 spell, the spellcasting ability), Fey-Touched,
 * Shadow-Touched (one level 1 spell of two schools) and Ritual Caster (Proficiency Bonus Ritual spells). Used by the
 * feat dialog on Level Up and by the Spells page. The counts, lists and ability rule come from logic/feat-spell-rules
 * (PHB 2024 chapter 5 "Feat List"); nothing is computed here. Renders nothing for a feat with no pick.
 */
export function FeatSpellPickFields({ featId, featName, picks, onChange, characterLevel, unavailable, lockedIds = [], collapseKey }: FeatSpellPickFieldsProps) {
  const rule = featSpellRule(featId);
  if (!rule) return null;
  const level1Cap = featLevel1Count(rule, characterLevel);
  const toggle = (ids: SpellId[], id: SpellId, on: boolean): SpellId[] => (on ? [...ids, id] : ids.filter((x) => x !== id));
  const listName = rule.list ? rule.list.charAt(0).toUpperCase() + rule.list.slice(1) : undefined;
  const level1Kind = rule.schools
    ? `level 1 ${rule.schools.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' or ')} spell`
    : rule.ritualOnly
      ? 'level 1 spells with the Ritual tag'
      : `level 1 ${listName} spell`;
  return (
    <div className={styles.fields} data-testid={`feat-spell-fields-${featId}`}>
      {rule.abilityFrom === 'chosen' ? (
        <>
          <label className={styles.heading} htmlFor={`feat-spell-ability-${featId}`}>
            {featName} spellcasting ability
          </label>
          <select
            id={`feat-spell-ability-${featId}`}
            className={styles.select}
            value={picks.ability ?? ''}
            aria-label={`${featName} spellcasting ability`}
            onChange={(e) => {
              const { ability: _drop, ...rest } = picks;
              onChange(e.target.value ? { ...rest, ability: e.target.value as Ability } : rest);
            }}
          >
            <option value="">— Choose —</option>
            {FEAT_SPELL_ABILITIES.map((a) => (
              <option key={a} value={a}>
                {ABILITY_NAMES[a]}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p className={styles.hint}>The spellcasting ability is the ability this feat increases.</p>
      )}
      {rule.cantrips > 0 && (
        <>
          <h4 className={styles.heading}>
            {listName} cantrips: choose {rule.cantrips} ({picks.cantrips.length} chosen)
          </h4>
          <SpellPickList
            spells={featSpellOptions(rule, 'cantrip')}
            selectedIds={picks.cantrips}
            atCap={picks.cantrips.length >= rule.cantrips}
            lockedIds={picks.cantrips.filter((id) => lockedIds.includes(id))}
            lockedLabel="saved"
            showDetails
            filterable
            filterLabel={`${featName} cantrips`}
            unavailableIds={unavailable}
            collapseUnselected={
              collapseKey === undefined
                ? undefined
                : {
                    label: 'cantrips you can learn',
                    sessionKey: `${collapseKey}:cantrips`,
                    chosen: picks.cantrips.length,
                    cap: rule.cantrips,
                  }
            }
            onToggle={(id, on) => onChange({ ...picks, cantrips: toggle(picks.cantrips, id, on) })}
          />
        </>
      )}
      {level1Cap > 0 && (
        <>
          <h4 className={styles.heading}>
            Choose {level1Cap} {level1Kind} ({picks.level1.length} chosen)
          </h4>
          <SpellPickList
            spells={featSpellOptions(rule, 'level1')}
            selectedIds={picks.level1}
            atCap={picks.level1.length >= level1Cap}
            lockedIds={picks.level1.filter((id) => lockedIds.includes(id))}
            lockedLabel="saved"
            showDetails
            filterable
            filterLabel={`${featName} level 1 spells`}
            unavailableIds={unavailable}
            collapseUnselected={
              collapseKey === undefined
                ? undefined
                : {
                    label: 'level 1 spells you can learn',
                    sessionKey: `${collapseKey}:level1`,
                    chosen: picks.level1.length,
                    cap: level1Cap,
                  }
            }
            onToggle={(id, on) => onChange({ ...picks, level1: toggle(picks.level1, id, on) })}
          />
        </>
      )}
    </div>
  );
}
