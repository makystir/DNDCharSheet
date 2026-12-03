import { useState, useMemo } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import styles from './Picker.module.css';
import { groupItems } from './pickerUtils';

interface PickerProps<T> {
  items: T[];
  getLabel: (item: T) => string;
  getGroup?: (item: T) => string;
  isDisabled?: (item: T) => boolean;
  onSelect: (item: T) => void;
  onClose: () => void;
  title?: string;
  /** Confirmation line (e.g. "Added: Dagger") shown under the list when the picker stays open after a pick. */
  status?: string;
  /** An extra button beside each row that qualifies (for example Buy on priced gear). */
  rowAction?: {
    label: string;
    isVisible?: (item: T) => boolean;
    ariaLabel?: (item: T) => string;
    onAction: (item: T) => void;
  };
}

/**
 * A searchable, optionally-grouped item picker modal.
 *
 * Ported in structure from PWACharSheet's src/components/shared/Picker.tsx
 * (ui-parity). The overlay/modal CSS is inlined here (this app has no shared
 * styles module) and re-themed to global.css tokens.
 */
export function Picker<T>({
  items,
  getLabel,
  getGroup,
  isDisabled,
  onSelect,
  onClose,
  title,
  status,
  rowAction,
}: PickerProps<T>) {
  const [search, setSearch] = useState('');
  // UX report P24: on a touch phone, focusing the search box at once opens the keyboard over
  // half the list. Autofocus only when the primary pointer is not coarse.
  const coarsePointer = useMediaQuery('(pointer: coarse)');
  const searchLower = search.toLowerCase();

  const filtered = useMemo(
    () => items.filter((item) => getLabel(item).toLowerCase().includes(searchLower)),
    [items, getLabel, searchLower],
  );

  const renderItem = (item: T, key: number) => {
    const disabled = isDisabled?.(item) ?? false;
    if (disabled) {
      return (
        <div key={key} className={styles.itemDisabled} aria-disabled="true">
          {getLabel(item)}
        </div>
      );
    }
    if (!rowAction || (rowAction.isVisible && !rowAction.isVisible(item))) {
      return (
        <button key={key} type="button" className={styles.item} onClick={() => onSelect(item)}>
          {getLabel(item)}
        </button>
      );
    }
    return (
      <div key={key} className={styles.row}>
        <button type="button" className={styles.item} onClick={() => onSelect(item)}>
          {getLabel(item)}
        </button>
        <button
          type="button"
          className={styles.rowAction}
          aria-label={rowAction.ariaLabel?.(item) ?? ` ${getLabel(item)}`}
          onClick={() => rowAction.onAction(item)}
        >
          {rowAction.label}
        </button>
      </div>
    );
  };

  const renderList = () => {
    if (!getGroup) {
      if (filtered.length === 0) {
        return <div className={styles.emptyMessage}>No items found</div>;
      }
      return filtered.map((item, i) => renderItem(item, i));
    }

    const groups = groupItems(items, getGroup);
    let keyCounter = 0;
    let hasAnyVisibleItem = false;

    const content = groups.map((group) => {
      const visibleItems = group.items.filter((item) =>
        getLabel(item).toLowerCase().includes(searchLower),
      );
      if (visibleItems.length === 0) return null;
      hasAnyVisibleItem = true;
      return (
        <div
          key={`group-${group.group}`}
          role="group"
          aria-label={group.group}
          className={styles.group}
        >
          <div className={styles.groupHeader} aria-hidden="true">
            {group.group}
          </div>
          {visibleItems.map((item) => renderItem(item, keyCounter++))}
        </div>
      );
    });

    if (!hasAnyVisibleItem) {
      return <div className={styles.emptyMessage}>No items found</div>;
    }
    return content;
  };

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-label={title || 'Picker'}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {title && <h3 className={styles.title}>{title}</h3>}
        <input
          type="text"
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={styles.search}
          aria-label="Search items"
          autoFocus={!coarsePointer}
        />
        <div className={styles.list}>{renderList()}</div>
        {status && (
          <div role="status" className={styles.status}>
            {status}
          </div>
        )}
        <button type="button" onClick={onClose} className={styles.close}>
          Close
        </button>
      </div>
    </div>
  );
}
