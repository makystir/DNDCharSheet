import { BedDouble, Minus, Plus } from 'lucide-react';
import type { Character } from '../../../types/character';
import { resolveClass, hitDiceTotal } from '../../../logic/classes';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { RestControls } from '../../combat/RestControls';
import styles from './OverviewRest.module.css';
export interface OverviewRestProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Optional app-level Toast sink (rest results). */
  onNotify?: (message: string) => void;
}
/**
 * The Rest card on the Character Overview: Hit Dice (left / total, with a stepper
 * to mark one spent or recovered) and the Short Rest and Long Rest buttons. It
 * lives here, not on the Combat page, because rolling Initiative interrupts both
 * a Short Rest and a Long Rest (PHB 2024 rules glossary "Long Rest" L21256 and
 * "Short Rest" L21485), so a rest is never taken during a fight. The same rest
 * dialogs are also reachable from the shell's Actions sheet and the command palette.
 */
export function OverviewRest({ character, onChange, onNotify }: OverviewRestProps) {
  const selectedClass = resolveClass(character);
  // Hit Dice total equals the character level (PHB 2024 "Hit Points"); shown as a CalculatedValue with a
  // single summing component so the total is explained. The Overview vitals tile explains what is left.
  const total = hitDiceTotal(character);
  const spent = Math.min(character.hitDiceSpent ?? 0, total);
  const left = total - spent;
  const breakdown = { total, components: [{ label: 'Character level', value: total }] };
  const leftBreakdown = {
    total: left,
    components: [
      { label: 'Total', value: total },
      { label: 'Spent', value: -spent },
    ],
  };
  // UX report P15: a stepper replaces the free-typed Spent field, so a typo cannot change the count silently.
  const setSpent = (next: number) =>
    onChange({ ...character, hitDiceSpent: Math.max(0, Math.min(total, next)) });
  return (
    <Card id="rest">
      <SectionHeader icon={BedDouble} title="Rest" />
      <div className={styles.hitDiceRow} role="group" aria-label="Hit Dice">
        <span className={styles.fieldLabel}>Hit Dice</span>
        <span className={styles.statValue}>{selectedClass ? `d${selectedClass.hitDie}` : '-'}</span>
        <button
          type="button"
          className={styles.stepBtn}
          aria-label="Mark one Hit Die spent"
          disabled={left <= 0}
          onClick={() => setSpent(spent + 1)}
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <span className={styles.statValue} data-testid="hit-dice-left">
          <CalculatedValue label="Hit Dice left" breakdown={leftBreakdown}>
            {left}
          </CalculatedValue>{' '}
          /{' '}
          <CalculatedValue label="Hit Dice total" breakdown={breakdown}>
            {total}
          </CalculatedValue>
        </span>
        <button
          type="button"
          className={styles.stepBtn}
          aria-label="Mark one Hit Die recovered"
          disabled={spent <= 0}
          onClick={() => setSpent(spent - 1)}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <span className={styles.note}>left. A Short Rest rolls them to heal.</span>
      </div>
      <RestControls character={character} onChange={onChange} onNotify={onNotify} />
    </Card>
  );
}
