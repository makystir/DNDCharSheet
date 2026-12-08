import { useState } from 'react';
import type { Character } from '../../../types/character';
import { getSpell } from '../../../data/spells';
import { alreadyGrantedText } from '../../../logic/proficiency-granted';
import {
  applyHighElfCantrip,
  highElfCantripCanChange,
  highElfCantripOptions,
  highElfCurrentCantrip,
} from '../../../logic/high-elf-cantrip';
import fields from '../../shared/FeatSpellPickFields.module.css';
import styles from './KnownSpellsCard.module.css';

export interface HighElfCantripSwapProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * The High Elf's cantrip swap (PHB 2024 p.190, Elven Lineage > High Elf: "Whenever you finish a Long Rest, you can
 * replace that cantrip with a different cantrip from the Wizard spell list"). Shown in the Species spells card for a
 * High Elf. A spell another source already grants is disabled with that source named. Rules live in
 * logic/high-elf-cantrip.ts. The swap is optional, so nothing is owed.
 */
export function HighElfCantripSwap({ character, onChange }: HighElfCantripSwapProps) {
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const current = highElfCurrentCantrip(character);
  if (!current) return null;
  const canChange = highElfCantripCanChange(character);
  const options = highElfCantripOptions(character).filter((o) => o.spellId !== current);
  const apply = () => {
    if (!pick) return;
    const next = applyHighElfCantrip(character, pick);
    if (next === character) {
      setMessage('That cantrip cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`${getSpell(pick)?.name ?? pick} replaces ${getSpell(current)?.name ?? current}.`);
    setPick('');
  };
  return (
    <div className={fields.fields} id="fix-high-elf-cantrip" data-testid="high-elf-cantrip-swap">
      <label className={fields.heading} htmlFor="high-elf-cantrip-pick">
        High Elf cantrip (replace {getSpell(current)?.name ?? current})
      </label>
      <select
        id="high-elf-cantrip-pick"
        className={fields.select}
        value={pick}
        disabled={!canChange}
        onChange={(e) => setPick(e.target.value)}
      >
        <option value="">Choose a Wizard cantrip</option>
        {options.map(({ spellId, blockedBy }) => (
          <option key={spellId} value={spellId} disabled={blockedBy !== undefined}>
            {getSpell(spellId)?.name ?? spellId}
            {blockedBy !== undefined ? ` (${alreadyGrantedText(blockedBy)})` : ''}
          </option>
        ))}
      </select>
      <button type="button" className={styles.editBtn} disabled={!pick || !canChange} onClick={apply}>
        Replace cantrip
      </button>
      {!canChange && (
        <p className={fields.hint} data-testid="high-elf-cantrip-locked">
          You can replace this cantrip after you finish a Long Rest.
        </p>
      )}
      <div role="status" aria-live="polite" data-testid="high-elf-cantrip-status">
        {message}
      </div>
    </div>
  );
}
