import { useState } from 'react';
import { Dices } from 'lucide-react';
import type { Character } from '../../types/character';
import { ABILITIES, ABILITY_ABBR, ABILITY_NAMES, SKILLS } from '../../types/character';
import type { Breakdown, BreakdownComponent } from '../../logic/breakdown';
import { formatSigned } from '../../logic/breakdown';
import { abilityModifierBreakdown } from '../../logic/abilities';
import { exhaustionLevelOf } from '../../logic/conditions';
import { effectiveAbilityScores } from '../../logic/feats';
import { describeRoll } from '../../logic/one-tap-roll';
import { allSavingThrowBreakdowns } from '../../logic/saving-throws';
import { allSkillBreakdowns } from '../../logic/skills';
import { checkAdvice } from '../../logic/check-conditions';
import { CalculatedValue } from '../shared/CalculatedValue';
import { CheckConditionNote } from '../shared/CheckConditionNote';
import { RollResultBar } from '../shared/RollResultBar';
import { useD20Roller } from '../shared/useD20Roller';
import styles from './CheckRollList.module.css';

interface CheckRow {
  key: string;
  title: string;
  name: string;
  /** Shown bonus with its breakdown (includes Exhaustion for saves and skills, as on the Overview). */
  shown: Breakdown;
  modifiers: BreakdownComponent[];
  /** Saving throws are not ability checks, so check advice does not apply to them. */
  save?: boolean;
}

/**
 * Every ability check, saving throw and skill as a one-tap roll, for the Actions sheet (UX report P7).
 * The bonuses come from the same breakdown functions as the Overview card; each roll adds the Exhaustion
 * penalty once. A filter box narrows the 30 rows. The result stays on screen with Normal / Adv / Dis chips.
 */
export function CheckRollList({ character }: { character: Character }) {
  const [filter, setFilter] = useState('');
  const [resultText, setResultText] = useState('');
  const [sourceInSight, setSourceInSight] = useState(false);
  const roller = useD20Roller((roll, info) => setResultText(`${info.key}: ${describeRoll(roll)}`));

  const scores = effectiveAbilityScores(character);
  const saves = allSavingThrowBreakdowns(character, { exhaustion: false });
  const skills = allSkillBreakdowns(character, { exhaustion: false });
  const savesShown = allSavingThrowBreakdowns(character);
  const skillsShown = allSkillBreakdowns(character);
  const groups: { heading: string; rows: CheckRow[] }[] = [
    {
      heading: 'Ability checks',
      rows: ABILITIES.map((a) => {
        const b = abilityModifierBreakdown(a, scores[a]);
        return { key: `abil-${a}`, title: `${ABILITY_NAMES[a]} check`, name: `${ABILITY_NAMES[a]} (${ABILITY_ABBR[a]})`, shown: b, modifiers: b.components };
      }),
    },
    {
      heading: 'Saving throws',
      rows: ABILITIES.map((a) => ({
        key: `save-${a}`,
        title: `${ABILITY_NAMES[a]} saving throw`,
        name: `${ABILITY_NAMES[a]} save`,
        shown: savesShown[a],
        modifiers: saves[a].components,
        save: true,
      })),
    },
    {
      heading: 'Skills',
      rows: [...SKILLS]
        .sort((x, y) => x.name.localeCompare(y.name))
        .map((s) => ({
          key: `skill-${s.id}`,
          title: `${s.name} check`,
          name: `${s.name} (${ABILITY_ABBR[s.ability]})`,
          shown: skillsShown[s.id],
          modifiers: skills[s.id].components,
        })),
    },
  ];
  const needle = filter.trim().toLowerCase();
  // Poisoned and Frightened suggest Disadvantage on ability and skill checks (PHB 2024; logic/check-conditions.ts).
  const advice = checkAdvice(character, sourceInSight);
  const roll = (row: CheckRow) =>
    roller.start({
      title: row.title,
      exhaustionLevel: exhaustionLevelOf(character),
      modifiers: row.modifiers,
      confirmLabel: 'Done',
      ...(row.save ? {} : { initialMode: advice.mode, hint: advice.hint }),
    });

  return (
    <div className={styles.list}>
      {resultText && roller.last && (
        <RollResultBar
          text={resultText}
          chips={roller.chips}
          onDismiss={() => {
            setResultText('');
            roller.dismiss();
          }}
        />
      )}
      <CheckConditionNote character={character} sourceInSight={sourceInSight} onSourceInSightChange={setSourceInSight} />
      <input
        type="search"
        className={styles.filter}
        value={filter}
        placeholder="Filter, for example Perception"
        aria-label="Filter checks"
        onChange={(e) => setFilter(e.target.value)}
      />
      {groups.map((g) => {
        const rows = g.rows.filter((r) => r.name.toLowerCase().includes(needle) || r.title.toLowerCase().includes(needle));
        if (rows.length === 0) return null;
        return (
          <section key={g.heading} aria-label={g.heading}>
            <h4 className={styles.heading}>{g.heading}</h4>
            <ul className={styles.rows}>
              {rows.map((r) => (
                <li key={r.key} className={styles.row}>
                  <span className={styles.name}>{r.name}</span>
                  <span className={styles.bonus}>
                    <CalculatedValue label={r.title + ' bonus'} breakdown={r.shown}>
                      {formatSigned(r.shown.total)}
                    </CalculatedValue>
                  </span>
                  <button type="button" className={styles.rollBtn} aria-label={`Roll ${r.title}`} onClick={() => roll(r)}>
                    <Dices size={16} aria-hidden="true" /> Roll
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {roller.prompt}
    </div>
  );
}
