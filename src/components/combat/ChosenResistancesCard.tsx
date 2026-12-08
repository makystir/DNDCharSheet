import { useRef, useState } from 'react';
import { ShieldHalf } from 'lucide-react';
import type { Character } from '../../types/character';
import {
  applyBoonResistances,
  applyFiendishResilience,
  boonCanChange,
  boonComplete,
  boonOptions,
  boonSelection,
  boonTypesOf,
  fiendishOptions,
  fiendishResilienceType,
  hasFiendishResilience,
} from '../../logic/resistance-picks';
import { alreadyGrantedText } from '../../logic/proficiency-granted';
import { resolveFeatTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './WeaponMastery.module.css';
export interface ChosenResistancesCardProps {
  character: Character;
  onChange: (next: Character) => void;
}
/** Boon of Energy Resistance: two types, changeable after a Long Rest (PHB 2024 L9156-9158). */
function BoonRow({ character, onChange }: ChosenResistancesCardProps) {
  const selection = boonSelection(character);
  const [picks, setPicks] = useState<[string, string]>(['', '']);
  const [message, setMessage] = useState('');
  const noteRef = useRef<HTMLParagraphElement>(null);
  if (!selection) return null;
  const current = boonTypesOf(selection);
  const complete = boonComplete(selection);
  const canChange = !complete || boonCanChange(character, selection);
  const options = boonOptions(character);
  const featTip = resolveFeatTooltip('boon-of-energy-resistance');
  const apply = () => {
    const next = applyBoonResistances(character, { level: selection.level }, picks);
    if (next === character) {
      setMessage('Those damage types cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`You now resist ${picks.join(' and ')} damage.`);
    setPicks(['', '']);
    noteRef.current?.focus();
  };
  return (
    <div className={styles.stack}>
      <div role="status" aria-live="polite" className={styles.srOnly} data-testid="boon-resistance-status">
        {message}
      </div>
      <p className={styles.note} ref={noteRef} tabIndex={-1} data-testid="boon-resistance-current">
        {featTip ? <ContentTooltip content={featTip}>Boon of Energy Resistance</ContentTooltip> : 'Boon of Energy Resistance'}:{' '}
        {current.length > 0 ? <strong>{current.join(', ')}</strong> : 'no damage types chosen yet.'}
      </p>
      <div className={styles.addRow}>
        {[0, 1].map((slot) => (
          <select
            key={slot}
            className={styles.select}
            aria-label={`Boon resistance ${slot + 1}`}
            value={picks[slot]}
            disabled={!canChange}
            onChange={(e) => setPicks((prev) => (slot === 0 ? [e.target.value, prev[1]] : [prev[0], e.target.value]))}
          >
            <option value="">Choose a damage type</option>
            {options.map(({ type, blockedBy }) => (
              <option key={type} value={type} disabled={blockedBy !== undefined || picks[slot === 0 ? 1 : 0] === type}>
                {type}
                {blockedBy !== undefined ? ` (${alreadyGrantedText(blockedBy)})` : ''}
              </option>
            ))}
          </select>
        ))}
        <button type="button" className={styles.addBtn} disabled={!canChange || picks[0] === '' || picks[1] === '' || picks[0] === picks[1]} onClick={apply}>
          {complete ? 'Change' : 'Choose'}
        </button>
      </div>
      {!canChange && (
        <p className={styles.note} data-testid="boon-resistance-locked">
          You can change these damage types after you finish a Long Rest.
        </p>
      )}
    </div>
  );
}
/** Fiendish Resilience: one type other than Force (PHB 2024 L7299-7301). */
function FiendRow({ character, onChange }: ChosenResistancesCardProps) {
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const noteRef = useRef<HTMLParagraphElement>(null);
  if (!hasFiendishResilience(character)) return null;
  const current = fiendishResilienceType(character);
  const options = fiendishOptions(character).filter((o) => o.type !== current);
  const apply = () => {
    const next = applyFiendishResilience(character, pick);
    if (next === character) {
      setMessage('That damage type cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`You now resist ${pick} damage.`);
    setPick('');
    noteRef.current?.focus();
  };
  return (
    <div className={styles.stack}>
      <div role="status" aria-live="polite" className={styles.srOnly} data-testid="fiendish-resilience-status">
        {message}
      </div>
      <p className={styles.note} ref={noteRef} tabIndex={-1} data-testid="fiendish-resilience-current">
        Fiendish Resilience: {current ? <strong>{current}</strong> : 'no damage type chosen yet.'}
      </p>
      <div className={styles.addRow}>
        <label className={styles.label} htmlFor="fiendish-resilience-pick">
          {current ? 'Change damage type' : 'Choose a damage type'}
        </label>
        <select id="fiendish-resilience-pick" className={styles.select} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose a damage type</option>
          {options.map(({ type, blockedBy }) => (
            <option key={type} value={type} disabled={blockedBy !== undefined}>
              {type}
              {blockedBy !== undefined ? ` (${alreadyGrantedText(blockedBy)})` : ''}
            </option>
          ))}
        </select>
        <button type="button" className={styles.addBtn} disabled={!pick} onClick={apply}>
          {current ? 'Change' : 'Choose'}
        </button>
      </div>
      <p className={styles.note}>You can choose a different type whenever you finish a Short or Long Rest. The app does not track Short Rests, so it does not lock this.</p>
    </div>
  );
}
/**
 * The damage Resistances you choose: Boon of Energy Resistance (two types) and a Fiend Warlock's Fiendish
 * Resilience (one type). The picks only feed the Resistances list on the Overview and the Take Damage hint; they
 * are not written into your own Resistances notes. All rules live in logic/resistance-picks.ts.
 */
export function ChosenResistancesCard({ character, onChange }: ChosenResistancesCardProps) {
  if (!boonSelection(character) && !hasFiendishResilience(character)) return null;
  return (
    <Card anchor="chosen-resistances">
      <SectionHeader icon={ShieldHalf} title="Chosen Resistances" />
      <BoonRow character={character} onChange={onChange} />
      <FiendRow character={character} onChange={onChange} />
    </Card>
  );
}