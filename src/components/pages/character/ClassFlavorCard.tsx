import { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { applyClassFlavor, classFlavorRow, heldClassFlavors, type ClassFlavorTrait } from '../../../logic/class-flavor';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import styles from '../../combat/WeaponMastery.module.css';

interface ClassFlavorCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

function FlavorRow({ character, onChange, trait }: ClassFlavorCardProps & { trait: ClassFlavorTrait }) {
  const current = classFlavorRow(character, trait);
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const noteRef = useRef<HTMLParagraphElement>(null);
  const selectId = `class-flavor-${trait.id}`;
  const apply = () => {
    const row = Number(pick);
    const next = applyClassFlavor(character, trait.id, row);
    if (next === character) {
      setMessage('That entry cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`${trait.label} set to ${row}: ${trait.rows[row - 1]}`);
    setPick('');
    noteRef.current?.focus();
  };
  return (
    <div className={styles.stack} data-testid={`class-flavor-${trait.id}`}>
      <div role="status" aria-live="polite" className={styles.srOnly} data-testid={`class-flavor-status-${trait.id}`}>
        {message}
      </div>
      <p className={styles.note} ref={noteRef} tabIndex={-1} data-testid={`class-flavor-current-${trait.id}`}>
        {trait.label}:{' '}
        {current !== undefined ? <strong>{trait.rows[current - 1]}</strong> : 'not chosen yet (optional, it changes no rule).'}
      </p>
      <div className={styles.addRow}>
        <label className={styles.label} htmlFor={selectId}>
          {current !== undefined ? `Change ${trait.label}` : `Choose your ${trait.label}`}
        </label>
        <select id={selectId} className={styles.select} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">{`Choose from the ${trait.tableName} table`}</option>
          {trait.rows.map((text, i) => (
            <option key={text} value={String(i + 1)}>{`${i + 1}. ${text}`}</option>
          ))}
        </select>
        <button type="button" className={styles.addBtn} disabled={pick === ''} onClick={apply}>
          {current !== undefined ? 'Change' : 'Choose'}
        </button>
      </div>
      <p className={styles.note}>{trait.citation}. Choose a row or roll a d6 at the table.</p>
    </div>
  );
}

/**
 * The cosmetic blessings a subclass asks you to choose or roll for: the Fey Wanderer's Feywild Gift and the Clockwork
 * Soul's Manifestation of Order. They change no number and are optional. The card renders only for a character that
 * holds one. All rules live in logic/class-flavor.ts.
 */
export function ClassFlavorCard({ character, onChange }: ClassFlavorCardProps) {
  const held = heldClassFlavors(character);
  if (held.length === 0) return null;
  return (
    <Card anchor="class-flavor">
      <SectionHeader icon={Sparkles} title="Subclass flavour" />
      {held.map((trait) => (
        <FlavorRow key={trait.id} character={character} onChange={onChange} trait={trait} />
      ))}
    </Card>
  );
}
