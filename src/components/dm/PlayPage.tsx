/**
 * Play: the DM's page for running a session. A search box finds any place, NPC, quest, faction, thread, encounter or
 * table; the scene panel shows the current place with everything around it; opened entries stack as cards. The scene,
 * its history, pins and recents are saved per campaign (ext.play) through the dm-play.ts mutators, so they survive a
 * reload. "Hide DM-only" is per device. This is the DM's own bookkeeping: no game rule is involved, and every figure
 * shown comes straight from the journal (nothing is calculated here).
 *
 * Keys on this page: / focuses the search, Enter opens the chosen result, Alt+Left goes Back, Escape closes the top card.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff } from 'lucide-react';
import type { DmData, DmPlayRef } from '../../types/dm';
import type { DmApi, OpenJournal } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { openEncounter } from '../../logic/dm-encounter';
import { clockNow } from '../../logic/dm-mode';
import { PLAY_LIMITS, clearScene, openCard, pin, playOf, readHideDmOnly, sceneBack, setScene, unpin, writeHideDmOnly } from '../../logic/dm-play';
import { sceneContext } from '../../logic/dm-play-scene';
import { buildPlayIndex } from '../../logic/dm-play-search';
import type { PlayIndexEntry } from '../../logic/dm-play-search';
import { setThreadState } from '../../logic/dm-threads';
import { PlayCards } from './PlayCards';
import { PlayScene } from './PlayScene';
import { PlaySearch } from './PlaySearch';
import type { PlaySearchHandle } from './PlaySearch';
import dmStyles from './dm.module.css';
import styles from './play.module.css';

interface PlayPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenJournal: OpenJournal;
  onOpenEncounter: () => void;
  onOpenLibrary: (key: string) => void;
  onOpenCampaign: () => void;
}

type Pane = 'search' | 'scene' | 'cards';
const NO_REFS: DmPlayRef[] = [];
const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;

export function PlayPage({ dm, onNotify, onOpenJournal, onOpenEncounter, onOpenLibrary, onOpenCampaign }: PlayPageProps) {
  const campaign = activeCampaign(dm.data);
  const campaignId = campaign?.id;
  const { update } = dm;
  const searchRef = useRef<PlaySearchHandle>(null);
  const [hideDmOnly, setHideDmOnly] = useState(readHideDmOnly);
  const [cards, setCards] = useState<DmPlayRef[]>([]);
  const [pane, setPane] = useState<Pane>('search');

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
    setPane('cards');
  };
  const closeCard = useCallback((ref: DmPlayRef) => setCards((cur) => cur.filter((c) => !sameRef(c, ref))), []);
  const makeScene = (placeId: string) => {
    mutate((d, cid, now) => setScene(d, cid, placeId, now));
    setPane('scene');
  };
  const back = useCallback(() => mutate((d, cid, now) => sceneBack(d, cid, now)), [mutate]);
  const canBack = (play.history ?? []).length > 0;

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
        setPane('search');
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back, canBack, closeCard, topCard]);

  if (!campaign) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Play</h1>
        <p className={styles.empty}>Create a campaign first. The Play page searches and runs the places, people and threads of the open campaign.</p>
        <div className={dmStyles.row}>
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

  return (
    <div className={styles.page} data-testid="play-page">
      <div className={styles.header}>
        <h1 className={styles.title}>Play</h1>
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
          <button type="button" className={styles.linkBtn} onClick={onOpenCampaign}>
            Open Campaign
          </button>
        </p>
      )}
      <div className={styles.panes}>
        <div className={`${styles.pane} ${styles.paneSearch}`} data-active={pane === 'search'}>
          <PlaySearch ref={searchRef} index={index} recents={recents} hideDmOnly={hideDmOnly} onOpen={onOpenResult} />
        </div>
        <div className={`${styles.pane} ${styles.paneScene}`} data-active={pane === 'scene'}>
          <PlayScene
            ctx={ctx}
            hasScene={play.sceneId !== undefined}
            hideDmOnly={hideDmOnly}
            canBack={canBack}
            onBack={back}
            onClear={() => mutate((d, cid, now) => clearScene(d, cid, now))}
            onMakeScene={makeScene}
            onOpenRef={showCard}
            onThreadState={(threadId, state) => mutate((d, cid, now) => setThreadState(d, cid, threadId, state, now))}
          />
        </div>
        <div className={`${styles.pane} ${styles.paneCards}`} data-active={pane === 'cards'}>
          <PlayCards
            campaign={campaign}
            dm={dm}
            cards={cards}
            pins={pins}
            hideDmOnly={hideDmOnly}
            onNotify={onNotify}
            onOpenRef={showCard}
            onClose={closeCard}
            onTogglePin={(ref, pinned) => mutate((d, cid, now) => (pinned ? unpin(d, cid, ref, now) : pin(d, cid, ref, now)))}
            onMakeScene={makeScene}
            onThreadState={(threadId, state) => mutate((d, cid, now) => setThreadState(d, cid, threadId, state, now))}
            onOpenLibrary={onOpenLibrary}
            onOpenEncounterPage={openEncounterPage}
          />
        </div>
      </div>
      <div className={styles.paneBar} role="group" aria-label="Play panes">
        {(['search', 'scene', 'cards'] as const).map((p) => (
          <button key={p} type="button" className={styles.paneBarBtn} aria-pressed={pane === p} onClick={() => setPane(p)}>
            {p === 'search' ? 'Search' : p === 'scene' ? 'Scene' : `Cards${cards.length > 0 ? ` (${cards.length})` : ''}`}
          </button>
        ))}
      </div>
    </div>
  );
}
