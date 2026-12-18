/**
 * The Play page search: one box over places, NPCs, quests, factions, threads, encounters, tables and notes.
 * It is focused when the page opens. Arrow keys move through the results and Enter opens the chosen one as a card.
 * Matches are shown with the matching letters marked (text segments only, never HTML). The result count is
 * announced politely. The DM's own bookkeeping: no game rule and no calculated total here.
 */
import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { DmPlayRef } from '../../types/dm';
import { PLAY_ENTRY_TYPES, PLAY_TYPE_LABEL, highlight, searchPlay } from '../../logic/dm-play-search';
import type { PlayEntryType, PlayIndex, PlayIndexEntry } from '../../logic/dm-play-search';
import type { FindType } from './playFindTypes';
import { KindIcon } from './PlayParts';
import styles from './play.module.css';

const NO_RECENTS: readonly DmPlayRef[] = [];

export interface PlaySearchHandle {
  focus: () => void;
}

interface PlaySearchProps {
  index: PlayIndex;
  recents: readonly DmPlayRef[];
  hideDmOnly: boolean;
  onOpen: (entry: PlayIndexEntry) => void;
  /**
   * The type filter chosen by the page's one type switcher. With it the box shows no pills of its own; without it
   * (the lookup window) the box has its own row of type pills.
   */
  type?: FindType;
  /** The page's type switcher, shown under the box and kept with it when the panel scrolls. */
  filters?: ReactNode;
  /** List the recents when the box is empty. The Find panel lists them in its own Recents section instead. */
  showRecents?: boolean;
  onQueryChange?: (query: string) => void;
  /** Makes the area under the box the tabpanel of the type switcher. */
  panel?: { id: string; labelledBy: string };
  /** Shown under the results (the browse lists), in the same scrolling area. */
  children?: ReactNode;
  /** Shown under everything, also while the box has text (the session log). */
  after?: ReactNode;
}
function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((seg, i) =>
        seg.match ? (
          <mark key={i} className={styles.match}>
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

export const PlaySearch = forwardRef<PlaySearchHandle, PlaySearchProps>(function PlaySearch(
  { index, recents, hideDmOnly, onOpen, type, filters, showRecents = true, onQueryChange, panel, children, after },
  ref,
) {
  const [query, setQuery] = useState('');
  const [ownTypes, setOwnTypes] = useState<PlayEntryType[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const types = useMemo<PlayEntryType[]>(() => (type === undefined ? ownTypes : type === 'all' ? [] : [type]), [type, ownTypes]);
  const searchRecents = showRecents ? recents : NO_RECENTS;
  const groups = useMemo(() => searchPlay(index, query, { types, recents: searchRecents, hideDmOnly }), [index, query, types, searchRecents, hideDmOnly]);
  const flat = useMemo(() => groups.flatMap((g) => g.results), [groups]);
  const current = Math.min(active, Math.max(flat.length - 1, 0));
  const optionId = (i: number) => `${listId}-opt-${i}`;
  const changeQuery = (next: string) => {
    setQuery(next);
    setActive(0);
    onQueryChange?.(next);
  };
  // A new type filter starts the list from the top again.
  const [seenType, setSeenType] = useState(type);
  if (seenType !== type) {
    setSeenType(type);
    setActive(0);
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(current + 1, flat.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (e.key === 'Enter') {
      const entry = flat[current];
      if (entry) {
        e.preventDefault();
        onOpen(entry);
      }
    } else if (e.key === 'Escape' && query !== '') {
      // Clears the text first. A second Escape (with the box empty) reaches the page and closes the top card.
      e.preventDefault();
      e.stopPropagation();
      changeQuery('');
    }
  };

  const toggleType = (t: PlayEntryType) => {
    setOwnTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
    setActive(0);
  };

  const trimmed = query.trim();
  const count = flat.length;
  const status = trimmed === '' ? (count > 0 ? `${count} recent ${count === 1 ? 'card' : 'cards'}` : '') : `${count} ${count === 1 ? 'result' : 'results'}`;
  return (
    <div role="search" aria-label="Search the campaign" className={styles.searchBox}>
      <div className={styles.findHead}>
        <input
          ref={inputRef}
          type="search"
          className={styles.searchInput}
          value={query}
          placeholder="Search everything"
          title="Search places, NPCs, quests, factions, threads, encounters, tables and notes. Press / to focus this box."
          aria-label="Search the campaign"
          role="combobox"
          aria-expanded={count > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={count > 0 ? optionId(current) : undefined}
          onChange={(e) => changeQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {type === undefined && (
          <ul className={styles.typeTabs} aria-label="Filter by type">
            {PLAY_ENTRY_TYPES.map((t) => (
              <li key={t}>
                <button type="button" className={styles.typeTab} aria-pressed={ownTypes.includes(t)} onClick={() => toggleType(t)}>
                  {PLAY_TYPE_LABEL[t]}
                </button>
              </li>
            ))}
          </ul>
        )}
        {filters}
        <p className={styles.srOnly} role="status" aria-live="polite" data-testid="play-result-count">
          {status}
        </p>
      </div>
      <div
        className={styles.findBody}
        role={panel ? 'tabpanel' : undefined}
        id={panel?.id}
        aria-labelledby={panel?.labelledBy}
        data-testid={panel ? 'play-find-panel' : undefined}
      >
        {showRecents && trimmed === '' && count === 0 && <p className={styles.empty}>Type to search. Cards you open appear here as recents.</p>}
        {trimmed !== '' && count === 0 && <p className={styles.empty}>Nothing matches "{trimmed}".</p>}
        {showRecents && trimmed === '' && count > 0 && <h3 className={styles.groupTitle}>Recent</h3>}
        <div id={listId} role="listbox" aria-label="Results" className={styles.results}>
          {groups.map((g) => (
            <div key={g.type} role="group" aria-label={PLAY_TYPE_LABEL[g.type]} className={styles.results}>
              <h3 className={styles.groupTitle}>{PLAY_TYPE_LABEL[g.type]}</h3>
              {g.results.map((entry) => {
                const i = flat.indexOf(entry);
                return (
                  <button
                    key={`${entry.ref.type}-${entry.ref.id}`}
                    id={optionId(i)}
                    type="button"
                    role="option"
                    aria-label={`${entry.name}. ${entry.summary}`}
                    aria-selected={i === current}
                    tabIndex={-1}
                    className={styles.result}
                    onClick={() => onOpen(entry)}
                  >
                    <span className={styles.resultName}>
                      <KindIcon type={g.type} />
                      <span>
                        <Marked text={entry.name} query={query} />
                        {entry.dmOnly ? <span className={styles.dmMark}> (DM only)</span> : null}
                      </span>
                    </span>
                    <span className={styles.resultSummary} title={entry.summary}>
                      <Marked text={entry.summary} query={query} />
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {trimmed === '' ? children : null}
        {after}
      </div>
    </div>
  );
});