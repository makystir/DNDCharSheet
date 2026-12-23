import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { SpellPickList } from '../../shared/SpellPickList';
import { applyMysticArcanum, arcanumPickSource, arcanumSpellOptions, setMysticArcanumExpended, warlockArcanumLevels } from '../../../logic/mystic-arcanum';
import { proficienciesAlreadyGranted } from '../../../logic/proficiency-granted';
import styles from './MysticArcanumCard.module.css';

interface MysticArcanumCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * Mystic Arcanum (PHB 2024 "Warlock: Mystic Arcanum"): one Warlock spell for each arcanum level the Warlock class
 * level grants (6 at Warlock 11, 7 at 13, 8 at 15, 9 at 17), cast once without a spell slot and recovered on a Long
 * Rest (the Expended box is the free-cast tracker). A spell another source already grants is listed but disabled with
 * the source named. Picking another spell replaces the earlier one. Renders nothing below Warlock level 11, and works
 * for a multiclass Warlock because the levels come from the Warlock entry. Carries `fix-mystic-arcanum`.
 *
 * The levels, the options and the write all come from logic/mystic-arcanum and logic/proficiency-granted.
 */
export function MysticArcanumCard({ character, onChange }: MysticArcanumCardProps) {
  const levels = warlockArcanumLevels(character);
  if (levels.length === 0) return null;
  const sc = character.spellcasting;
  return (
    <Card anchor="mystic-arcanum">
      <SectionHeader icon={Sparkles} title="Mystic Arcanum" />
      <p className={styles.note}>
        Choose one Warlock spell for each arcanum level. Each is cast once without a spell slot and recovers on a Long Rest.
        Picking another spell replaces your earlier choice.
      </p>
      {levels.map((lvl) => {
        const chosen = sc?.mysticArcana?.[lvl];
        const expended = sc?.mysticArcanaExpended?.[lvl] ?? false;
        return (
          <section key={lvl} className={styles.level} aria-label={`Level ${lvl} Mystic Arcanum`} data-testid={`mystic-arcanum-${lvl}`}>
            <h4 className={styles.name}>
              Level {lvl} Arcanum: {chosen ? '1 of 1' : '0 of 1'} chosen
            </h4>
            <SpellPickList
              spells={arcanumSpellOptions(lvl)}
              selectedIds={chosen ? [chosen] : []}
              atCap={false}
              showDetails
              unavailableIds={proficienciesAlreadyGranted(character, 'spell', [arcanumPickSource(lvl)])}
              collapseUnselected={{
                label: `level ${lvl} spells you can choose`,
                sessionKey: `${character.id}:arcanum:${lvl}`,
                chosen: chosen ? 1 : 0,
                cap: 1,
              }}
              onToggle={(id, checked) => onChange(applyMysticArcanum(character, lvl, checked ? id : undefined))}
            />
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={expended}
                disabled={chosen === undefined}
                aria-label={`Level ${lvl} arcanum expended`}
                onChange={(e) => onChange(setMysticArcanumExpended(character, lvl, e.target.checked))}
              />
              <span>Expended (cast since your last Long Rest)</span>
            </label>
          </section>
        );
      })}
    </Card>
  );
}
