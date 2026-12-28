import { useId, useState } from 'react';
import type { Character, InventoryItem } from '../../types/character';
import { MAGIC_ITEM_EFFECTS, effectDefFor, variantsOf, type MagicWhere } from '../../data/magic-item-effects';
import { MAGIC_ITEMS } from '../../data/magic-items';
import { DMG_MAGIC_ITEMS } from '../../data/dmg-magic-items';
import { ARMOR_LIST } from '../../data/armor';
import { WEAPON_LIST } from '../../data/weapons';
import { inactiveReasonText, magicEffectViews, setItemWorn } from '../../logic/magic-item-effects';
import styles from './MagicItemControls.module.css';

export interface MagicItemControlsProps {
  character: Character;
  item: InventoryItem;
  /** The display name of the item. */
  name: string;
  onChange: (next: Character) => void;
}

const WHERE_BY_KIND: Record<InventoryItem['kind'], readonly MagicWhere[]> = {
  weapon: ['weapon'],
  armor: ['armor', 'shield'],
  equipment: ['worn', 'carried'],
};

function catalogName(itemId: string): string {
  return MAGIC_ITEMS.find((i) => i.id === itemId)?.name ?? DMG_MAGIC_ITEMS.find((i) => i.id === itemId)?.name ?? itemId;
}

/**
 * Lets the player say which magic item an inventory row is, so its effect reaches the numbers (data/magic-item-effects.ts).
 * Shows the type picker for items that come in types (+1, +2, +3, Belt of Giant Strength), a Worn box for worn items, and
 * one line that says whether the item counts now and why not. Items the app does not know have no effect.
 */
export function MagicItemControls({ character, item, name, onChange }: MagicItemControlsProps) {
  const uid = useId();
  const [error, setError] = useState<string | null>(null);
  const wheres = WHERE_BY_KIND[item.kind];
  const choices = [...new Set(MAGIC_ITEM_EFFECTS.filter((d) => wheres.includes(d.where)).map((d) => d.itemId))];
  const def = effectDefFor(item.magicItemId, item.magicVariant);
  const variants = item.magicItemId !== undefined ? variantsOf(item.magicItemId) : null;
  const family = item.magicItemId !== undefined ? MAGIC_ITEM_EFFECTS.find((d) => d.itemId === item.magicItemId) : undefined;
  const update = (patch: Partial<InventoryItem>, remove: (keyof InventoryItem)[] = []) => {
    setError(null);
    onChange({
      ...character,
      inventory: (character.inventory ?? []).map((i) => {
        if (i.id !== item.id) return i;
        const next: InventoryItem = { ...i, ...patch };
        for (const k of remove) delete next[k];
        return next;
      }),
    });
  };
  const views = magicEffectViews(character).filter((v) => v.itemId === item.id);
  const needsBase = item.kind !== 'equipment' && item.catalogId === undefined && family !== undefined;
  const baseList =
    item.kind === 'armor'
      ? ARMOR_LIST.filter((a) => (family?.where === 'shield') === (a.category === 'shield'))
      : item.kind === 'weapon'
        ? WEAPON_LIST
        : [];
  let status: string | null = null;
  if (family !== undefined && variants && variants.length > 0 && def === undefined) status = 'Pick its type to apply it.';
  else if (views.length > 0) status = views[0].active ? 'Counts toward your numbers now.' : `Not counted: ${inactiveReasonText(views[0].reason ?? 'not-worn')}.`;

  return (
    <div className={styles.wrap}>
      <label className={styles.field}>
        <span>Magic item</span>
        <select
          className={styles.select}
          value={item.magicItemId ?? ''}
          aria-label={`Magic item for ${name}`}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '') update({}, ['magicItemId', 'magicVariant', 'worn']);
            else update({ magicItemId: v }, ['magicVariant']);
          }}
        >
          <option value="">None</option>
          {choices.map((id) => (
            <option key={id} value={id}>
              {catalogName(id)}
            </option>
          ))}
        </select>
      </label>
      {variants && variants.length > 0 && (
        <label className={styles.field}>
          <span>Type</span>
          <select
            className={styles.select}
            value={item.magicVariant ?? ''}
            aria-label={`Type of ${name}`}
            onChange={(e) => (e.target.value === '' ? update({}, ['magicVariant']) : update({ magicVariant: e.target.value }))}
          >
            <option value="">Pick one</option>
            {variants.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      {needsBase && (
        <label className={styles.field}>
          <span>Base item</span>
          <select
            className={styles.select}
            value=""
            aria-label={`Base item for ${name}`}
            onChange={(e) => e.target.value !== '' && update({ catalogId: e.target.value })}
          >
            <option value="">Pick one</option>
            {baseList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {def?.where === 'worn' && (
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={item.worn === true}
            aria-label={`Worn: ${name}`}
            onChange={(e) => {
              const result = setItemWorn(character, item.id, e.target.checked);
              if ('error' in result) {
                setError(result.error);
                return;
              }
              setError(null);
              onChange(result.character);
            }}
          />
          <span>Worn or held</span>
        </label>
      )}
      {status && (
        <p className={styles.status} id={`${uid}-status`}>
          {name}: {status}
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
