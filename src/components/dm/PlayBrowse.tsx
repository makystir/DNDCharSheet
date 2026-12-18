/**
 * Browse for the Play page's Find panel: the list that fills the panel while the search box is empty (the place tree for
 * Places and All, an alphabetical list for every other type, at most 200 rows with Show more), plus the Pins and Recents
 * lists. The type is chosen by the panel's one type switcher (PlayFind). Everything is the DM's own bookkeeping: no game
 * rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import type { DmNote, DmPlayRef } from '../../types/dm';
import type { PlayIndex, PlayIndexEntry } from '../../logic/dm-play-search';
import { FIND_TABS, KIND_LABEL } from './playFindTypes';
import type { FindType } from './playFindTypes';
import { DmOnlyMark } from './PlayCards';
import { Disclosure, KindIcon } from './PlayParts';
import { PLAY_ROW_CAP, PlaceTree } from './PlaceTree';
import styles from './play.module.css';

const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;

interface BrowseProps {
  type: FindType;
  index: PlayIndex;
  journal: readonly DmNote[];
  hideDmOnly: boolean;
  onOpenRef: (ref: DmPlayRef) => void;
}

function EntryList({ entries, empty, onOpen }: { entries: PlayIndexEntry[]; empty: string; onOpen: (e: PlayIndexEntry) => void }) {
  const [limit, setLimit] = useState(PLAY_ROW_CAP);
  if (entries.length === 0) return <p className={styles.empty}>{empty}</p>;
  const shown = entries.slice(0, limit);
  return (
    <div className={styles.stackTight}>
      <ul className={styles.rows}>
        {shown.map((e) => (
          <li key={`${e.ref.type}-${e.ref.id}`}>
            <button type="button" className={styles.rowBtn} onClick={() => onOpen(e)} title={e.summary || undefined}>
              <KindIcon type={e.type} />
              <span className={styles.rowName}>
                {e.name}
                {e.dmOnly ? <span className={styles.dmMark}> (DM only)</span> : null}
              </span>
              {e.summary && <span className={styles.rowMuted}>{e.summary}</span>}
            </button>
          </li>
        ))}
      </ul>
      {entries.length > shown.length && (
        <button type="button" className={styles.moreBtn} onClick={() => setLimit((n) => n + PLAY_ROW_CAP)}>
          Show more ({entries.length - shown.length} more)
        </button>
      )}
    </div>
  );
}

/** What the Find panel shows while the search box is empty: the place tree, or the list of the chosen type. */
export function PlayBrowse({ type, index, journal, hideDmOnly, onOpenRef }: BrowseProps) {
  const tab = FIND_TABS.find((t) => t.id === type) ?? FIND_TABS[0];
  const entries = useMemo(
    () =>
      type === 'all' || type === 'place'
        ? []
        : index.entries.filter((e) => e.type === type && !(hideDmOnly && e.dmOnly)).sort((a, b) => a.name.localeCompare(b.name)),
    [index, type, hideDmOnly],
  );
  if (type === 'all' || type === 'place') {
    return (
      <Disclosure id="find-places" title="Places" label="Browse places" level={3}>
        <PlaceTree journal={journal} hideDmOnly={hideDmOnly} onOpen={(id) => onOpenRef({ type: 'note', id })} />
      </Disclosure>
    );
  }
  return (
    <section className={styles.stackTight} aria-label={`Browse ${tab.label}`}>
      <EntryList key={type} entries={entries} empty={tab.empty} onOpen={(e) => onOpenRef(e.ref)} />
    </section>
  );
}

interface PinsRecentsProps {
  index: PlayIndex;
  pins: readonly DmPlayRef[];
  recents: readonly DmPlayRef[];
  hideDmOnly: boolean;
  onOpenRef: (ref: DmPlayRef) => void;
  onMovePin: (index: number, delta: number) => void;
  onUnpin: (ref: DmPlayRef) => void;
  onClearRecents: () => void;
}

/** Pins (ordered by the DM, with move up and down) and Recents (newest first, with Clear recents), one line per entry. */
export function PlayPinsRecents({ index, pins, recents, hideDmOnly, onOpenRef, onMovePin, onUnpin, onClearRecents }: PinsRecentsProps) {
  const resolve = (ref: DmPlayRef): PlayIndexEntry | undefined => index.entries.find((e) => sameRef(e.ref, ref));
  // Pins whose entry is gone or hidden are left out; the index stays the pin's real position for the move buttons.
  const pinRows = pins
    .map((ref, i) => ({ ref, i, entry: resolve(ref) }))
    .filter((r): r is { ref: DmPlayRef; i: number; entry: PlayIndexEntry } => r.entry !== undefined && !(hideDmOnly && r.entry.dmOnly));
  const recentRows = recents
    .map((ref) => ({ ref, entry: resolve(ref) }))
    .filter((r): r is { ref: DmPlayRef; entry: PlayIndexEntry } => r.entry !== undefined && !(hideDmOnly && r.entry.dmOnly));
  return (
    <>
      <Disclosure id="find-pins" title="Pins" level={3} count={pinRows.length}>
        {pinRows.length === 0 ? (
          <p className={styles.empty}>Nothing pinned. Use Pin on a card to keep it here.</p>
        ) : (
          <ul className={styles.rows}>
            {pinRows.map(({ ref, i, entry }, n) => (
              <li key={`${ref.type}-${ref.id}`} className={styles.pinRow}>
                <button type="button" className={styles.rowBtn} onClick={() => onOpenRef(ref)} aria-label={`Open ${entry.name}`}>
                  <KindIcon type={entry.type} />
                  <span className={styles.rowName}>{entry.name}</span>
                  <span className={styles.rowMuted}>{KIND_LABEL[entry.type]}</span>
                </button>
                <DmOnlyMark visibility={entry.dmOnly} />
                <span className={styles.rowActions}>
                  <button type="button" className={styles.iconBtn} aria-label={`Move ${entry.name} up`} disabled={n === 0} onClick={() => onMovePin(i, -1)}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={`Move ${entry.name} down`}
                    disabled={n === pinRows.length - 1}
                    onClick={() => onMovePin(i, 1)}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.iconBtn} aria-label={`Unpin ${entry.name}`} onClick={() => onUnpin(ref)}>
                    <PinOff size={14} aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Disclosure>
      <Disclosure id="find-recents" title="Recents" level={3} count={recentRows.length}>
        {recentRows.length === 0 ? (
          <p className={styles.empty}>Nothing opened yet. Cards you open are listed here.</p>
        ) : (
          <ul className={styles.rows}>
            {recentRows.map(({ ref, entry }) => (
              <li key={`${ref.type}-${ref.id}`}>
                <button type="button" className={styles.rowBtn} onClick={() => onOpenRef(ref)} aria-label={`Open ${entry.name}`}>
                  <KindIcon type={entry.type} />
                  <span className={styles.rowName}>{entry.name}</span>
                  <span className={styles.rowMuted}>{KIND_LABEL[entry.type]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className={styles.smallBtn} onClick={onClearRecents} disabled={recents.length === 0}>
          Clear recents
        </button>
      </Disclosure>
    </>
  );
}
