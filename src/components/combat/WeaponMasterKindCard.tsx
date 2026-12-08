import { useRef, useState } from 'react';
import { Medal } from 'lucide-react';
import type { Character } from '../../types/character';
import { getWeapon } from '../../data/weapons';
import {
  applyWeaponMasterKind,
  weaponMasterCanChange,
  weaponMasterKindOf,
  weaponMasterOptions,
  weaponMasterSelection,
} from '../../logic/weapon-master';
import { alreadyGrantedText } from '../../logic/proficiency-granted';
import { resolveFeatTooltip, resolveWeaponMasteryTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './WeaponMastery.module.css';

export interface WeaponMasterKindCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The weapon kind of the Weapon Master feat (PHB 2024 "Weapon Master", Docs/PlayersHandbook.md L9056-9062).
 * Shown on Character > Build for any class that took the feat (the class Weapon Mastery cap is not involved).
 * The first pick is normally made in the Level Up feat dialog; this card lets a saved character that has no kind yet
 * choose one, and changes the kind once a Long Rest has finished since it was chosen, as the feat prints. All rules
 * live in logic/weapon-master.ts.
 */
export function WeaponMasterKindCard({ character, onChange }: WeaponMasterKindCardProps) {
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const anchorRef = useRef<HTMLParagraphElement>(null);
  const selection = weaponMasterSelection(character);
  if (!selection) return null;
  const currentId = weaponMasterKindOf(selection);
  const current = currentId ? getWeapon(currentId) : undefined;
  const canChange = currentId === undefined || weaponMasterCanChange(character, selection);
  const options = weaponMasterOptions(character).filter((o) => o.weapon.id !== currentId);
  const featTip = resolveFeatTooltip('weapon-master');
  const title = featTip ? <ContentTooltip content={featTip}>Weapon Master</ContentTooltip> : 'Weapon Master';
  const masteryTip = current ? resolveWeaponMasteryTooltip(current.mastery) : null;

  const handleApply = () => {
    if (!pick) return;
    const next = applyWeaponMasterKind(character, { level: selection.level }, pick);
    if (next === character) {
      setMessage('That weapon cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage(`${getWeapon(pick)?.name ?? pick} is now your Weapon Master weapon.`);
    setPick('');
    anchorRef.current?.focus();
  };

  return (
    <Card anchor="weapon-master-kind">
      <SectionHeader icon={Medal} title={title} />
      <div className={styles.stack}>
        <div role="status" aria-live="polite" className={styles.srOnly} data-testid="weapon-master-status">
          {message}
        </div>
        <p className={styles.note} ref={anchorRef} tabIndex={-1} data-testid="weapon-master-current">
          {current ? (
            <>
              Weapon: <strong>{current.name}</strong>{' '}
              {masteryTip ? (
                <ContentTooltip content={masteryTip} className={styles.chipTrigger}>
                  <span className={styles.chip}>{titleCase(current.mastery)}</span>
                </ContentTooltip>
              ) : (
                <span className={styles.chip}>{titleCase(current.mastery)}</span>
              )}
            </>
          ) : (
            'No weapon chosen yet. Choose one Simple or Martial weapon you are proficient with.'
          )}
        </p>
        <div className={styles.addRow}>
          <label className={styles.label} htmlFor="weapon-master-pick">
            {current ? 'Change weapon' : 'Choose a weapon'}
          </label>
          <select
            id="weapon-master-pick"
            className={styles.select}
            value={pick}
            disabled={!canChange}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">Choose a weapon</option>
            {options.map(({ weapon, blockedBy }) => (
              <option key={weapon.id} value={weapon.id} disabled={blockedBy !== undefined}>
                {weapon.name} ({titleCase(weapon.mastery)})
                {blockedBy !== undefined ? ` (${alreadyGrantedText(blockedBy)})` : ''}
              </option>
            ))}
          </select>
          <button type="button" className={styles.addBtn} disabled={!pick || !canChange} onClick={handleApply}>
            {current ? 'Change' : 'Choose'}
          </button>
        </div>
        {!canChange && (
          <p className={styles.note} data-testid="weapon-master-locked">
            You can change this weapon after you finish a Long Rest.
          </p>
        )}
      </div>
    </Card>
  );
}
