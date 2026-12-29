import { useState } from 'react';
import { Dices } from 'lucide-react';
import type { Ability, Character } from '../../types/character';
import { ABILITIES, ABILITY_ABBR, ABILITY_NAMES } from '../../types/character';
import { allSavingThrowBreakdowns, savingThrowProficiency } from '../../logic/saving-throws';
import { saveConditionEffects } from '../../logic/save-conditions';
import { exhaustionLevelOf } from '../../logic/conditions';
import { formatSigned } from '../../logic/breakdown';
import { resolveSaveTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { useD20Roller } from '../shared/useD20Roller';
import { bonusText, type OneTapRoll } from '../../logic/one-tap-roll';
import styles from './SavesPanel.module.css';

export interface SavesPanelProps {
  character: Character;
}

interface LastResult {
  ability: Ability;
  natural: number;
  total: number;
  mode: OneTapRoll['mode'];
  bonus?: OneTapRoll['bonus'];
}

/**
 * The six saving throws as one-tap rolls for the Combat page, as a compact row
 * of six chips (three per row only in a very narrow card). Each tile shows the
 * bonus (with its breakdown tooltip), flags what the character's conditions do to
 * that save (an automatic failure, or Disadvantage), and rolls through the shared
 * RollPrompt, which honors the manual-dice setting and adds the Exhaustion penalty.
 *
 * No rule is computed here: the bonus comes from logic/saving-throws.ts and the
 * condition effects from logic/save-conditions.ts. The panel never compares a roll
 * to a DC; the DM tells the player whether it succeeded.
 */
export function SavesPanel({ character }: SavesPanelProps) {
  const [last, setLast] = useState<LastResult | null>(null);

  const withExhaustion = allSavingThrowBreakdowns(character);
  const withoutExhaustion = allSavingThrowBreakdowns(character, { exhaustion: false });
  const concentrating = character.concentration !== undefined;

  const roller = useD20Roller((r, info) => {
    setLast({ ability: info.key as Ability, natural: r.natural, total: r.total, mode: r.mode, bonus: r.bonus });
  });

  // One tap rolls in the condition-suggested mode; manual dice open the dialog (UX report P6).
  const roll = (ability: Ability) => {
    const fx = saveConditionEffects(character, ability);
    const name = ABILITY_NAMES[ability];
    roller.start(
      {
        title: `${name} saving throw`,
        exhaustionLevel: exhaustionLevelOf(character),
        modifiers: withoutExhaustion[ability].components,
        initialMode: fx.autoFailFrom.length === 0 && fx.disadvantageFrom.length > 0 ? 'disadvantage' : 'normal',
        hint:
          fx.autoFailFrom.length > 0
            ? `${fx.autoFailFrom.join(', ')}: you automatically fail ${name} saving throws.`
            : fx.disadvantageFrom.length > 0
              ? `${fx.disadvantageFrom.join(', ')}: Disadvantage on ${name} saving throws.`
              : undefined,
        confirmLabel: 'Done',
      },
      ability,
    );
  };
  return (
    <Card>
      <SectionHeader icon={Dices} title="Saving Throws" />
      <div className={styles.gridWrap}>
      <div className={styles.grid}>
        {ABILITIES.map((ability) => {
          const name = ABILITY_NAMES[ability];
          const breakdown = withExhaustion[ability];
          const fx = saveConditionEffects(character, ability);
          const prof = savingThrowProficiency(character, ability);
          const autoFail = fx.autoFailFrom.length > 0;
          return (
            <div key={ability} className={styles.tile} data-testid={`save-${ability}`}>
              <span className={styles.name}>
                <MaybeContentTooltip
                  content={resolveSaveTooltip(ability, character)}
                  ariaLabel={`About ${name} saving throw`}
                >
                  {ABILITY_ABBR[ability]}
                </MaybeContentTooltip>
                {prof.proficient && (
                  <span className={styles.prof} title="Proficient" aria-label="Proficient" role="img">
                    &#9679;
                  </span>
                )}
              </span>
              <span className={styles.bonus}>
                <CalculatedValue label={`${name} Save`} breakdown={breakdown}>
                  {formatSigned(breakdown.total)}
                </CalculatedValue>
              </span>
              {autoFail && (
                <span className={styles.warn}>Auto-fail ({fx.autoFailFrom.join(', ')})</span>
              )}
              {!autoFail && fx.disadvantageFrom.length > 0 && (
                <span className={styles.warn}>Disadvantage ({fx.disadvantageFrom.join(', ')})</span>
              )}
              <button
                type="button"
                className={styles.rollBtn}
                aria-label={`Roll ${name} saving throw`}
                onClick={() => roll(ability)}
              >
                <Dices size={16} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
      </div>

      {concentrating && <p className={styles.note}>Use the Constitution save for a Concentration check.</p>}
      <p className={last ? styles.result : styles.resultEmpty} role="status" aria-live="polite" data-testid="save-result">
        {last
          ? `${ABILITY_NAMES[last.ability]} save: ${last.total} (rolled ${last.natural}${
              last.mode === 'advantage' ? ', Advantage' : last.mode === 'disadvantage' ? ', Disadvantage' : ''
            }${bonusText(last.bonus)})`
          : ''}
      </p>

      {roller.chips}
      {roller.prompt}
    </Card>
  );
}
