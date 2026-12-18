/**
 * The DM lookup overlay: the Play page's search and cards in a dialog that opens over any DM page with Ctrl+Shift+K (or
 * the palette command DM lookup). Find a place, NPC, quest, faction, thread, encounter or table without leaving the page
 * you are on. Tab stays inside the dialog, Escape closes it and puts the focus back where it was. Open in Play sets the
 * scene (when the top card is a place) and goes to the Play page. Names and text are rendered as text only.
 * The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import type { DmData, DmPlayRef } from '../../types/dm';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { openEncounter } from '../../logic/dm-encounter';
import { clockNow } from '../../logic/dm-mode';
import { PLAY_LIMITS, logEvent, openCard, pin, playOf, readHideDmOnly, unpin } from '../../logic/dm-play';
import { buildPlayIndex } from '../../logic/dm-play-search';
import type { PlayIndexEntry } from '../../logic/dm-play-search';
import { setThreadState } from '../../logic/dm-threads';
import { PlayCards } from './PlayCards';
import { PlaySearch } from './PlaySearch';
import dmStyles from './dm.module.css';
import styles from './play.module.css';
interface LookupProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onClose: () => void;
  /** Go to the Play page. `placeId` becomes the scene; `ref` is the card to open there. */
  onOpenInPlay: (target: { ref?: DmPlayRef; placeId?: string }) => void;
  onOpenLibrary: (key: string) => void;
  onOpenEncounter: () => void;
}
const NO_REFS: DmPlayRef[] = [];
const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function DmLookupOverlay({ dm, onNotify, onClose, onOpenInPlay, onOpenLibrary, onOpenEncounter }: LookupProps) {
  const campaign = activeCampaign(dm.data);
  const campaignId = campaign?.id;
  const { update } = dm;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [cards, setCards] = useState<DmPlayRef[]>([]);
  const hideDmOnly = useState(readHideDmOnly)[0];
  const play = useMemo(() => playOf(campaign), [campaign]);
  const index = useMemo(() => (campaign ? buildPlayIndex(campaign) : { entries: [] }), [campaign]);
  // Put the focus back on what had it when the overlay opened.
  // Read during the first render: the search box focuses itself on mount, before any effect here would run.
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    return () => {
      if (before && document.contains(before)) before.focus();
    };
  }, [before]);
  const mutate = useCallback(
    (fn: (d: DmData, cid: string, now: number) => DmData) => {
      if (!campaignId) return;
      const now = clockNow();
      update((d) => fn(d, campaignId, now));
    },
    [campaignId, update],
  );
  const showCard = (ref: DmPlayRef) => {
    const label = index.entries.find((e) => sameRef(e.ref, ref))?.name;
    setCards((cur) => [ref, ...cur.filter((c) => !sameRef(c, ref))].slice(0, PLAY_LIMITS.recents));
    mutate((d, cid, now) => openCard(d, cid, ref, now, label));
  };
  const closeCard = (ref: DmPlayRef) => setCards((cur) => cur.filter((c) => !sameRef(c, ref)));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => el.tabIndex >= 0);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  const top = cards[0];
  const topIsPlace = top?.type === 'note' && campaign?.journal.some((n) => n.id === top.id && n.kind === 'location');
  return (
    <div className={styles.overlayBackdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="DM lookup"
        data-dm-lookup="true"
        className={styles.overlayDialog}
        onKeyDown={onKeyDown}
      >
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>DM lookup</h2>
          <div className={dmStyles.row}>
            {campaign && (
              <button
                type="button"
                className={dmStyles.btnPrimary}
                onClick={() => onOpenInPlay({ ref: top, placeId: topIsPlace ? top.id : undefined })}
              >
                Open in Play
              </button>
            )}
            <button type="button" className={dmStyles.btn} aria-label="Close DM lookup" onClick={onClose}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        {!campaign ? (
          <p className={styles.empty}>Create a campaign first. The lookup searches the places, people and threads of the open campaign.</p>
        ) : (
          <>
            <PlaySearch index={index} recents={play.recents ?? NO_REFS} hideDmOnly={hideDmOnly} onOpen={(e: PlayIndexEntry) => showCard(e.ref)} />
            <PlayCards
              campaign={campaign}
              dm={dm}
              cards={cards}
              pins={play.pins ?? NO_REFS}
              hideDmOnly={hideDmOnly}
              onNotify={onNotify}
              onOpenRef={showCard}
              onClose={closeCard}
              onTogglePin={(ref, pinned) => mutate((d, cid, now) => (pinned ? unpin(d, cid, ref, now) : pin(d, cid, ref, now)))}
              onMakeScene={(placeId) => onOpenInPlay({ placeId })}
              onThreadState={(threadId, state) => mutate((d, cid, now) => setThreadState(d, cid, threadId, state, now))}
              onOpenLibrary={(key) => {
                onClose();
                onOpenLibrary(key);
              }}
              onOpenEncounterPage={(encounterId) => {
                mutate((d, cid) => openEncounter(d, cid, encounterId));
                onClose();
                onOpenEncounter();
              }}
              onRoll={(line) => mutate((d, cid, now) => logEvent(d, cid, 'roll', `Rolled ${line}`, now))}
            />
          </>
        )}
      </div>
    </div>
  );
}
