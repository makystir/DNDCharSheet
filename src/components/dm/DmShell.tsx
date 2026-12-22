import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollText, Users, Settings, User, Swords, BookOpen, NotebookPen, Dices, Gem, Trophy, Coins, Library, Castle, Compass } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DM_NAV_GROUPS, DM_PAGE_INFO, clockNow, isDmPageVisible } from '../../logic/dm-mode';
import { rulesOf } from '../../logic/dm-rules';
import { DM_COMMAND_EVENT, dmCommandById, dmCommandForKey } from '../../logic/dm-actions';
import type { DmCommandRequest } from '../../logic/dm-actions';
import { DM_LOOKUP_EVENT, DM_OPEN_EVENT, publishDmSearchSource, type DmOpenDetail } from '../../logic/dm-search-source';
import type { DmPage } from '../../logic/dm-mode';
import { dismissDmWelcome, isDmWelcomeDismissed } from '../../logic/orientation';
import { DmWelcomeCard } from './DmWelcomeCard';
import type { EncounterCrGroup } from '../../logic/dm-treasure';
import { activeCampaign } from '../../logic/dm-campaign';
import { useDmData } from '../../hooks/useDmData';
import { markAfterCombat, openEncounter } from '../../logic/dm-encounter';
import { logEvent, setScene } from '../../logic/dm-play';
import type { DmPlayRef } from '../../types/dm';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { PageContainer } from '../layout/PageContainer';
import { Toast } from '../shared/Toast';
import { AriaLiveAnnouncer } from '../shared/AriaLiveAnnouncer';
import { UpdateBanner } from '../shared/UpdateBanner';
import type { OpenJournal } from './dmApi';
import { DmBackupNudge } from './DmBackupNudge';
import { getDmLastExportAt } from '../../storage/dm-backup';
import { dmFileSync, isFileSyncSupported } from '../../storage/dm-file-sync';
import { dmDataToJson } from '../../storage/dm-store';
import { CampaignPage } from './CampaignPage';
import { PartyPage } from './PartyPage';
import { PlayPage } from './PlayPage';
import { DmLookupOverlay } from './DmLookupOverlay';
import { EncounterPage } from './EncounterPage';
import { LibraryPage } from './LibraryPage';
import { JournalPage } from './JournalPage';
import { GeneratorsPage } from './GeneratorsPage';
import { TreasurePage } from './TreasurePage';
import { PricesPage } from './PricesPage';
import { XpPage } from './XpPage';
import { ReferencePage } from './ReferencePage';
import { BastionPage } from './BastionPage';
import { DmSettingsPage } from './DmSettingsPage';
import navStyles from '../layout/Navigation.module.css';
import appStyles from '../../App.module.css';
import styles from './dm.module.css';

interface DmShellProps {
  page: DmPage;
  onNavigate: (page: DmPage) => void;
  /** Leave the DM workspace for the player's own characters. */
  onOpenPlayer: () => void;
  onTurnOff: () => void;
  theme: 'dark' | 'light';
  onThemeToggle: () => void;
}

interface DmNavItem {
  id: DmPage;
  label: string;
  icon: LucideIcon;
  shortcut: string;
}

const DM_ICONS: Record<DmPage, LucideIcon> = {
  campaign: ScrollText,
  play: Compass,
  party: Users,
  encounter: Swords,
  library: BookOpen,
  journal: NotebookPen,
  generators: Dices,
  treasure: Gem,
  prices: Coins,
  reference: Library,
  bastion: Castle,
  xp: Trophy,
  settings: Settings,
};

const DM_NAV: DmNavItem[] = DM_PAGE_INFO.map((info) => ({ ...info, icon: DM_ICONS[info.id] }));
/**
 * The Dungeon Master workspace: its own navigation and pages, shown instead of
 * the player sheet while DM mode is on. DM data lives in its own store.
 */
export function DmShell({ page, onNavigate, onOpenPlayer, onTurnOff, theme, onThemeToggle }: DmShellProps) {
  const dm = useDmData();
  // Pages tied to an optional rule (Bastions) are listed only while the open campaign has the rule on.
  const bastionsOn = rulesOf(activeCampaign(dm.data)).bastions;
  const visibleNav = useMemo(() => DM_NAV.filter((n) => isDmPageVisible(n.id, { bastions: bastionsOn })), [bastionsOn]);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [lastExportAt, setLastExportAt] = useState<number | null>(getDmLastExportAt);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const notify = useCallback((text: string) => setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text })), []);

  // Encounter id handed to the Party XP page by the Encounter page's button; any other way of reaching it clears it.
  const [xpEncounterId, setXpEncounterId] = useState<string | undefined>(undefined);
  // CRs handed to the Treasure page by the Encounter page's button, cleared the same way.
  const [treasureCrs, setTreasureCrs] = useState<EncounterCrGroup[] | undefined>(undefined);
  // The encounter the Treasure page's CRs came from, so a roll there can tick the encounter's checklist.
  const [treasureEncounterId, setTreasureEncounterId] = useState<string | undefined>(undefined);
  // Characters sharing the XP, handed to the Party XP page with the encounter id.
  const [xpSharers, setXpSharers] = useState<number | undefined>(undefined);
  // A journal note to open selected, handed over by the page that just created it.
  const [journalNoteId, setJournalNoteId] = useState<string | undefined>(undefined);
  // A story thread to open selected on the Journal page, handed over by a palette search result.
  const [journalThreadId, setJournalThreadId] = useState<string | undefined>(undefined);
  // A Library entry to open selected, handed over by a stat block link on the Generators page.
  const [libraryKey, setLibraryKey] = useState<string | undefined>(undefined);
  // A custom table to open selected on the Generators page, handed over by a palette search result.
  const [tableId, setTableId] = useState<string | undefined>(undefined);
  // Bumped when the palette opens an entry, so a page that is already showing remounts on the new entry.
  const [openSeq, setOpenSeq] = useState(0);
  // A search for the Prices page to start with, handed over by a shop menu item on the Generators page.
  const [pricesQuery, setPricesQuery] = useState<string | undefined>(undefined);
  // An in-session command (palette or per-page key) waiting for its page to run it. Any other navigation drops it.
  const [command, setCommand] = useState<DmCommandRequest | null>(null);
  // The DM lookup overlay (Ctrl+Shift+K or the palette command), available on every DM page.
  const [lookupOpen, setLookupOpen] = useState(false);
  // The one-time welcome card; its dismissal is stored on this device.
  const [welcomeOpen, setWelcomeOpen] = useState(() => !isDmWelcomeDismissed());
  // A card the lookup overlay's Open in Play asks the Play page to show; a new object each time.
  const [playRequest, setPlayRequest] = useState<{ ref: DmPlayRef; seq: number } | undefined>(undefined);
  const go = useCallback(
    (target: DmPage) => {
      setXpEncounterId(undefined);
      setTreasureCrs(undefined);
      setTreasureEncounterId(undefined);
      setXpSharers(undefined);
      setJournalNoteId(undefined);
      setJournalThreadId(undefined);
      setLibraryKey(undefined);
      setTableId(undefined);
      setPricesQuery(undefined);
      setCommand(null);
      onNavigate(target);
    },
    [onNavigate],
  );
  const clearCommand = useCallback(() => setCommand(null), []);
  // Optional file sync (File System Access API, Chromium only): find a chosen file once, then write after changes.
  useEffect(() => {
    if (isFileSyncSupported()) void dmFileSync().init();
  }, []);
  useEffect(() => {
    if (isFileSyncSupported()) dmFileSync().dataChanged(() => dmDataToJson(dm.data));
  }, [dm.data]);
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  });
  const runCommand = useCallback(
    (id: string) => {
      const info = dmCommandById(id);
      if (!info) return;
      if (info.anyPage) {
        if (info.id === 'dm-lookup') setLookupOpen(true);
        return;
      }
      if (info.page !== pageRef.current) go(info.page);
      setCommand({ id: info.id });
    },
    [go],
  );
  useEffect(() => {
    const onCommand = (e: Event) => runCommand(String((e as CustomEvent).detail));
    window.addEventListener(DM_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(DM_COMMAND_EVENT, onCommand);
  }, [runCommand]);

  useEffect(() => {
    const onLookup = () => setLookupOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLookupOpen(true);
      }
    };
    window.addEventListener(DM_LOOKUP_EVENT, onLookup);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(DM_LOOKUP_EVENT, onLookup);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const openPartyXp = (encounterId: string, sharers?: number) => {
    setXpEncounterId(encounterId);
    setXpSharers(sharers);
    onNavigate('xp');
  };

  const openTreasure = (groups: EncounterCrGroup[], encounterId?: string) => {
    setTreasureCrs(groups);
    setTreasureEncounterId(encounterId);
    onNavigate('treasure');
  };
  const openJournal: OpenJournal = (noteId) => {
    setJournalNoteId(noteId);
    onNavigate('journal');
  };
  const openPrices = (query: string) => {
    setPricesQuery(query);
    onNavigate('prices');
  };
  const openLibrary = (key: string) => {
    setLibraryKey(key);
    onNavigate('library');
  };
  // Let the command palette search this campaign's journal, tables and the Library, and open what it finds.
  useEffect(() => {
    publishDmSearchSource(dm.data);
  }, [dm.data]);
  useEffect(() => () => publishDmSearchSource(null), []);
  const { update: updateDm } = dm;
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { kind, id } = (e as CustomEvent<DmOpenDetail>).detail;
      setOpenSeq((s) => s + 1);
      if (kind === 'journal') {
        setJournalNoteId(id);
        onNavigate('journal');
      } else if (kind === 'thread') {
        setJournalThreadId(id);
        onNavigate('journal');
      } else if (kind === 'creature') {
        setLibraryKey(id);
        onNavigate('library');
      } else if (kind === 'encounter') {
        updateDm((d) => {
          const cid = activeCampaign(d)?.id;
          return cid ? openEncounter(d, cid, id) : d;
        });
        onNavigate('encounter');
      } else {
        setTableId(id);
        onNavigate('generators');
      }
    };
    window.addEventListener(DM_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(DM_OPEN_EVENT, onOpen);
  }, [onNavigate, updateDm]);

  // Number-key shortcuts, ignored while typing in a form field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[data-dm-lookup]')) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const item = visibleNav.find((n) => n.shortcut === e.key);
      if (item) {
        go(item.id);
        return;
      }
      // Per-page letters: not while a field, an editable area or a dialog has the keyboard.
      if ((e.target as HTMLElement).isContentEditable || e.repeat || document.querySelector('[aria-modal="true"]')) return;
      const cmd = dmCommandForKey(pageRef.current, e.key);
      if (cmd) {
        e.preventDefault();
        runCommand(cmd.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, runCommand, visibleNav]);

  const activeLabel = DM_NAV.find((n) => n.id === page)?.label ?? '';

  const navButton = (item: DmNavItem) => {
    const active = item.id === page;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        className={active ? navStyles.navItemActive : navStyles.navItem}
        onClick={() => go(item.id)}
        aria-current={active ? 'page' : undefined}
        aria-keyshortcuts={item.shortcut}
        title={`${item.label} (press ${item.shortcut})`}
        data-section={item.id}
      >
        <span className={navStyles.iconWrapper}>
          <Icon size={18} />
        </span>
        {isMobile ? <span className={navStyles.mobileLabelRow}>{item.label}</span> : <span>{item.label}</span>}
      </button>
    );
  };

  const playerButton = (
    <button type="button" className={navStyles.navItem} onClick={onOpenPlayer} data-section="my-characters">
      <span className={navStyles.iconWrapper}>
        <User size={18} />
      </span>
      {isMobile ? <span className={navStyles.mobileLabelRow}>My characters</span> : <span>My characters</span>}
    </button>
  );

  const campaignName = activeCampaign(dm.data)?.name;
  // The open campaign's name, so every DM page shows which campaign it is working on. It opens the Campaign page.
  const campaignChip = (
    <button
      type="button"
      className={styles.dmCampaignChip}
      onClick={() => go('campaign')}
      data-testid="dm-campaign-name"
      title={campaignName ? `Open campaign: ${campaignName}. Press to open the Campaign page and switch campaigns.` : 'No campaign is open. Press to open the Campaign page.'}
    >
      <span className={styles.dmCampaignChipLabel}>Campaign</span>
      <span className={styles.dmCampaignChipName}>{campaignName ?? 'None open'}</span>
    </button>
  );

  // The pages under the Prep, Run, Look up and Manage headings (Bastions only while its rule is on).
  const navGroups = DM_NAV_GROUPS.map((group) => {
    const items = group.pages.flatMap((id) => visibleNav.filter((n) => n.id === id));
    if (items.length === 0) return null;
    return (
      <div key={group.id} className={styles.dmNavGroup} role="group" aria-label={group.label} data-nav-group={group.id}>
        <div className={styles.dmNavHeading} aria-hidden="true">
          {group.label}
        </div>
        {items.map(navButton)}
        {group.id === 'manage' && playerButton}
      </div>
    );
  });
  return (
    <div className={`${appStyles.app} screen-only`} data-testid="dm-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <nav className={navStyles.sidebar} aria-label="Dungeon Master navigation">
        {!isMobile && (
          <div className={navStyles.appTitle}>
            <span className={navStyles.appTitleText}>
              ⚔ D&amp;D 5.5e <span className={styles.dmBadge}>DM</span>
            </span>
          </div>
        )}
        {!isMobile && campaignChip}
        {isMobile ? (
          <div className={navStyles.mobileScrollRow}>
            {navGroups}
          </div>
        ) : (
          <>
            {navGroups}
          </>
        )}      </nav>

      <div className={styles.mainColumn}>
      {isMobile && campaignChip}
      {dm.saveFailed && (
        <p className={styles.saveBanner} role="alert">
          This browser would not save your latest changes (storage may be full or blocked). Export your data now.
        </p>
      )}

      {!dm.saveFailed && (
        <DmBackupNudge hasCampaigns={dm.data.campaigns.length > 0} lastExportAt={lastExportAt} onOpenSettings={() => go('settings')} />
      )}
      {welcomeOpen && (
        <DmWelcomeCard
          onOpenCampaign={() => go('campaign')}
          onOpenSettings={() => go('settings')}
          onDismiss={() => {
            dismissDmWelcome();
            setWelcomeOpen(false);
          }}
        />
      )}
      <PageContainer pageKey={`dm-${page}`}>
        {page === 'campaign' && (
          <CampaignPage dm={dm} onNotify={notify} onOpenParty={() => onNavigate('party')} command={command} onCommandHandled={clearCommand} />
        )}
        {page === 'play' && <PlayPage dm={dm} onNotify={notify} onOpenJournal={openJournal} onOpenEncounter={() => onNavigate('encounter')} onOpenLibrary={openLibrary} onOpenCampaign={() => onNavigate('campaign')} onImportPack={() => runCommand('import-campaign-pack')} openRequest={playRequest} />}
        {page === 'party' && (
          <PartyPage dm={dm} onNotify={notify} onOpenCampaign={() => onNavigate('campaign')} />
        )}
        {page === 'encounter' && <EncounterPage dm={dm} onNotify={notify} onOpenCampaign={() => onNavigate('campaign')} onOpenPlay={() => onNavigate('play')} onOpenPartyXp={openPartyXp} onOpenTreasure={openTreasure} onOpenJournal={openJournal} command={command} onCommandHandled={clearCommand} />}
        {page === 'library' && <LibraryPage key={openSeq} dm={dm} onNotify={notify} onOpenEncounter={() => onNavigate('encounter')} initialKey={libraryKey} onOpenJournal={openJournal} />}
        {page === 'journal' && <JournalPage key={openSeq} dm={dm} onNotify={notify} onOpenCampaign={() => onNavigate('campaign')} initialNoteId={journalNoteId} initialThreadId={journalThreadId} command={command} onCommandHandled={clearCommand} />}
        {page === 'generators' && (
          <GeneratorsPage dm={dm} onNotify={notify} onOpenCampaign={() => onNavigate('campaign')} onOpenJournal={openJournal} onOpenLibrary={openLibrary} onOpenPrices={openPrices} command={command} onCommandHandled={clearCommand} initialTableId={tableId} tableOpenKey={openSeq} />
        )}
        {page === 'treasure' && <TreasurePage dm={dm} onNotify={notify} onOpenJournal={() => openJournal()} encounterCrs={treasureCrs} onRolled={treasureEncounterId ? () => { const eid = treasureEncounterId; const cid = activeCampaign(dm.data)?.id; if (cid) dm.update((d) => markAfterCombat(d, cid, eid, { treasureRolled: true }, Date.now())); } : undefined} />}
        {page === 'prices' && <PricesPage initialQuery={pricesQuery} onNotify={notify} />}
        {page === 'reference' && <ReferencePage dm={dm} onNotify={notify} />}
        {page === 'bastion' && <BastionPage dm={dm} onNotify={notify} onOpenCampaign={() => onNavigate('campaign')} />}
        {page === 'xp' && <XpPage dm={dm} onNotify={notify} initialEncounterId={xpEncounterId} initialSharers={xpSharers} />}
        {page === 'settings' && (
          <DmSettingsPage dm={dm} theme={theme} onThemeToggle={onThemeToggle} onTurnOff={onTurnOff} onNotify={notify} onExported={() => setLastExportAt(getDmLastExportAt())} />
        )}
      </PageContainer>
      </div>

      {lookupOpen && (
        <DmLookupOverlay
          dm={dm}
          onNotify={notify}
          onClose={() => setLookupOpen(false)}
          onOpenLibrary={openLibrary}
          onOpenEncounter={() => onNavigate('encounter')}
          onOpenInPlay={({ ref, placeId }) => {
            const cid = activeCampaign(dm.data)?.id;
            if (cid && placeId) {
              const title = activeCampaign(dm.data)?.journal.find((n) => n.id === placeId)?.title ?? 'a place';
              updateDm((d) => logEvent(setScene(d, cid, placeId, clockNow()), cid, 'scene', `Scene: ${title}`, clockNow()));
            }
            setPlayRequest(ref ? { ref, seq: (playRequest?.seq ?? 0) + 1 } : playRequest);
            setLookupOpen(false);
            onNavigate('play');
          }}
        />
      )}
      <Toast key={toast?.id ?? 0} message={toast?.text ?? null} duration={5000} />
      <AriaLiveAnnouncer message={activeLabel} />
      <UpdateBanner />
    </div>
  );
}
