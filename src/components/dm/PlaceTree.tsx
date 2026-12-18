/**
 * The place tree of the Play page's Places tab: realms, regions, towns and what is inside them. Only expanded branches
 * are drawn and at most 200 rows show at a time (Show more adds the next 200). Keys: Up/Down move, Right expands or
 * steps into the first child, Left collapses or steps to the parent, Home/End jump, Enter or Space opens the place.
 * With a kind or tag filter the tree becomes a flat list of the matching places. Names are rendered as text only.
 * The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { DmNote, DmPlaceKind } from '../../types/dm';
import { canonicalPlaceKind, placeTags } from '../../logic/dm-journal';
import { PACK_PLACE_KINDS, PLACE_KIND_INFO } from '../../logic/dm-pack';
import { visibilityOf } from '../../logic/dm-visibility';
import styles from './play.module.css';
/** Rows drawn per list before Show more. */
export const PLAY_ROW_CAP = 200;
interface TreeRow {
  note: DmNote;
  level: number;
  hasChildren: boolean;
}
const byTitle = (a: DmNote, b: DmNote): number => a.title.localeCompare(b.title);
interface PlaceTreeProps {
  journal: readonly DmNote[];
  hideDmOnly: boolean;
  onOpen: (placeId: string) => void;
}
/** Child lists by parent id and the roots, cycle-safe: a place whose parent is missing, not a place or unreachable is a root. */
function buildChildren(places: readonly DmNote[]): { roots: DmNote[]; children: Map<string, DmNote[]> } {
  const ids = new Set(places.map((p) => p.id));
  const children = new Map<string, DmNote[]>();
  const roots: DmNote[] = [];
  for (const p of places) {
    if (p.parentId && p.parentId !== p.id && ids.has(p.parentId)) {
      const list = children.get(p.parentId);
      if (list) list.push(p);
      else children.set(p.parentId, [p]);
    } else roots.push(p);
  }
  // A cycle has no root: reach its places from the first member so nothing disappears.
  const seen = new Set<string>();
  const walk = (n: DmNote) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    for (const c of children.get(n.id) ?? []) walk(c);
  };
  roots.forEach(walk);
  for (const p of places) {
    if (!seen.has(p.id)) {
      roots.push(p);
      // Cut the cycle at this place so it is drawn once.
      const parent = children.get(p.parentId ?? '');
      if (parent) children.set(p.parentId ?? '', parent.filter((c) => c.id !== p.id));
      walk(p);
    }
  }
  roots.sort(byTitle);
  for (const list of children.values()) list.sort(byTitle);
  return { roots, children };
}
export function PlaceTree({ journal, hideDmOnly, onOpen }: PlaceTreeProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [kind, setKind] = useState<DmPlaceKind | ''>('');
  const [tag, setTag] = useState('');
  const [limit, setLimit] = useState(PLAY_ROW_CAP);
  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const treeRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const places = useMemo(() => journal.filter((n) => n.kind === 'location' && !(hideDmOnly && visibilityOf(n) === 'dm')), [journal, hideDmOnly]);
  const tags = useMemo(() => placeTags(journal), [journal]);
  const tree = useMemo(() => buildChildren(places), [places]);
  const filtering = kind !== '' || tag !== '';
  const rows = useMemo<TreeRow[]>(() => {
    if (filtering) {
      return places
        .filter(
          (p) =>
            (kind === '' || (p.placeKind !== undefined && canonicalPlaceKind(p.placeKind) === kind)) && (tag === '' || (p.tags ?? []).includes(tag)),
        )
        .sort(byTitle)
        .map((note) => ({ note, level: 1, hasChildren: false }));
    }
    const out: TreeRow[] = [];
    const visit = (n: DmNote, level: number) => {
      const kids = tree.children.get(n.id) ?? [];
      out.push({ note: n, level, hasChildren: kids.length > 0 });
      if (expanded.has(n.id)) for (const c of kids) visit(c, level + 1);
    };
    for (const r of tree.roots) visit(r, 1);
    return out;
  }, [filtering, places, kind, tag, tree, expanded]);
  const shown = rows.slice(0, limit);
  const activeId = shown.some((r) => r.note.id === focusId) ? focusId : shown[0]?.note.id;
  const focusRow = (id: string) => {
    setFocusId(id);
    treeRef.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus();
  };
  const setOpen = (id: string, open: boolean) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  const onKeyDown = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const row = shown[i];
    if (!row) return;
    const move = (to: number) => {
      const target = shown[Math.max(0, Math.min(shown.length - 1, to))];
      if (target) focusRow(target.note.id);
    };
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(i + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(i - 1);
        break;
      case 'Home':
        e.preventDefault();
        move(0);
        break;
      case 'End':
        e.preventDefault();
        move(shown.length - 1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (row.hasChildren && !expanded.has(row.note.id)) setOpen(row.note.id, true);
        else if (row.hasChildren) move(i + 1);
        break;
      case 'ArrowLeft': {
        e.preventDefault();
        if (row.hasChildren && expanded.has(row.note.id)) setOpen(row.note.id, false);
        else if (!filtering) {
          for (let j = i - 1; j >= 0; j--) {
            if (shown[j].level < row.level) {
              move(j);
              break;
            }
          }
        }
        break;
      }
      case 'Enter':
      case ' ':
        e.preventDefault();
        onOpen(row.note.id);
        break;
      default:
        break;
    }
  };
  const onFilter = (apply: () => void) => {
    apply();
    setLimit(PLAY_ROW_CAP);
  };
  if (places.length === 0) return <p className={styles.empty}>No places to show.</p>;
  return (
    <div className={styles.stackTight}>
      <div className={styles.filterRow}>
        <label className={styles.filterLabel}>
          <span>Kind</span>
          <select className={styles.stateSelect} value={kind} onChange={(e) => onFilter(() => setKind(e.target.value as DmPlaceKind | ''))}>
            <option value="">All kinds</option>
            {PACK_PLACE_KINDS.map((k) => (
              <option key={k} value={k}>
                {PLACE_KIND_INFO[k].label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.filterLabel}>
          <span>Tag</span>
          <select className={styles.stateSelect} value={tag} onChange={(e) => onFilter(() => setTag(e.target.value))}>
            <option value="">All tags</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>No place matches these filters.</p>
      ) : (
        <div ref={treeRef} role="tree" aria-label="Places" className={styles.tree}>
          {shown.map((row, i) => {
            const open = expanded.has(row.note.id);
            const kindLabel = row.note.placeKind ? PLACE_KIND_INFO[row.note.placeKind].label : '';
            return (
              <div
                key={row.note.id}
                id={`${baseId}-${row.note.id}`}
                role="treeitem"
                aria-level={row.level}
                aria-expanded={row.hasChildren ? open : undefined}
                aria-selected={row.note.id === activeId}
                data-row-id={row.note.id}
                tabIndex={row.note.id === activeId ? 0 : -1}
                className={styles.treeRow}
                style={{ '--tree-level': row.level } as CSSProperties}
                onKeyDown={(e) => onKeyDown(e, i)}
                onFocus={() => setFocusId(row.note.id)}
              >
                {row.hasChildren ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.treeToggle}
                    aria-label={`${open ? 'Collapse' : 'Expand'} ${row.note.title}`}
                    onClick={() => setOpen(row.note.id, !open)}
                  >
                    {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                  </button>
                ) : (
                  <span className={styles.treeToggle} aria-hidden="true" />
                )}
                <button type="button" tabIndex={-1} className={styles.treeName} onClick={() => onOpen(row.note.id)}>
                  {row.note.title || 'Untitled'}
                  {kindLabel ? <span className={styles.resultSummary}> ({kindLabel})</span> : null}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {rows.length > shown.length && (
        <button type="button" className={styles.chip} onClick={() => setLimit((n) => n + PLAY_ROW_CAP)}>
          Show more ({rows.length - shown.length} more)
        </button>
      )}
    </div>
  );
}
