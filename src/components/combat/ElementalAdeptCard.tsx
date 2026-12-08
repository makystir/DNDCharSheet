import { useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import type { Character, FeatSelection } from '../../types/character';
import { applyElementalAdeptType, elementalAdeptOptions, elementalAdeptSelections, elementalAdeptTypeOf } from '../../logic/elemental-adept';
import { alreadyGrantedText } from '../../logic/proficiency-granted';
import { resolveFeatTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './WeaponMastery.module.css';
export interface ElementalAdeptCardProps {
  character: Character;
  onChange: (next: Character) => void;
}
const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** One copy of the feat: shows its damage type, or a picker when none is chosen yet. */
function AdeptRow({ character, selection, onChange }: { character: Character; selection: FeatSelection; onChange: (next: Character) => void }) {
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const noteRef = useRef<HTMLParagraphElement>(null);
  const type = elementalAdeptTypeOf(selection);
  const options = elementalAdeptOptions(character, selection.level);
  const id = `elemental-adept-pick-${selection.level}`;
  const handleApply = () => {
    if (!pick) return;
    const next = applyElementalAdeptType(character, { level: selection.level }, pick);
    if (next === character) {
      setMessage('That damage type cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`${titleCase(pick)} is now your Energy Mastery damage type.`);
    setPick('');
    noteRef.current?.focus();
  };
  return (
    <div className={styles.stack}>
      <div role="status" aria-live="polite" className={styles.srOnly} data-testid={`elemental-adept-status-${selection.level}`}>
        {message}
      </div>
      <p className={styles.note} ref={noteRef} tabIndex={-1} data-testid={`elemental-adept-current-${selection.level}`}>
        {type ? (
          <>
            Level {selection.level} copy: <strong>{titleCase(type)}</strong>. Your spells ignore Resistance to {type} damage, and a 1 on a {type} damage die counts as a 2.
          </>
        ) : (
          `Level ${selection.level} copy: no damage type chosen yet.`
        )}
      </p>
      {type === undefined && (
        <div className={styles.addRow}>
          <label className={styles.label} htmlFor={id}>
            Damage type (level {selection.level})
          </label>
          <select id={id} className={styles.select} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose a damage type</option>
            {options.map(({ type: t, blockedBy }) => (
              <option key={t} value={t} disabled={blockedBy !== undefined}>
                {titleCase(t)}
                {blockedBy !== undefined ? ` (${alreadyGrantedText(blockedBy)})` : ''}
              </option>
            ))}
          </select>
          <button type="button" className={styles.addBtn} disabled={!pick} onClick={handleApply}>
            Choose
          </button>
        </div>
      )}
    </div>
  );
}
/**
 * The Energy Mastery damage type of each Elemental Adept feat (PHB 2024 "Elemental Adept", Docs/PlayersHandbook.md
 * L8678-8688). The first pick is normally made in the Level Up feat dialog; this card lets a saved character that
 * has no type yet choose one. A type another copy holds is disabled with that copy named. The feat prints no way to
 * change a type, so a chosen type is only shown. All rules live in logic/elemental-adept.ts.
 */
export function ElementalAdeptCard({ character, onChange }: ElementalAdeptCardProps) {
  const selections = elementalAdeptSelections(character);
  if (selections.length === 0) return null;
  const featTip = resolveFeatTooltip('elemental-adept');
  const title = featTip ? <ContentTooltip content={featTip}>Elemental Adept</ContentTooltip> : 'Elemental Adept';
  return (
    <Card anchor="elemental-adept-type">
      <SectionHeader icon={Flame} title={title} />
      {selections.map((s) => (
        <AdeptRow key={s.level} character={character} selection={s} onChange={onChange} />
      ))}
    </Card>
  );
}