import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../shared/Button';
import styles from './AddItemMenu.module.css';

export interface AddItemMenuProps {
  onAddWeapon: () => void;
  onAddArmor: () => void;
  onAddGear: () => void;
  onAddCustom: (kind: 'weapon' | 'armor' | 'equipment') => void;
}

/**
 * The one "Add item" button for Inventory. It opens a short list: a weapon, armor or gear from the catalog,
 * or a custom one of each kind. Picking an entry closes the list and opens the matching picker or adds the
 * custom item. It replaces the six "Add ..." buttons that used to sit in the Weapons, Armor and Other gear headers.
 */
export function AddItemMenu({ onAddWeapon, onAddArmor, onAddGear, onAddCustom }: AddItemMenuProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div
      className={styles.wrap}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <Button variant="primary" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
        <Plus size={14} aria-hidden="true" />
        Add item
      </Button>
      {open && (
        <div id={listId} className={styles.list} role="group" aria-label="Add item">
          <div className={styles.group}>
            <span className={styles.groupLabel}>From the catalog</span>
            <Button size="sm" onClick={pick(onAddWeapon)}>
              Add weapon
            </Button>
            <Button size="sm" onClick={pick(onAddArmor)}>
              Add armor
            </Button>
            <Button size="sm" onClick={pick(onAddGear)}>
              Add gear
            </Button>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>Custom</span>
            <Button size="sm" onClick={pick(() => onAddCustom('weapon'))}>
              Add Custom Weapon
            </Button>
            <Button size="sm" onClick={pick(() => onAddCustom('armor'))}>
              Add Custom Armor
            </Button>
            <Button size="sm" onClick={pick(() => onAddCustom('equipment'))}>
              Add Custom Gear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
