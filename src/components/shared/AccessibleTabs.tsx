import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { panelIdFor, tabIdFor } from './tabIds';

export interface AccessibleTab<T extends string> {
  id: T;
  label: ReactNode;
}

export interface AccessibleTabGroup<T extends string> {
  /** Optional visible caption for the group. */
  label?: string;
  tabs: AccessibleTab<T>[];
}

export interface AccessibleTabsProps<T extends string> {
  /** Accessible name for the tablist. */
  ariaLabel: string;
  /** One or more groups of tabs. Arrow keys move through all tabs in order. */
  groups: AccessibleTabGroup<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Prefix for the tab ids and the matching tabpanel ids (see `tabIdFor`, `panelIdFor`). */
  idBase: string;
  /** Class on the tablist element. */
  className?: string;
  /** Class on each group wrapper (only used when a group has a label or there are several groups). */
  groupClassName?: string;
  /** Class on the caption of a group. */
  groupLabelClassName?: string;
  /** Class on the element that holds a group's tab buttons. */
  rowClassName?: string;
  tabClassName?: string;
  activeTabClassName?: string;
}

/**
 * A WAI-ARIA tablist for the DM pages: roving tabindex (only the selected tab is in the tab order),
 * Left/Right/Up/Down/Home/End keys that move and select (wrapping), and `aria-controls` pointing at
 * the tabpanel. The caller renders the panel with `role="tabpanel"`, `id={panelIdFor(idBase, value)}`
 * and `aria-labelledby={tabIdFor(idBase, value)}`. Presentation only; it computes no rule.
 */
export function AccessibleTabs<T extends string>({
  ariaLabel,
  groups,
  value,
  onChange,
  idBase,
  className,
  groupClassName,
  groupLabelClassName,
  rowClassName,
  tabClassName,
  activeTabClassName,
}: AccessibleTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const ids = groups.flatMap((g) => g.tabs.map((t) => t.id));

  const go = (index: number) => {
    const id = ids[(index + ids.length) % ids.length];
    onChange(id);
    // Programmatic focus works on tabindex=-1 buttons, so this does not wait for the re-render.
    listRef.current?.querySelector<HTMLButtonElement>(`[id="${tabIdFor(idBase, id)}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = Math.max(0, ids.indexOf(value));
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        go(current + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        go(current - 1);
        break;
      case 'Home':
        event.preventDefault();
        go(0);
        break;
      case 'End':
        event.preventDefault();
        go(ids.length - 1);
        break;
      default:
        break;
    }
  };

  const renderTabs = (tabs: AccessibleTab<T>[]) =>
    tabs.map((t) => {
      const selected = t.id === value;
      return (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={tabIdFor(idBase, t.id)}
          aria-selected={selected}
          aria-controls={selected ? panelIdFor(idBase, t.id) : undefined}
          tabIndex={selected ? 0 : -1}
          className={selected ? activeTabClassName : tabClassName}
          onClick={() => onChange(t.id)}
          onKeyDown={onKeyDown}
        >
          {t.label}
        </button>
      );
    });

  const grouped = groups.length > 1 || groups.some((g) => g.label);
  return (
    <div ref={listRef} className={className} role="tablist" aria-label={ariaLabel}>
      {grouped
        ? groups.map((g, i) => (
            <div key={g.label ?? i} role="presentation" className={groupClassName}>
              {g.label && (
                <span className={groupLabelClassName} aria-hidden="true">
                  {g.label}
                </span>
              )}
              <div role="presentation" className={rowClassName}>
                {renderTabs(g.tabs)}
              </div>
            </div>
          ))
        : renderTabs(groups[0]?.tabs ?? [])}
    </div>
  );
}
