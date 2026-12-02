import { useMemo, useState, type ReactNode } from 'react';
import {
  crOptions,
  filterMonsters,
  habitatOptions,
  typeOptions,
  type LibraryMonster,
  type LibraryOrigin,
} from '../../logic/dm-library';
import styles from './dm.module.css';

export interface MonsterFilter {
  query: string;
  cr: string;
  type: string;
  setQuery: (v: string) => void;
  setCr: (v: string) => void;
  setType: (v: string) => void;
  /** Habitat groups the list is narrowed to (empty = any). */
  habitats: string[];
  toggleHabitat: (h: string) => void;
  /** CR choices present in the list being filtered. */
  crs: string[];
  /** Creature-type choices present in the list being filtered. */
  types: string[];
  /** Habitat choices present in the list being filtered. */
  habitatChoices: string[];
  /** The creatures that match the name, CR, type and habitat (and the optional origin and XP limit passed in). */
  matches: LibraryMonster[];
}

/**
 * Name, CR, type and habitat filter state over a list of library creatures. Pass `origin` to narrow by source as
 * well, and `maxXp` to keep only creatures that fit in that much XP.
 */
export function useMonsterFilter(list: LibraryMonster[], origin?: LibraryOrigin, maxXp?: number | null): MonsterFilter {
  const [query, setQuery] = useState('');
  const [cr, setCr] = useState('');
  const [type, setType] = useState('');
  const [habitats, setHabitats] = useState<string[]>([]);
  const crs = useMemo(() => crOptions(list), [list]);
  const types = useMemo(() => typeOptions(list), [list]);
  const habitatChoices = useMemo(() => habitatOptions(list), [list]);
  const matches = useMemo(
    () => filterMonsters(list, { query, cr, type, origin, habitats, maxXp }),
    [list, query, cr, type, origin, habitats, maxXp],
  );
  const toggleHabitat = (h: string) => setHabitats((cur) => (cur.includes(h) ? cur.filter((x) => x !== h) : [...cur, h]));
  return { query, cr, type, setQuery, setCr, setType, habitats, toggleHabitat, crs, types, habitatChoices, matches };
}

/**
 * The name box, Challenge Rating select and Creature type select shared by the Library page and the Add combatants
 * dialog. Renders as a fragment of fields so the caller chooses the wrapper; `children` adds extra fields (for example
 * the Library's Source select).
 */
export function MonsterFilterBar({
  filter,
  searchLabel,
  children,
}: {
  filter: MonsterFilter;
  searchLabel: string;
  children?: ReactNode;
}) {
  return (
    <>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>{searchLabel}</span>
        <input
          className={styles.input}
          value={filter.query}
          onChange={(e) => filter.setQuery(e.target.value)}
          placeholder="For example: guard"
        />
      </label>
      <label className={`${styles.field} ${styles.fieldSm}`}>
        <span className={styles.fieldLabel}>Challenge Rating</span>
        <select className={styles.input} value={filter.cr} onChange={(e) => filter.setCr(e.target.value)}>
          <option value="">Any</option>
          {filter.crs.map((c) => (
            <option key={c} value={c}>
              CR {c}
            </option>
          ))}
        </select>
      </label>
      <label className={`${styles.field} ${styles.fieldSm}`}>
        <span className={styles.fieldLabel}>Creature type</span>
        <select className={styles.input} value={filter.type} onChange={(e) => filter.setType(e.target.value)}>
          <option value="">Any</option>
          {filter.types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {children}
    </>
  );
}

/**
 * Habitat toggles for the Library. Creatures printed with the habitat "Any" match every choice; Planar places are one
 * "Planar" choice. Only Monster Manual 2024 creatures print a habitat, so choosing one hides the others.
 */
export function HabitatFilter({ filter }: { filter: MonsterFilter }) {
  if (filter.habitatChoices.length === 0) return null;
  return (
    <div className={styles.stack} role="group" aria-label="Habitat">
      <span className={styles.fieldLabel}>Habitat</span>
      <div className={styles.row}>
        {filter.habitatChoices.map((h) => (
          <button
            key={h}
            type="button"
            className={filter.habitats.includes(h) ? styles.btnPrimary : styles.btn}
            aria-pressed={filter.habitats.includes(h)}
            onClick={() => filter.toggleHabitat(h)}
          >
            {h}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A row of the creatures most recently added to an encounter; renders nothing when there are none. */
export function RecentCreatures({
  monsters,
  selectedKey,
  onSelect,
}: {
  monsters: LibraryMonster[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  if (monsters.length === 0) return null;
  return (
    <div className={styles.stack} role="group" aria-label="Recently added to an encounter">
      <span className={styles.fieldLabel}>Recently added to an encounter</span>
      <div className={styles.row} style={{ flexWrap: 'wrap' }}>
        {monsters.map((m) => (
          <button
            key={m.key}
            type="button"
            className={m.key === selectedKey ? styles.btnPrimary : styles.btn}
            aria-pressed={m.key === selectedKey}
            onClick={() => onSelect(m.key)}
          >
            {m.name}
          </button>
        ))}
      </div>
    </div>
  );
}