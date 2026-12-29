/**
 * Play: the DM's page for running a session. A search box finds any place, NPC, quest, faction, thread, encounter or
 * table; the scene panel shows the current place with everything around it; opened entries stack as cards. The scene,
 * its history, pins and recents are saved per campaign (ext.play) through the dm-play.ts mutators, so they survive a
 * reload. "Hide DM-only" is per device. This is the DM's own bookkeeping: no game rule is involved, and every figure
 * shown comes straight from the journal (nothing is calculated here).
 *
 * Keys on this page: / focuses the search, Enter opens the chosen result, Alt+Left goes Back, Escape closes the top card,
 * Alt+0 to Alt+8 pick the type in the Find panel.
 *
 * Layout (by the width of this page's own container, see play.module.css): wide shows Find, the scene and the cards side
 * by side; medium shows the scene and ONE side panel that switches between Find and Cards; narrow shows one panel at a
 * time with a bar at the bottom. All three panels are always in the page; the stylesheet decides which ones show.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, ScrollText } from 'lucide-react';
import type { DmData, DmPlayRef } from '../../types/dm';
import type { DmApi, OpenJournal } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { openEncounter } from '../../logic/dm-encounter';
import { clockNow } from '../../logic/dm-mode';
import { appendToLatestSession } from '../../logic/dm-journal';
import { PLAY_LIMITS, clearLog, clearRecents, clearScene, logAsLines, logEvent, movePin, openCard, pin, playOf, readHideDmOnly, sceneBack, setLogOn, setScene, unpin, writeHideDmOnly } from '../../logic/dm-play';
import { sceneContext } from '../../logic/dm-play-scene';
import { buildPlayIndex } from '../../logic/dm-play-search';
import type { PlayIndexEntry } from '../../logic/dm-play-search';
import { setThreadState } from '../../logic/dm-threads';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import { PlayCards } from './PlayCards';
import { PlayFind } from './PlayFind';
import { PlayLog } from './PlayLog';
import { PlayScene } from './PlayScene';
import type { PlaySearchHandle } from './PlaySearch';
import dmStyles from './dm.module.css';
import styles from './play.module.css';
import { CreateCampaignButton } from './CreateCampaignButton';

interface PlayPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenJournal: OpenJournal;
  onOpenEncounter: () => void;
  onOpenLibrary: (key: string) => void;
  onOpenCampaign: () => void;
  /** Open the Campaign page with its Import campaign pack dialog. */
  onImportPack: () => void;
  /** A card another page (the lookup overlay) asks to have opened; a new object each time. */
  openRequest?: { ref: DmPlayRef; seq: number };
}

type Pane = 'find' | 'scene' | 'cards';
type Side = 'find' | 'cards';
const SIDE_ID = 'play-side';
const NO_REFS: DmPlayRef[] = [];
const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;

export function PlayPage({ dm, onNotify, onOpenJournal, onOpenEncounter, onOpenLibrary, onOpenCampaign, onImportPack, openRequest }: PlayPageProps) {
  const campaign = activeCampaign(dm.data);
  const campaignId = campaign?.id;
  const { update } = dm;
  const searchRef = useRef<PlaySearchHandle>(null);
  const [hideDmOnly, setHideDmOnly] = useState(readHideDmOnly);
  const [cards, setCards] = useState<DmPlayRef[]>([]);
  // pane is the one panel of the narrow layout; side is the side panel of the medium layout. They move together.
  const [pane, setPane] = useState<Pane>('find');
  const [side, setSide] = useState<Side>('find');
  const [focusTick, setFocusTick] = useState(0);
  const go = useCallback((to: Pane) => {
    setPane(to);
    if (to !== 'scene') setSide(to);
  }, []);

  const play = useMemo(() => playOf(campaign), [campaign]);
  const recents = play.recents ?? NO_REFS;
  const pins = play.pins ?? NO_REFS;
  const index = useMemo(() => (campaign ? buildPlayIndex(campaign) : { entries: [] }), [campaign]);
  const ctx = useMemo(
    () => (campaign && play.sceneId ? sceneContext(campaign, play.sceneId, { hideDmOnly }) : undefined),
    [campaign, play.sceneId, hideDmOnly],
  );

  /** Run a Play mutator on the open campaign, stamped with the current time. */
  const mutate = useCallback(
    (fn: (d: DmData, cid: string, now: number) => DmData) => {
      if (!campaignId) return;
      const now = clockNow();
      update((d) => fn(d, campaignId, now));
    },
    [campaignId, update],
  );

  const labelOf = (ref: DmPlayRef): string => index.entries.find((e) => sameRef(e.ref, ref))?.name ?? '';
  const showCard = (ref: DmPlayRef) => {
    setCards((cur) => [ref, ...cur.filter((c) => !sameRef(c, ref))].slice(0, PLAY_LIMITS.recents));
    mutate((d, cid, now) => openCard(d, cid, ref, now, labelOf(ref) || undefined));
    go('cards');
  };
  const closeCard = useCallback((ref: DmPlayRef) => setCards((cur) => cur.filter((c) => !sameRef(c, ref))), []);
  const titleOfPlace = (id: string): string => campaign?.journal.find((n) => n.id === id)?.title ?? '';
  const makeScene = (placeId: string) => {
    mutate((d, cid, now) => logEvent(setScene(d, cid, placeId, now), cid, 'scene', `Scene: ${titleOfPlace(placeId) || 'a place'}`, now));
    go('scene');
  };
  const sceneId = play.sceneId;
  const history = play.history;
  const canBack = (history ?? []).length > 0;
  const backTitle = history && history.length > 0 ? (campaign?.journal.find((n) => n.id === history[history.length - 1])?.title ?? '') : '';
  const back = useCallback(
    () => mutate((d, cid, now) => logEvent(sceneBack(d, cid, now), cid, 'scene', `Scene: ${backTitle || 'previous place'}`, now)),
    [mutate, backTitle],
  );
  const logRoll = (line: string) => mutate((d, cid, now) => logEvent(d, cid, 'roll', `Rolled ${line}`, now));
  // A card another page asked for (the lookup overlay's Open in Play).
  const showCardRef = useRef(showCard);
  useEffect(() => {
    showCardRef.current = showCard;
  });
  useEffect(() => {
    if (openRequest) showCardRef.current(openRequest.ref);
  }, [openRequest]);

  const toggleHide = () => {
    const next = !hideDmOnly;
    writeHideDmOnly(next);
    setHideDmOnly(next);
  };

  // Page keys: / focuses the search, Alt+Left goes Back, Escape closes the top card.
  const topCard = cards[0];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
      if (e.key === 'ArrowLeft' && e.altKey && !e.ctrlKey && !e.metaKey) {
        if (canBack) {
          e.preventDefault();
          back();
        }
      } else if (e.key === 'Escape' && topCard) {
        e.preventDefault();
        closeCard(topCard);
      } else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        go('find');
        setFocusTick((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back, canBack, closeCard, go, topCard]);
  // Focus the search once the Find panel is on screen (in the medium and narrow layouts it may have been hidden a moment ago).
  useEffect(() => {
    if (focusTick > 0) searchRef.current?.focus();
  }, [focusTick]);

  if (!campaign) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Play</h1>
        <p className={styles.empty}>Create a campaign first. The Play page searches and runs the places, people and threads of the open campaign.</p>
        <div className={dmStyles.row}>
          <CreateCampaignButton dm={dm} onNotify={onNotify} className={dmStyles.btnPrimary} />
          <button type="button" className={dmStyles.btnPrimary} onClick={onOpenCampaign}>
            Open Campaign
          </button>
        </div>
      </div>
    );
  }

  const hasPlaces = campaign.journal.some((n) => n.kind === 'location');
  const openEncounterPage = (encounterId: string) => {
    mutate((d, cid) => openEncounter(d, cid, encounterId));
    onOpenEncounter();
  };
  const onOpenResult = (entry: PlayIndexEntry) => showCard(entry.ref);
  const logOn = play.logOn === true;
  const addLogToNote = () => {
    const result = appendToLatestSession(dm.data, campaign.id, logAsLines(play.log).join('\n'), crypto.randomUUID(), clockNow());
    dm.replace(result.data);
    onNotify(`Added the log to ${result.created ? 'the new session note' : 'session note'} "${result.title}".`);
  };

  return (
    <div className={styles.page} data-testid="play-page">
      <div className={styles.header}>
        <h1 className={styles.title}>Play</h1>
        <button
          type="button"
          className={styles.toggleBtn}
          aria-pressed={logOn}
          title="Session log: while on, scene changes, cards you open and table rolls are written to a short log you can add to your session note. Off by default."
          onClick={() => mutate((d, cid, now) => setLogOn(d, cid, !logOn, now))}
        >
          <ScrollText size={14} aria-hidden="true" /> Session log
        </button>
        <button
          type="button"
          className={styles.toggleBtn}
          aria-pressed={hideDmOnly}
          title="Hide DM-only: leave out every entry, thread and secret marked DM only, for example while the table can see your screen. Saved on this device."
          onClick={toggleHide}
        >
          <EyeOff size={14} aria-hidden="true" /> Hide DM-only
        </button>
      </div>
      {!hasPlaces && (
        <p className={styles.empty} data-testid="play-no-places">
          This campaign has no places yet. Add places in the Journal, or import a campaign pack from the Campaign page.{' '}
          <button type="button" className={styles.linkBtn} onClick={() => onOpenJournal()}>
            Open Journal
          </button>{' '}
          <button type="button" className={styles.linkBtn} onClick={onImportPack}>
            Import campaign pack
          </button>
        </p>
      )}
      <div className={styles.panes} data-side={side}>
        <div className={`${styles.pane} ${styles.paneScene}`} data-active={pane === 'scene'}>
          <PlayScene
            ctx={ctx}
            hasScene={play.sceneId !== undefined}
            hideDmOnly={hideDmOnly}
            canBack={canBack}
            journal={campaign.journal}
            pinned={sceneId !== undefined && pins.some((p) => sameRef(p, { type: 'note', id: sceneId }))}
            onBack={back}
            onClear={() => mutate((d, cid, now) => clearScene(d, cid, now))}
            onTogglePin={(placeId, pinned) =>
              mutate((d, cid, now) => (pinned ? unpin(d, cid, { type: 'note', id: placeId }, now) : pin(d, cid, { type: 'note', id: placeId }, now)))
            }
            onMakeScene={makeScene}
            onRoll={logRoll}
            onOpenRef={showCard}
            onOpenEncounterPage={openEncounterPage}
            onThreadState={(threadId, state) => mutate((d, cid, now) => setThreadState(d, cid, threadId, state, now))}
          />
        </div>
        <div className={styles.sideTabs}>
          <AccessibleTabs
            ariaLabel="Side panel"
            idBase={SIDE_ID}
            value={side}
            onChange={(s: Side) => go(s)}
            groups={[
              {
                tabs: [
                  { id: 'find', label: 'Find' },
                  {
                    id: 'cards',
                    label: (
                      <>
                        Cards
                        {cards.length > 0 && (
                          <span className={styles.badge} data-testid="play-cards-badge">
                            {cards.length}
                          </span>
                        )}
                      </>
                    ),
                  },
                ],
              },
            ]}
            className={styles.sideTabList}
            tabClassName={styles.sideTab}
            activeTabClassName={`${styles.sideTab} ${styles.sideTabActive}`}
          />
        </div>
        <div
          className={`${styles.pane} ${styles.paneFind}`}
          data-active={pane === 'find'}
          role="tabpanel"
          id={panelIdFor(SIDE_ID, 'find')}
          aria-labelledby={tabIdFor(SIDE_ID, 'find')}
        >
          <PlayFind
            ref={searchRef}
            index={index}
            journal={campaign.journal}
            pins={pins}
            recents={recents}
            hideDmOnly={hideDmOnly}
            onOpenResult={onOpenResult}
            onOpenRef={showCard}
            onMovePin={(i, delta) => mutate((d, cid, now) => movePin(d, cid, i, delta, now))}
            onUnpin={(ref) => mutate((d, cid, now) => unpin(d, cid, ref, now))}
            onClearRecents={() => mutate((d, cid, now) => clearRecents(d, cid, now))}
            log={
              logOn || (play.log ?? []).length > 0 ? (
                <PlayLog log={play.log ?? []} logOn={logOn} onClear={() => mutate((d, cid, now) => clearLog(d, cid, now))} onAddToSession={addLogToNote} />
              ) : undefined
            }
          />
        </div>
        <div
          className={`${styles.pane} ${styles.paneCards}`}
          data-active={pane === 'cards'}
          role="tabpanel"
          id={panelIdFor(SIDE_ID, 'cards')}
          aria-labelledby={tabIdFor(SIDE_ID, 'cards')}
        >
          <PlayCards
            campaign={campaign}
            dm={dm}
            cards={cards}
            pins={pins}
            hideDmOnly={hideDmOnly}
            sceneId={sceneId}
            onShowScene={() => go('scene')}
            onNotify={onNotify}
            onOpenRef={showCard}
            onClose={closeCard}
            onTogglePin={(ref, pinned) => mutate((d, cid, now) => (pinned ? unpin(d, cid, ref, now) : pin(d, cid, ref, now)))}
            onMakeScene={makeScene}
            onThreadState={(threadId, state) => mutate((d, cid, now) => setThreadState(d, cid, threadId, state, now))}
            onOpenLibrary={onOpenLibrary}
            onOpenEncounterPage={openEncounterPage}
            onRoll={logRoll}
          />
        </div>
      </div>
      <div className={styles.paneBar} role="group" aria-label="Play panes">
        {(['find', 'scene', 'cards'] as const).map((p) => (
          <button key={p} type="button" className={styles.paneBarBtn} aria-pressed={pane === p} onClick={() => go(p)}>
            {p === 'find' ? 'Find' : p === 'scene' ? 'Scene' : `Cards${cards.length > 0 ? ` (${cards.length})` : ''}`}
          </button>
        ))}
      </div>
    </div>
  );
}