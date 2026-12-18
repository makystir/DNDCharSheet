/**
 * Browse for the Play page: tabs for Places (a tree), NPCs, Encounters, Quests, Factions and Threads, plus the Pins and
 * Recents lists. Alt+1 to Alt+6 pick a tab (plain digits already switch DM pages). Lists are alphabetical and show at
 * most 200 rows, with Show more. Everything is the DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, PinOff } from 'lucide-react';
import type { DmNote, DmPlayRef } from '../../types/dm';
import type { PlayEntryType, PlayIndex, PlayIndexEntry } from '../../logic/dm-play-search';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import { DmOnlyMark } from './PlayCards';
import { PLAY_ROW_CAP, PlaceTree } from './PlaceTree';
import dmStyles from './dm.module.css';
import styles from './play.module.css';
type BrowseTab = 'places' | 'npcs' | 'encounters' | 'quests' | 'factions' | 'threads';
const TABS: { id: BrowseTab; label: string; type: PlayEntryType; empty: string }[] = [
  { id: 'places', label: 'Places', type: 'place', empty: 'No places yet.' },
  { id: 'npcs', label: 'NPCs', type: 'npc', empty: 'No NPCs yet.' },
  { id: 'encounters', label: 'Encounters', type: 'encounter', empty: 'No encounters yet.' },
  { id: 'quests', label: 'Quests', type: 'quest', empty: 'No quests yet.' },
  { id: 'factions', label: 'Factions', type: 'faction', empty: 'No factions yet.' },
  { id: 'threads', label: 'Threads', type: 'thread', empty: 'No story threads yet.' },
];
const ID_BASE = 'play-browse';
const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;
interface BrowseProps {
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
      <ul className={styles.results}>
        {shown.map((e) => (
          <li key={`${e.ref.type}-${e.ref.id}`}>
            <button type="button" className={styles.result} onClick={() => onOpen(e)}>
              <span className={styles.resultName}>
                {e.name}
                {e.dmOnly ? <span className={styles.dmMark}> (DM only)</span> : null}
              </span>
              {e.summary && <span className={styles.resultSummary}>{e.summary}</span>}
            </button>
          </li>
        ))}
      </ul>
      {entries.length > shown.length && (
        <button type="button" className={styles.chip} onClick={() => setLimit((n) => n + PLAY_ROW_CAP)}>
          Show more ({entries.length - shown.length} more)
        </button>
      )}
    </div>
  );
}
export function PlayBrowse({ index, journal, hideDmOnly, onOpenRef }: BrowseProps) {
  const [tab, setTab] = useState<BrowseTab>('places');
  // Alt+1 to Alt+6 pick a tab. Plain digits are the DM page keys, so the tabs use Alt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= TABS.length) {
        e.preventDefault();
        setTab(TABS[n - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const entries = useMemo(
    () =>
      index.entries
        .filter((e) => e.type === current.type && !(hideDmOnly && e.dmOnly))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [index, current.type, hideDmOnly],
  );
  return (
    <section className={styles.stackTight} aria-label="Browse">
      <AccessibleTabs
        ariaLabel="Browse the campaign"
        idBase={ID_BASE}
        value={tab}
        onChange={setTab}
        groups={[{ tabs: TABS.map((t, i) => ({ id: t.id, label: <span title={`Alt+${i + 1}`}>{t.label}</span> })) }]}
        className={styles.chipRow}
        tabClassName={styles.chip}
        activeTabClassName={`${styles.chip} ${styles.chipActive}`}
      />
      <div role="tabpanel" id={panelIdFor(ID_BASE, tab)} aria-labelledby={tabIdFor(ID_BASE, tab)}>
        {tab === 'places' ? (
          <PlaceTree journal={journal} hideDmOnly={hideDmOnly} onOpen={(id) => onOpenRef({ type: 'note', id })} />
        ) : (
          <EntryList key={tab} entries={entries} empty={current.empty} onOpen={(e) => onOpenRef(e.ref)} />
        )}
      </div>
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
/** Pins (ordered by the DM, with move up and down) and Recents (newest first, with Clear recents). */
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
      <section className={styles.stackTight} aria-label="Pins">
        <h3 className={styles.groupTitle}>Pins</h3>
        {pinRows.length === 0 ? (
          <p className={styles.empty}>Nothing pinned. Use Pin on a card to keep it here.</p>
        ) : (
          <ul className={styles.results}>
            {pinRows.map(({ ref, i, entry }, n) => (
              <li key={`${ref.type}-${ref.id}`} className={styles.itemRow}>
                <button type="button" className={styles.linkBtn} onClick={() => onOpenRef(ref)} aria-label={`Open ${entry.name}`}>
                  {entry.name}
                </button>
                <DmOnlyMark visibility={entry.dmOnly} />
                <button
                  type="button"
                  className={dmStyles.btn}
                  aria-label={`Move ${entry.name} up`}
                  disabled={n === 0}
                  onClick={() => onMovePin(i, -1)}
                >
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={dmStyles.btn}
                  aria-label={`Move ${entry.name} down`}
                  disabled={n === pinRows.length - 1}
                  onClick={() => onMovePin(i, 1)}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
                <button type="button" className={dmStyles.btn} aria-label={`Unpin ${entry.name}`} onClick={() => onUnpin(ref)}>
                  <PinOff size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={styles.stackTight} aria-label="Recents">
        <div className={styles.panelHead}>
          <h3 className={styles.groupTitle}>Recents</h3>
          <button type="button" className={dmStyles.btn} onClick={onClearRecents} disabled={recents.length === 0}>
            Clear recents
          </button>
        </div>
        {recentRows.length === 0 ? (
          <p className={styles.empty}>Nothing opened yet. Cards you open are listed here.</p>
        ) : (
          <ul className={styles.results}>
            {recentRows.map(({ ref, entry }) => (
              <li key={`${ref.type}-${ref.id}`}>
                <button type="button" className={styles.linkBtn} onClick={() => onOpenRef(ref)} aria-label={`Open ${entry.name}`}>
                  {entry.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
