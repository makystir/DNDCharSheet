/**
 * The Find panel of the Play page: the search box (always full width, kept at the top while the panel scrolls), ONE type
 * switcher that both filters the search and chooses what to browse, then Pins, Recents and the browse list as compact,
 * collapsible lists. Alt+1 to Alt+8 pick a type, Alt+0 picks All (plain digits already switch DM pages).
 * The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { forwardRef, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { DmNote, DmPlayRef } from '../../types/dm';
import type { PlayIndex, PlayIndexEntry } from '../../logic/dm-play-search';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import { FIND_TABS, findTabForAlt } from './playFindTypes';
import type { FindType } from './playFindTypes';
import { PlayBrowse, PlayPinsRecents } from './PlayBrowse';
import { PlaySearch } from './PlaySearch';
import type { PlaySearchHandle } from './PlaySearch';
import styles from './play.module.css';

const ID_BASE = 'play-find';

interface FindProps {
  index: PlayIndex;
  journal: readonly DmNote[];
  pins: readonly DmPlayRef[];
  recents: readonly DmPlayRef[];
  hideDmOnly: boolean;
  onOpenResult: (entry: PlayIndexEntry) => void;
  onOpenRef: (ref: DmPlayRef) => void;
  onMovePin: (index: number, delta: number) => void;
  onUnpin: (ref: DmPlayRef) => void;
  onClearRecents: () => void;
  /** The session log, when it has something to show. */
  log?: ReactNode;
}

export const PlayFind = forwardRef<PlaySearchHandle, FindProps>(function PlayFind(
  { index, journal, pins, recents, hideDmOnly, onOpenResult, onOpenRef, onMovePin, onUnpin, onClearRecents, log },
  ref,
) {
  const [type, setType] = useState<FindType>('all');
  // Alt+1 to Alt+8 pick a type, Alt+0 picks All. Plain digits are the DM page keys, so these use Alt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key.length !== 1 || e.key < '0' || e.key > '9') return;
      const tab = findTabForAlt(Number(e.key));
      if (tab) {
        e.preventDefault();
        setType(tab.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <PlaySearch
      ref={ref}
      index={index}
      recents={recents}
      hideDmOnly={hideDmOnly}
      onOpen={onOpenResult}
      type={type}
      showRecents={false}
      after={log}
      panel={{ id: panelIdFor(ID_BASE, type), labelledBy: tabIdFor(ID_BASE, type) }}
      filters={
        <AccessibleTabs
          ariaLabel="Type"
          idBase={ID_BASE}
          value={type}
          onChange={setType}
          groups={[
            {
              tabs: FIND_TABS.map((t) => ({
                id: t.id,
                label: <span title={`Alt+${t.alt}`}>{t.label}</span>,
              })),
            },
          ]}
          className={styles.typeTabs}
          tabClassName={styles.typeTab}
          activeTabClassName={`${styles.typeTab} ${styles.typeTabActive}`}
        />
      }
    >
      <PlayPinsRecents
        index={index}
        pins={pins}
        recents={recents}
        hideDmOnly={hideDmOnly}
        onOpenRef={onOpenRef}
        onMovePin={onMovePin}
        onUnpin={onUnpin}
        onClearRecents={onClearRecents}
      />
      <PlayBrowse type={type} index={index} journal={journal} hideDmOnly={hideDmOnly} onOpenRef={onOpenRef} />
    </PlaySearch>
  );
});
