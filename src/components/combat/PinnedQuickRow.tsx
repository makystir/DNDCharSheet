import { useState } from 'react';
import { Star } from 'lucide-react';
import type { Character } from '../../types/character';
import { getSpell } from '../../data/spells';
import { equippedWeapons } from '../../logic/attacks';
import { anySpellcaster } from '../../logic/spellcasting';
import { pinnedKnownSpellIds } from '../../logic/pins';
import { CastSpellControl } from '../shared/CastSpellControl';
import { SpellName } from '../shared/SpellName';
import { WeaponAttackControls } from './WeaponAttackControls';
import { isWieldedTwoHanded } from './wieldedTwoHanded';
import styles from './PinnedQuickRow.module.css';

export interface PinnedQuickRowProps {
  character: Character;
  onChange: (next: Character) => void;
  onNotify?: (message: string) => void;
  /** The per-weapon 'wielded two-handed' choice, shared with the Attacks card. */
  twoHanded: Record<string, boolean>;
}

const HINT_KEY = 'dnd-pinned-row-hint-dismissed';

function hintDismissed(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * A quick row at the top of Combat with the pinned weapons and spells as one-tap Attack, Damage and Cast buttons
 * (audit I-1, owner decision D-1). The pins are the ones the star buttons already set (UX report P18). Each pinned
 * weapon renders the same WeaponAttackControls as its row in Attacks, and each pinned spell the same
 * CastSpellControl as its row in Spellcasting, so riders, ammunition, the Higher slot choice and Undo behave the same.
 * The controls are duplicated on purpose: the main lists stay as they are.
 * With nothing pinned a one-line hint explains how to pin, until it is dismissed (kept on this device).
 */
export function PinnedQuickRow({ character, onChange, onNotify, twoHanded }: PinnedQuickRowProps) {
  const [dismissed, setDismissed] = useState(hintDismissed);
  const pins = character.pinnedWeapons ?? [];
  const available = equippedWeapons(character);
  const weapons = pins.flatMap((id) => available.filter((e) => e.item.id === id));
  const spellIds = pinnedKnownSpellIds(character).filter((id) => getSpell(id));
  if (weapons.length === 0 && spellIds.length === 0) {
    // Nothing to pin (no weapon equipped and no spells): no row at all.
    if (dismissed || (available.length === 0 && !anySpellcaster(character))) return null;
    return (
      <p className={styles.hint} data-testid="pinned-row-hint">
        <Star size={14} aria-hidden="true" />
        <span>Pin a weapon or spell to get one-tap buttons here</span>
        <button
          type="button"
          className={styles.dismiss}
          onClick={() => {
            try {
              localStorage.setItem(HINT_KEY, '1');
            } catch {
              // Storage unavailable: the hint just comes back next visit.
            }
            setDismissed(true);
          }}
        >
          Dismiss
        </button>
      </p>
    );
  }
  return (
    <section className={styles.row} aria-label="Pinned weapons and spells" data-testid="pinned-quick-row">
      <ul className={styles.list}>
        {weapons.map((entry) => (
          <li key={entry.item.id} className={styles.item} data-testid={`pinned-weapon-${entry.item.id}`}>
            <span className={styles.name}>{entry.weapon.name}</span>
            <WeaponAttackControls
              character={character}
              entry={entry}
              twoHanded={isWieldedTwoHanded(entry, twoHanded)}
              onChange={onChange}
            />
          </li>
        ))}
        {spellIds.map((id) => (
          <li key={id} className={styles.item} data-testid={`pinned-spell-${id}`}>
            <span className={styles.name}>
              <SpellName id={id} />
            </span>
            <CastSpellControl character={character} spellId={id} onChange={onChange} onNotify={onNotify} />
          </li>
        ))}
      </ul>
    </section>
  );
}
