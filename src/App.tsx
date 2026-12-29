import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Character } from './types/character';
import { newCharacterId, saveCharacter } from './storage/character-store';
import { addPlayerNote, canAddPlayerNote } from './logic/player-notes';
import { requestPersistentStorage } from './storage/persist-storage';
import { notifyCharacterDataChange } from './storage/character-manager';
import { getSnapshotStore } from './storage/snapshot-store';
import { startSnapshotController } from './storage/snapshot-service';
import { useCharacterManager } from './hooks/useCharacterManager';
import { RestoreLaunchHost } from './components/shared/RestoreLaunchHost';
import { CharacterManagementSheet } from './components/shared/CharacterManagementSheet';
import { CharacterNameHeader } from './components/shared/CharacterNameHeader';
import { useHashRoute } from './hooks/useHashRoute';
import { useScrollToAnchor } from './hooks/useScrollToAnchor';
import { useViewRoute } from './hooks/useViewRoute';
import { useDmRoute } from './hooks/useDmRoute';
import { DmShell } from './components/dm/DmShell';
import { DmDiceRoller } from './components/dm/DmDiceRoller';
import { formatDmHash, readDmMode, writeDmMode, DEFAULT_DM_PAGE } from './logic/dm-mode';
import { SharedCharacterViewer } from './components/shared/SharedCharacterViewer';
import { useConditionalRouteGuard } from './hooks/useConditionalRouteGuard';
import { usePortrait } from './hooks/usePortrait';
import { Navigation } from './components/layout/Navigation';
import { PageContainer } from './components/layout/PageContainer';
import { NAV_ITEMS } from './components/layout/navItems';
import { AriaLiveAnnouncer } from './components/shared/AriaLiveAnnouncer';
import { SWUpdateProvider } from './hooks/useSWUpdate';
import { UpdateBanner } from './components/shared/UpdateBanner';
import { InstallHintBanner } from './components/shared/InstallPromptControl';
import { CommandPaletteProvider } from './components/command-palette/CommandPaletteContext';
import { useCommandPaletteContext } from './components/command-palette/commandPaletteContextValue';
import { useCommandPalette } from './components/command-palette/useCommandPalette';
import { CommandPalette } from './components/command-palette/CommandPalette';
import { ShortcutsHelp } from './components/shared/ShortcutsHelp';
import { DM_SHORTCUT_GROUPS } from './config/shortcuts';
import { DM_ACTION_PREFIX, DM_COMMAND_EVENT } from './logic/dm-actions';
import { lazy } from 'react';
import { CharacterPage } from './components/pages/CharacterPage';
import { PageLoader } from './components/layout/PageLoader';
import {
  CombatSkeleton,
  InventorySkeleton,
  SpellsSkeleton,
  AdvancementSkeleton,
  SettingsSkeleton,
} from './components/skeletons';
import { PrintLayout } from './components/layout/PrintLayout';
import { getPrintPortrait } from './logic/print-prefs';
import { WelcomeScreen } from './components/creation/WelcomeScreen';
import { SheetReadyCard } from './components/shared/SheetReadyCard';
import { dismissSheetReady, isSheetReadyDismissed } from './logic/orientation';
import { RollDialog } from './components/shared/RollDialog';
import { RollLogContext } from './components/shared/rollLogContext';
import { BonusDiceContext } from './components/shared/bonusDiceContext';
import { HeroicInspirationContext, type HeroicInspirationApi } from './components/shared/heroicInspirationContext';
import { useBonusDiceState } from './hooks/useBonusDiceState';
import { useRollLogSink } from './hooks/useRollLogSink';
import { useTextSize } from './hooks/useTextSize';
import { VitalsBar } from './components/shell/VitalsBar';
import { HpSheet } from './components/shell/HpSheet';
import { ActionSheet } from './components/shell/ActionSheet';
import { HelpDialog } from './components/shell/HelpDialog';
import { DATA_BACKUP_ANCHOR } from './logic/data-backup';
import { ShellRestHost } from './components/shell/ShellRestHost';
import type { RestRequest } from './components/shell/ShellRestHost';
import { useUndoStack } from './hooks/useUndoStack';
import { useRollHistory } from './hooks/useRollHistory';
import { mirrorRoll } from './logic/event-log-mirrors';
import { clearEventLog } from './logic/event-log';
import type { RollEventPayload } from './types/character';
// Stage B9: the heavy pages are code-split with React.lazy and wrapped in a
// PageLoader (Suspense + a page-shaped skeleton fallback) at their render site.
// CharacterPage stays an eager import — it is the default/landing page, so
// lazy-loading it would only add a spinner on first paint. The named page
// exports are mapped to a default export for React.lazy.
const CombatPage = lazy(() =>
  import('./components/pages/CombatPage').then((m) => ({ default: m.CombatPage })),
);
const InventoryPage = lazy(() =>
  import('./components/pages/InventoryPage').then((m) => ({ default: m.InventoryPage })),
);
const SpellsPage = lazy(() =>
  import('./components/pages/SpellsPage').then((m) => ({ default: m.SpellsPage })),
);
const CompanionsPage = lazy(() =>
  import('./components/pages/CompanionsPage').then((m) => ({ default: m.CompanionsPage })),
);
const AdvancementPage = lazy(() =>
  import('./components/pages/AdvancementPage').then((m) => ({ default: m.AdvancementPage })),
);
const SettingsPage = lazy(() =>
  import('./components/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
import { hasSpellsPage } from './logic/granted-spells';
import { Toast } from './components/shared/Toast';
import type { ToastProps } from './components/shared/Toast';
import { SaveStatusBanner } from './components/shared/SaveStatusBanner';
import type { SaveState } from './components/shared/SaveStatusBanner';
import { describeUndoableChange } from './logic/undo-summary';
import { describeCounterChange } from './logic/counter-announcements';
import { useConcentrationAutoEnd } from './hooks/useConcentrationAutoEnd';
import { AssistantProvider } from './components/assistant/AssistantContext';
import { AssistantPanel } from './components/assistant/AssistantPanel';
import { useAssistantActions } from './components/assistant/useAssistantActions';
import type { AssistantRollSeed } from './components/assistant/useAssistantActions';
import { useAssistantDismissals } from './components/assistant/useAssistantDismissals';
import { AssistantCountAnnouncer } from './components/assistant/AssistantCountAnnouncer';
import { getSuggestions } from './logic/assistant/engine';
import { assistantOwedBreakdown, assistantTriggerCount } from './logic/assistant/counts';
import type { SuggestionContext } from './logic/assistant/types';
import { getLastBackupAt } from './storage/backup-reminder';
import { useNow } from './hooks/useNow';
import type { D20Mode } from './logic/dice';
import styles from './App.module.css';

const THEME_KEY = 'dnd-theme';

/**
 * Stage B6: registers the global Ctrl/⌘+K palette-open shortcut (a NEW binding
 * that does not conflict with Navigation's number-key handler) and mounts the
 * palette + the shortcuts overlay. Rendered inside the CommandPaletteProvider so
 * it can read the context. The shortcuts overlay is shown only when opened via
 * the palette footer or the Navigation Shortcuts affordance.
 */
function CommandPaletteHost() {
  useCommandPalette();
  const { shortcutsOpen, closeShortcuts, dmNavigate } = useCommandPaletteContext();
  return (
    <>
      <CommandPalette />
      {shortcutsOpen && (
        <ShortcutsHelp onClose={closeShortcuts} groups={dmNavigate ? DM_SHORTCUT_GROUPS : undefined} />
      )}
    </>
  );
}

function App() {
  // Stage B1: the multi-character manager owns the active character + list and
  // the loading status machine (loading/welcome/ready/error), layered on top of
  // the existing IndexedDB character-store. The active character replaces the
  // former single `state.character`; the status drives the same render branches.
  const {
    status,
    errorMessage,
    characters,
    activeId,
    activeCharacter,
    updateActiveCharacter,
    adoptCharacter,
    importCharacters,
    switchCharacter,
    duplicateCharacter,
    renameCharacter,
    deleteCharacter,
    retireCharacter,
    restoreCharacter,
    reload,
  } = useCharacterManager();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  // Applies the saved text-size class to <html> (player UX report O24).
  useTextSize();
  const { page, subTab, anchor, navSeq, navigate } = useHashRoute();
  useScrollToAnchor(anchor, navSeq, page, subTab);

  // Dungeon Master mode: an app-level setting on this device. While it is on,
  // the DM workspace is the primary area and the player sheet is reached from
  // its navigation (hash routes: #dm/<page> is DM, any player page is player).
  const [dmMode, setDmMode] = useState(readDmMode);
  const dmRoute = useDmRoute();
  const changeDmMode = useCallback(
    (on: boolean) => {
      writeDmMode(on);
      setDmMode(on);
      if (on) window.location.hash = formatDmHash(DEFAULT_DM_PAGE);
      else navigate('character');
    },
    [navigate],
  );

  // Stage B5: read-only GM "view" route. When the hash is `#view/<payload>`,
  // render ONLY the SharedCharacterViewer — no Navigation, WelcomeScreen, or
  // normal shell — and do so even when the local character DB is empty. Read
  // here (unconditionally, with the other hooks) so the early return below can
  // precede the welcome/ready/loading branches (mirrors the WFRP App's
  // useViewRoute precedence). The payload is UNTRUSTED and decoded/validated
  // inside the viewer; this only decides whether the viewer takes over.
  const viewPayload = useViewRoute();

  // Portrait object-URL lifecycle is owned at the shell, keyed by the active
  // character id so it survives sub-tab navigation (which mounts/unmounts the
  // Overview section). Called unconditionally with a stable call site; an empty
  // id (not yet ready) simply yields no portrait.
  const activeCharacterId = status === 'ready' && activeCharacter ? activeCharacter.id : '';
  const { portraitURL, uploadPortrait, removePortrait } =
    usePortrait(activeCharacterId);

  // Stage B1: the character management sheet open-state + its trigger refs (one
  // per switcher — the desktop sidebar button and the mobile name header — so
  // focus returns to whichever opened it). `creating` forces the welcome flow
  // from the sheet's "New character" action even when characters already exist.
  const [managerOpen, setManagerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const desktopTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  // Which switcher opened the sheet, so focus returns to it on close. Held in
  // state (not a ref) so the ref OBJECT can be passed to the sheet without
  // reading a ref's `.current` during render.
  const [activeTriggerRef, setActiveTriggerRef] = useState<
    React.RefObject<HTMLButtonElement | null>
  >(() => desktopTriggerRef);

  const openManager = useCallback((trigger: React.RefObject<HTMLButtonElement | null>) => {
    setActiveTriggerRef(trigger);
    setManagerOpen(true);
  }, []);

  // Apply + persist theme.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore persistence failure
    }
  }, [theme]);

  // Stage B3: once the manager settles (status 'ready' or 'welcome'), init the
  // isolated snapshot store and start the throttle/flush controller that writes
  // rolling auto-backups on the live change signal. Started once and torn down
  // on unmount. Isolated and non-fatal: a degraded snapshot store never throws
  // and never blocks a live save. Gated to run after the first settle so the
  // controller's `notifyCharacterDataChange` listener is live before any edit.
  const managerSettled = status === 'ready' || status === 'welcome';
  useEffect(() => {
    if (!managerSettled) return;
    let stopped = false;
    let controller: { stop(): void } | null = null;
    void (async () => {
      try {
        const store = getSnapshotStore();
        await store.init();
        if (stopped) return;
        controller = startSnapshotController(store);
      } catch (err) {
        console.warn('Auto-backup controller failed to start (non-fatal):', err);
      }
    })();
    return () => {
      stopped = true;
      controller?.stop();
    };
  }, [managerSettled]);

  // Route guard: if the active route points at a conditional tab the current
  // character can no longer see (e.g. #spells after switching to a non-caster
  // class or dropping below the subclass casting level), redirect to Character.
  // Extracted into a hook so the reactive invalidation (character changes while
  // the route stays active) is unit-testable in isolation (blueprint §6.4).
  useConditionalRouteGuard(
    status === 'ready' ? (activeCharacter ?? undefined) : undefined,
    page,
    navigate,
  );

  // UX report P2: the outcome of the latest save. A failed IndexedDB write
  // (storage full, private mode, locked DB) raises a persistent banner with a
  // one-tap export; a successful one shows a quiet Saved tick. The newest
  // save wins because each write stores the whole character.
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedTick, setSavedTick] = useState(0);
  const saveSeqRef = useRef(0);
  // The newest character handed to handleChange (or loaded), so a roll logged in the same event as an edit
  // is appended to the edited character instead of overwriting it (UX report P25).
  const latestCharacterRef = useRef<Character | null>(null);
  const editedCharacters = useRef(new WeakSet<Character>());

  const handleChange = useCallback(
    (next: Character) => {
      const seq = ++saveSeqRef.current;
      latestCharacterRef.current = next;
      editedCharacters.current.add(next);
      // Reflect the edit in the manager's in-memory active character + list
      // (name/level/updatedAt) immediately, then persist via the store. The
      // store is the single persistence layer; the manager tracks the index.
      updateActiveCharacter(next);
      void saveCharacter(next)
        .then(() => {
          // Stage B3: tell the snapshot controller a consistent save happened so
          // it can schedule a throttled rolling backup. Fire only after the
          // store write resolves so a snapshot never captures an unsaved edit.
          notifyCharacterDataChange();
          if (seq === saveSeqRef.current) {
            setSaveState('saved');
            setSavedTick((n) => n + 1);
          }
          // UX report P4: ask the browser to keep this storage (once per load).
          void requestPersistentStorage();
        })
        .catch((err) => {
          console.error('Failed to save character:', err);
          if (seq === saveSeqRef.current) setSaveState('failed');
        });
    },
    [updateActiveCharacter],
  );

  // Stage A5b: Concentration and rest results surface as a Toast. A fresh `id`
  // remounts the Toast so an identical message still shows again. UX report P9:
  // a toast can carry an Undo action (stable object held in state so the Toast's
  // effect does not restart on every render).
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    action?: ToastProps['action'];
  } | null>(null);
  // Pages call `onChange` and then `onNotify` in one handler (a cast, a rest).
  // When a plain message arrives in the same event as an Undo toast, keep the Undo
  // action and show the page's more descriptive text instead.
  const undoToastAtRef = useRef<{ at: number; action: ToastProps['action'] } | null>(null);
  const notify = useCallback((text: string, action?: ToastProps['action']) => {
    const now = Date.now();
    let kept = action;
    if (action) {
      undoToastAtRef.current = { at: now, action };
    } else if (undoToastAtRef.current && now - undoToastAtRef.current.at < 250) {
      kept = undoToastAtRef.current.action;
    }
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text, action: kept }));
  }, []);

  // Stage B7: the bounded undo stack of whole-character snapshots (cap 10) and
  // the edit wrapper that records the PRE-edit character before applying a
  // change. Page edit paths use `undoableChange`; the roll/undo paths below use
  // `handleChange` directly so a roll-log append or an undo revert is not itself
  // pushed onto the stack. The event log is DISPLAY/AUDIT ONLY — undo reverts via
  // the snapshot, never by replaying the log.
  const undoStack = useUndoStack(10);
  const readyCharacter = status === 'ready' ? activeCharacter : null;
  // Revert the most recent recorded edit (keyboard Ctrl/Cmd+Z, the shell Undo
  // button and the Undo toast action all land here). Goes through `handleChange`
  // so the revert itself is not pushed onto the stack.
  const performUndo = useCallback(() => {
    const snapshot = undoStack.undo();
    if (snapshot) {
      handleChange(snapshot);
      notify('Undone');
    }
  }, [undoStack, handleChange, notify]);

  // UX report P35: slot / resource / Hit Dice changes are announced through one shared
  // polite live region (their buttons only swap a label, which screen readers skip).
  const [counterAnnouncement, setCounterAnnouncement] = useState('');

  const undoableChange = useCallback(
    (next: Character) => {
      if (readyCharacter) {
        undoStack.push(readyCharacter);
        const counterText = describeCounterChange(readyCharacter, next);
        if (counterText) setCounterAnnouncement(counterText);
        // UX report P9: offer a one-tap Undo toast after Hit Point, spell slot,
        // resource, condition and rest changes (the easy phone mis-taps). Any
        // other edit dismisses a pending Undo toast, so its action can never
        // revert a newer, unrelated change.
        const summary = describeUndoableChange(readyCharacter, next);
        if (summary) {
          notify(summary, { label: 'Undo', onAction: performUndo });
        } else {
          setToast((prev) => (prev?.action ? null : prev));
        }
      }
      handleChange(next);
    },
    [readyCharacter, undoStack, handleChange, notify, performUndo],
  );

  // FEAT-007 (O27): quick note capture from Quick tools. Same caps and storage as the Notes card (logic/player-notes.ts).
  const addQuickNote = useCallback(
    (text: string): boolean => {
      if (!readyCharacter) return false;
      if (!canAddPlayerNote(readyCharacter)) {
        notify('You have the most notes this sheet keeps. Delete one to add another.');
        return false;
      }
      const next = addPlayerNote(readyCharacter, text, newCharacterId(), Date.now());
      if (next === readyCharacter) return false;
      undoableChange(next);
      notify('Note saved.');
      return true;
    },
    [readyCharacter, undoableChange, notify],
  );

  // Clear the undo stack whenever the active character changes, so an undo never
  // reverts one character with another's snapshot (mirrors the WFRP App).
  const activeIdRef = useRef(activeId);
  useEffect(() => {
    if (activeIdRef.current !== activeId) {
      activeIdRef.current = activeId;
      undoStack.clear();
    }
  }, [activeId, undoStack]);

  // Stage B7: roll dialog open-state. `null` = closed. Opened from the shell
  // Roll button; its result flows into `addRoll`.
  const [rollDialogOpen, setRollDialogOpen] = useState(false);
  // UX report P5, P14, P26: the shell sheets behind the vitals bar. The HP sheet is the quick Damage / Heal / Temp HP
  // form; the action sheet holds Roll a check, Roll history, rests, Undo and Redeem. A rest request (from the sheet or
  // the command palette) mounts the same rest dialogs the Overview Rest card uses.
  const [hpSheetOpen, setHpSheetOpen] = useState(false);
  const [actionSheet, setActionSheet] = useState<{ startOnHistory: boolean; startOnChecks?: boolean; startOnNote?: boolean } | null>(null);
  const [restRequest, setRestRequest] = useState<{ kind: RestRequest; id: number } | null>(null);

  // Append a resolved roll to the active character's event log via the single
  // roll-log path (mirrorRoll → appendEvent), persisting through handleChange.
  const addRoll = useCallback(
    (payload: RollEventPayload) => {
      if (!readyCharacter) return;
      handleChange(mirrorRoll(readyCharacter, payload));
      setRollDialogOpen(false);
    },
    [readyCharacter, handleChange],
  );

  // UX report P25: every roll made through a roll prompt (attack, save, death save, concentration, initiative)
  // is recorded through the same mirrorRoll path as the shell roller. A prompt resolves and then applies its
  // own edit in the same event, so the append is deferred one microtask and built on the newest character.
  // Re-seed the ref from a character the manager set itself (a switch, a rename, a restore). One that came from
  // handleChange is already in the ref, or superseded by a newer edit.
  useEffect(() => {
    if (readyCharacter && !editedCharacters.current.has(readyCharacter)) latestCharacterRef.current = readyCharacter;
  }, [readyCharacter]);
  const getLatestCharacter = useCallback(() => latestCharacterRef.current, []);
  const rollLogSink = useRollLogSink(getLatestCharacter, handleChange);
  // Bonus dice added by hand for the next d20 roll (improvement program A2): in memory, cleared when another character opens.
  const { reset: resetBonusDice, ...bonusDiceApi } = useBonusDiceState();
  const bonusDiceOwnerId = readyCharacter?.id;
  useEffect(() => {
    resetBonusDice();
  }, [bonusDiceOwnerId, resetBonusDice]);
  // Heroic Inspiration as the roller sees it (improvement program A1): spending clears the flag, Undo sets it again.
  const heroicHeld = readyCharacter?.heroicInspiration === true;
  const heroicApi = useMemo<HeroicInspirationApi>(() => {
    const setFlag = (value: boolean) => {
      const latest = getLatestCharacter();
      if (latest) handleChange({ ...latest, heroicInspiration: value });
    };
    return { held: heroicHeld, spend: () => setFlag(false), restore: () => setFlag(true) };
  }, [heroicHeld, getLatestCharacter, handleChange]);

  const clearRollHistory = useCallback(() => {
    if (readyCharacter) {
      handleChange(clearEventLog(readyCharacter));
    }
  }, [readyCharacter, handleChange]);

  const { history: rollHistory } = useRollHistory(
    readyCharacter ?? undefined,
    clearRollHistory,
  );

  // Stage B8: Character Assistant. The deterministic engine is PURE — the shell
  // reads lastBackupAt + now ONCE here and threads them into SuggestionContext
  // so the engine performs no storage read / Date.now() at eval time.
  //
  // A seeded roll opens the SAME B7 RollDialog, carrying only the serializable
  // seed (label/dc/initialMode); the Exhaustion level is read off the active
  // character when the dialog mounts (as the shell Roll button does). Resolved
  // rolls flow into the same addRoll → event-log path. The dispatcher never
  // mutates character state — it only navigates / seeds a roll / runs the B3
  // export.
  const [assistantRollSeed, setAssistantRollSeed] = useState<AssistantRollSeed | null>(null);
  const [assistantNow, refreshAssistantNow] = useNow();
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => getLastBackupAt());

  const openAssistantRoll = useCallback((seed: AssistantRollSeed) => {
    setAssistantRollSeed(seed);
  }, []);

  // After a one-tap file backup, refresh the stale-nudge inputs so it clears.
  const handleFileBackedUp = useCallback(() => {
    setLastBackupAt(getLastBackupAt());
    refreshAssistantNow();
  }, [refreshAssistantNow]);

  const dispatchAssistantAction = useAssistantActions({
    navigate: (p, subTab, anchor) => navigate(p, subTab ?? undefined, anchor ?? undefined),
    openRoll: openAssistantRoll,
    onFileBackedUp: handleFileBackedUp,
  });

  // The engine's raw output for the active character. inCombat is read from the
  // single source of truth (character.combat?.inCombat).
  const rawSuggestions = useMemo(() => {
    const context: SuggestionContext = {
      inCombat: readyCharacter?.combat?.inCombat ?? false,
      lastBackupAt,
      now: assistantNow,
    };
    return getSuggestions(readyCharacter ?? undefined, context);
  }, [readyCharacter, lastBackupAt, assistantNow]);

  // Per-character dismiss/snooze (AS-03): prune only runs for a READY character,
  // and only touches that character's record.
  const {
    visible: visibleAssistantSuggestions,
    dismiss: dismissSuggestion,
    snooze: snoozeSuggestion,
  } = useAssistantDismissals(readyCharacter?.id ?? null, rawSuggestions, assistantNow);
  // The trigger count leaves out info notes and backup advice; the owed figure is the required plus recommended
  // completeness items that are not snoozed (Q5 of the nudge audit).
  const assistantCount = assistantTriggerCount(visibleAssistantSuggestions);
  const assistantOwed = assistantOwedBreakdown(visibleAssistantSuggestions);

  // A character produced by the WelcomeScreen (wizard / random / skip): adopt
  // it (persist + make active via the manager), close the management sheet if
  // it drove this creation, and route to the Character tab so the new sheet is
  // shown from the top. Creating from the sheet never blows away existing
  // characters — the store is keyed by id and adopt only adds.
  const [sheetReadyOpen, setSheetReadyOpen] = useState(false);
  // The Start here (Help) sheet: opened from Settings, Search, Quick tools and the Welcome screen.
  const [helpOpen, setHelpOpen] = useState(false);
  const handleCharacterReady = useCallback(
    (next: Character) => {
      // The one-time orientation card shows after the first creation on this device until it is dismissed.
      if (!isSheetReadyDismissed()) setSheetReadyOpen(true);
      void adoptCharacter(next).catch((err) => {
        console.error('Failed to save character:', err);
      });
      setCreating(false);
      setManagerOpen(false);
      navigate('character');
    },
    [adoptCharacter, navigate],
  );

  useConcentrationAutoEnd(
    status === 'ready' ? (activeCharacter ?? undefined) : undefined,
    handleChange,
    notify,
  );

  // Stage B7: global Ctrl/⌘+Z → undo the last field edit. Skips when focus is in
  // a text input/textarea/contenteditable so it never clobbers native text undo.
  // Reverts via the recorded PRE-edit snapshot through `handleChange` (not
  // `undoableChange`, so the revert itself is not pushed). Mirrors the WFRP App's
  // keydown wiring. Undo-only: the undo stack stores whole-character snapshots of
  // the PRE-edit state, which cannot reconstruct a post-edit "redo" target, so
  // the Shift+Z redo keybind is intentionally not wired (the task permits
  // undo-only; the stack's redo capability is still unit-pinned by the golden).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        target?.isContentEditable === true
      ) {
        return;
      }
      e.preventDefault();
      performUndo();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [performUndo]);

  const toggleTheme = useCallback(
    () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    [],
  );

  // Stage B9: mount the print-only sheet ONLY while the browser is in its print
  // flow. The sheet must be in the DOM when the browser snapshots the page, so
  // the `beforeprint` handler commits `printing=true` SYNCHRONOUSLY via
  // flushSync — a plain setState here is batched/asynchronous and would not
  // flush before `window.print()` (triggered from Settings) captures the page,
  // printing a blank sheet. `beforeprint` fires synchronously before the print
  // view is produced, so the flushSync commit lands the PrintLayout in the DOM
  // in time; `afterprint` unmounts it. Keeping it out of the DOM the rest of the
  // time means the live a11y tree and on-screen queries never see a second copy
  // of every section.
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const onBefore = () => flushSync(() => setPrinting(true));
    const onAfter = () => setPrinting(false);
    window.addEventListener('beforeprint', onBefore);
    window.addEventListener('afterprint', onAfter);
    return () => {
      window.removeEventListener('beforeprint', onBefore);
      window.removeEventListener('afterprint', onAfter);
    };
  }, []);

  // Open the one smart DM-code box (UX report P10): it sits at the top of Inventory, and Inventory opens it when it sees this request.
  const [redeemRequest, setRedeemRequest] = useState<number | null>(null);
  const openRedeemCode = useCallback(() => {
    navigate('inventory');
    setRedeemRequest(Date.now());
  }, [navigate]);
  const clearRedeemRequest = useCallback(() => setRedeemRequest(null), []);

  // Stage B6: dispatch target for the command palette's "action" entries. Each
  // key maps to an existing shell handler/navigation path (no new behaviour).
  const runAction = useCallback(
    (action: string) => {
      switch (action) {
        case 'toggle-theme':
          toggleTheme();
          break;
        case 'manage-characters':
          openManager(desktopTriggerRef);
          break;
        case 'open-settings':
          navigate('settings');
          break;
        case 'open-help':
          setHelpOpen(true);
          break;
        // Player actions on the active character (UX report P9, P10, P14, P25): the same handlers as the action sheet.
        case 'short-rest':
        case 'long-rest':
          if (readyCharacter) setRestRequest({ kind: action === 'short-rest' ? 'short' : 'long', id: Date.now() });
          break;
        case 'undo':
          if (undoStack.canUndo) performUndo();
          else notify('Nothing to undo.');
          break;
        case 'redeem-code':
          openRedeemCode();
          break;
        case 'roll-check':
          if (readyCharacter) setActionSheet({ startOnHistory: false, startOnChecks: true });
          break;
        case 'add-note':
          if (readyCharacter) setActionSheet({ startOnHistory: false, startOnNote: true });
          break;
        case 'roll-history':
          if (readyCharacter) setActionSheet({ startOnHistory: true });
          break;
        // The Companions nav item is hidden until the character has one; this is the palette's way in.
        case 'add-companion':
          if (readyCharacter) navigate('companions', 'creatures');
          break;
        default:
          // A Dungeon Master command from the palette: the DM shell listens for this event and runs it.
          if (action.startsWith(DM_ACTION_PREFIX)) {
            window.dispatchEvent(new CustomEvent(DM_COMMAND_EVENT, { detail: action.slice(DM_ACTION_PREFIX.length) }));
          }
          break;
      }
    },
    [toggleTheme, openManager, navigate, readyCharacter, undoStack, performUndo, notify, openRedeemCode],
  );

  const activeLabel = NAV_ITEMS.find((i) => i.id === page)?.label ?? '';

  // The welcome/creation flow runs on first run (no characters) OR when the
  // management sheet's "New character" action is invoked while characters exist.
  const showWelcome = status === 'welcome' || creating;
  const character = status === 'ready' ? activeCharacter : null;

  // Stage B5: the view-route early return. Placed AFTER every hook call (Rules
  // of Hooks) but BEFORE the normal shell so a `#view/…` link renders only the
  // read-only viewer, independent of the manager status — it works with an
  // empty DB and shows no Navigation/WelcomeScreen/management sheet.
  if (viewPayload !== null) {
    return <SharedCharacterViewer encoded={viewPayload} />;
  }

  // Dungeon Master workspace: replaces the whole player shell (it needs no
  // character, so it also works on a device with none).
  if (dmMode && dmRoute.area === 'dm') {
    return (
      <SWUpdateProvider>
        {/* The palette, shortcuts overlay and dice roller are the player shell's own
            components. DM mode has no Assistant (no AssistantProvider). */}
        <CommandPaletteProvider
          navigate={(p) => navigate(p)}
          runAction={runAction}
          dmNavigate={(p) => {
            window.location.hash = formatDmHash(p);
          }}
        >
          <DmShell
            page={dmRoute.page}
            onNavigate={(p) => {
              window.location.hash = formatDmHash(p);
            }}
            onOpenPlayer={() => navigate('character')}
            onTurnOff={() => changeDmMode(false)}
            theme={theme}
            onThemeToggle={toggleTheme}
          />
          <DmDiceRoller />
          <CommandPaletteHost />
          {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
        </CommandPaletteProvider>
      </SWUpdateProvider>
    );
  }

  return (
    <SWUpdateProvider>
      <CommandPaletteProvider
        character={character ?? undefined}
        navigate={(p) => navigate(p)}
        runAction={runAction}
      >
        <AssistantProvider>
        <RollLogContext.Provider value={rollLogSink}>
        <BonusDiceContext.Provider value={bonusDiceApi}>
        <HeroicInspirationContext.Provider value={heroicApi}>
        <div className={`${styles.app} screen-only`}>
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>

          <Navigation
            activePage={page}
            onPageChange={navigate}
            character={character ?? undefined}
            onOpenCharacterManager={() => openManager(desktopTriggerRef)}
            characterManagerTriggerRef={desktopTriggerRef}
            assistantCount={assistantCount}
            assistantOwedBreakdown={assistantOwed}
            onOpenDungeonMaster={dmMode ? () => { window.location.hash = formatDmHash(DEFAULT_DM_PAGE); } : undefined}
          />

          <PageContainer
            pageKey={page}
            header={
              status === 'ready' && !showWelcome && character ? (
                <VitalsBar
                  character={character}
                  onOpenHp={() => setHpSheetOpen(true)}
                  onOpenActions={() => setActionSheet({ startOnHistory: false })}
                  onChange={undoableChange}
                />
              ) : undefined
            }
          >
            {/* Mobile active-character header + switcher (desktop hosts it in the
                sidebar). Shown only when a character is active and not mid-creation. */}
            {character && !showWelcome && (
              <CharacterNameHeader
                ref={mobileTriggerRef}
                characterName={character.name}
                onOpen={() => openManager(mobileTriggerRef)}
              />
            )}

            {status === 'loading' && <p className={styles.status}>Loading…</p>}
            {status === 'error' && (
              <p className={styles.status} role="alert">
                {errorMessage}
              </p>
            )}
            {showWelcome && (
              <WelcomeScreen
                onCharacterReady={handleCharacterReady}
                // Only offer an abort path when creation was launched from the
                // management sheet over an existing active character (`creating`).
                // On true first run (status:'welcome', empty store) there is nothing
                // to return to, so no Cancel is shown. Cancelling clears `creating`,
                // restoring the status:'ready' view of the active character.
                onCancel={creating ? () => setCreating(false) : undefined}
                onDungeonMaster={creating ? undefined : () => changeDmMode(true)}
                // Import from a file is offered on first launch and when adding a character over existing ones.
                onImport={importCharacters}
                onRestored={() => {
                  setCreating(false);
                  void reload();
                }}
                onOpenImported={(id) => {
                  void switchCharacter(id);
                  setCreating(false);
                  setManagerOpen(false);
                  navigate('character');
                }}
                onOpenHelp={() => setHelpOpen(true)}
              />
            )}
            {status === 'ready' && !showWelcome && character && (
              <>
                {page === 'character' && sheetReadyOpen && (
                  <SheetReadyCard
                    onDismiss={() => {
                      dismissSheetReady();
                      setSheetReadyOpen(false);
                    }}
                  />
                )}
                {page === 'character' && (
                  <CharacterPage
                    character={character}
                    onChange={undoableChange}
                    subTab={subTab}
                    onSubTabChange={(tab) => navigate('character', tab)}
                    portraitURL={portraitURL}
                    onPortraitUpload={uploadPortrait}
                    onPortraitRemove={removePortrait}
                    onNotify={notify}
                    assistantOwed={assistantOwed}
                  />
                )}
                {page === 'combat' && (
                  <PageLoader skeleton={<CombatSkeleton />}>
                    <CombatPage character={character} onChange={undoableChange} onNotify={notify} vitalsInShell />
                  </PageLoader>
                )}
                {page === 'inventory' && (
                  <PageLoader skeleton={<InventorySkeleton />}>
                    <InventoryPage
                      character={character}
                      onChange={undoableChange}
                      redeemRequest={redeemRequest}
                      onRedeemHandled={clearRedeemRequest}
                    />
                  </PageLoader>
                )}
                {/* Belt-and-braces with the route guard: only render Spells for a
                    spellcaster or a species/feat spell user (the guard rewrites the hash, this gates the view). */}
                {page === 'spells' && hasSpellsPage(character) && (
                  <PageLoader skeleton={<SpellsSkeleton />}>
                    <SpellsPage
                      character={character}
                      onChange={undoableChange}
                      onNotify={notify}
                      subTab={subTab}
                      onSubTabChange={(tab) => navigate('spells', tab)}
                    />
                  </PageLoader>
                )}
                {page === 'companions' && (
                  <PageLoader>
                    <CompanionsPage
                      character={character}
                      onChange={undoableChange}
                      subTab={subTab}
                      onSubTabChange={(tab) => navigate('companions', tab)}
                    />
                  </PageLoader>
                )}
                {page === 'advancement' && (
                  <PageLoader skeleton={<AdvancementSkeleton />}>
                    <AdvancementPage character={character} onChange={undoableChange} onNotify={notify} />
                  </PageLoader>
                )}
                {page === 'settings' && (
                  <PageLoader skeleton={<SettingsSkeleton />}>
                    <SettingsPage
                      theme={theme}
                      onThemeToggle={toggleTheme}
                      character={character}
                      onChange={handleChange}
                      onImport={importCharacters}
                      onOpenCharacter={(id) => {
                        void switchCharacter(id);
                        navigate('character');
                      }}
                      onRestored={() => void reload()}
                      dmMode={dmMode}
                      onDmModeChange={changeDmMode}
                      onShowWelcomeTips={() => setSheetReadyOpen(true)}
                      onOpenHelp={() => setHelpOpen(true)}
                    />
                  </PageLoader>
                )}
              </>
            )}
          </PageContainer>

          {/* Stage B1: the multi-character management sheet. Mounted whenever the
              app is past loading so it can open from either switcher. */}
          <CharacterManagementSheet
            isOpen={managerOpen}
            onClose={() => setManagerOpen(false)}
            characters={characters}
            activeId={activeId}
            onSwitchCharacter={(id) => {
              void switchCharacter(id);
              navigate('character');
            }}
            onCreateCharacter={() => {
              // Route through the WelcomeScreen creation flow; closing the sheet
              // and flipping `creating` shows it without touching existing
              // characters (adopt only adds on completion).
              setManagerOpen(false);
              setCreating(true);
            }}
            onRenameCharacter={(id, name) => void renameCharacter(id, name)}
            onDuplicateCharacter={(id) => void duplicateCharacter(id)}
            onDeleteCharacter={(id) => {
              const deletedName = characters.find((c) => c.id === id)?.name || 'Character';
              // C4: the character can be brought back for a few seconds; its portraits are purged after about 10 s.
              void deleteCharacter(id).then((undo) => {
                if (undo) notify('Deleted ' + deletedName + '.', { label: 'Undo', onAction: () => void undo() });
              });
            }}
            onRetireCharacter={(id) => void retireCharacter(id)}
            onRestoreCharacter={(id) => void restoreCharacter(id)}
            triggerRef={activeTriggerRef}
          />

          {/* Stage B3: restore-on-launch host. Mounted once the manager has settled
              and we are not mid-creation, so its run-once discrepancy check can
              prompt (ONLY on a genuine discrepancy) and refresh the manager after a
              confirmed restore. It renders nothing unless a prompt is due. */}
          {managerSettled && !showWelcome && (
            <RestoreLaunchHost onRestored={() => void reload()} />
          )}

          {/* The shell sheets behind the vitals bar (UX report P5, P14, P25, P26). The floating Roll button and
              the floating Roll History dock are gone: Roll a check, Roll history, rests, Undo and Redeem live
              in the one action sheet, and the HP sheet is the quick Damage / Heal / Temp HP form. The Roll a
              check dialog is the Stage B7 RollDialog (adv/dis, optional DC, manual dice, crit/fumble); resolved
              rolls flow into addRoll, the per-character event log. */}
          {status === 'ready' && !showWelcome && character && (
            <>
              {hpSheetOpen && (
                <HpSheet
                  character={character}
                  onChange={undoableChange}
                  onNotify={notify}
                  onClose={() => setHpSheetOpen(false)}
                  onOpenCombat={() => {
                    setHpSheetOpen(false);
                    navigate('combat');
                  }}
                />
              )}
              {actionSheet && (
                <ActionSheet
                  character={character}
                  history={rollHistory}
                  onClearHistory={clearRollHistory}
                  canUndo={undoStack.canUndo}
                  onUndo={performUndo}
                  onRollCheck={() => setRollDialogOpen(true)}
                  onRest={(kind) => setRestRequest({ kind, id: Date.now() })}
                  onRedeem={openRedeemCode}
                  onAddNote={addQuickNote}
                  onOpenDataBackup={() => navigate('settings', undefined, DATA_BACKUP_ANCHOR)}
                  onAddCompanion={() => navigate('companions', 'creatures')}
                  onOpenHelp={() => setHelpOpen(true)}
                  startOnHistory={actionSheet.startOnHistory}
                  startOnChecks={actionSheet.startOnChecks}
                  startOnNote={actionSheet.startOnNote}
                  onClose={() => setActionSheet(null)}
                />
              )}
              {restRequest && (
                <ShellRestHost
                  key={restRequest.id}
                  character={character}
                  request={restRequest.kind}
                  onChange={undoableChange}
                  onNotify={notify}
                  onClose={() => setRestRequest(null)}
                />
              )}
              {rollDialogOpen && (
                <RollDialog
                  label="d20 Roll"
                  exhaustionLevel={character.exhaustionLevel ?? 0}
                  hint="Pick Advantage/Disadvantage and an optional DC, then roll."
                  onRoll={addRoll}
                  onClose={() => setRollDialogOpen(false)}
                />
              )}
            </>
          )}
          <Toast
            key={toast?.id ?? 0}
            message={toast?.text ?? null}
            duration={toast?.action ? 6000 : 5000}
            action={toast?.action}
          />
          <SaveStatusBanner state={saveState} character={readyCharacter} savedTick={savedTick} />

          {/* Announces the active page label to assistive tech on route change. */}
          <AriaLiveAnnouncer message={activeLabel} />
          <AriaLiveAnnouncer message={counterAnnouncement} />
          <AssistantCountAnnouncer count={assistantCount} owed={assistantOwed.total} />

          {/* Stage B4: PWA update + install affordances. The UpdateBanner reflects
              the single SWUpdateProvider handle (shown only when an update is
              waiting); the InstallHintBanner is a one-time, dismissible install
              hint. Both read context from the surrounding SWUpdateProvider. */}
          <UpdateBanner />
          {/* Not shown while a character is open (audit I-15): the Settings page keeps the Install App button. */}
          {!readyCharacter && <InstallHintBanner />}

          {/* Stage B6: command palette (Ctrl/⌘+K) + keyboard-shortcuts overlay.
              Mounted inside the provider so the palette dispatches through the same
              navigation path the nav uses. */}
          <CommandPaletteHost />

          {/* Stage B8: the dismissible Character Assistant drawer/sheet. The
              badge-bearing trigger lives in Navigation; this is the panel it
              opens. Suggestions route through the dispatcher to the existing
              navigate / B7 RollDialog / B3 backup flows — never a direct
              character mutation. */}
          {status === 'ready' && !showWelcome && character && (
            <AssistantPanel
              suggestions={visibleAssistantSuggestions}
              onAction={dispatchAssistantAction}
              onDismiss={dismissSuggestion}
              onSnooze={snoozeSuggestion}
            />
          )}

          {/* A suggestion's seeded roll opens the same B7 RollDialog; the player
              still rolls and logs it (resolved rolls flow into addRoll, the one
              event-log path). Exhaustion is read off the active character. */}
          {status === 'ready' && !showWelcome && character && assistantRollSeed && (
            <RollDialog
              label={assistantRollSeed.label}
              exhaustionLevel={character.exhaustionLevel ?? 0}
              dc={assistantRollSeed.dc}
              initialMode={assistantRollSeed.initialMode as D20Mode | undefined}
              hint="Seeded from a To do item."
              onRoll={(payload) => {
                addRoll(payload);
                setAssistantRollSeed(null);
              }}
              onClose={() => setAssistantRollSeed(null)}
            />
          )}
        </div>

        {/* Stage B9: the print-only character sheet. Mounted as a sibling of the
            `.screen-only` shell and shown only for print by the `.print-only`
            rule under `@media print`. It is mounted only while the browser is in
            its print flow (`printing`, flipped SYNCHRONOUSLY by the flushSync
            `beforeprint` handler above), so it is already committed to the DOM
            when `window.print()` (triggered from Settings) captures the page and
            is never snapshotted blank. Bound to the active character.
            aria-hidden: the print sheet is a visual duplicate of the live sheet
            for printing only, so it stays out of the a11y tree. */}
        {printing && status === 'ready' && !showWelcome && character && (
          <div className="print-only" aria-hidden="true">
            <PrintLayout character={character} portraitUrl={getPrintPortrait() && portraitURL ? portraitURL : undefined} />
          </div>
        )}
        {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} onShowWelcomeTips={() => setSheetReadyOpen(true)} />}
        </HeroicInspirationContext.Provider>
        </BonusDiceContext.Provider>
        </RollLogContext.Provider>
        </AssistantProvider>
      </CommandPaletteProvider>
    </SWUpdateProvider>
  );
}

export default App;
