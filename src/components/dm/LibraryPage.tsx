import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { DmCustomMonster, DmNote } from '../../types/dm';
import { DIFFICULTIES, DIFFICULTY_LABELS, type EncounterDifficulty } from '../../data/xp-tables';
import type { DmApi, OpenJournal } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import {
  blankCustomMonster,
  customFromLibrary,
  deleteCustomMonster,
  libraryCombatants,
  libraryMonsters,
  notAddableMessage,
  restoreCustomMonster,
  saveCustomMonster,
  typeOf,
  type LibraryMonster,
  type LibraryOrigin,
} from '../../logic/dm-library';
import { encounterSummary, remainingXp } from '../../logic/dm-encounter-summary';
import { filterNpcNotes, npcNotes } from '../../logic/dm-journal';
import { loadRecentCreatures, recordRecentCreature } from '../../logic/dm-recent-creatures';
import { addCombatants, createEncounter, openEncounter, parseCopyCount, saveEncounter, MAX_COMBATANTS } from '../../logic/dm-encounter';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { clockNow } from '../../logic/dm-mode';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { Toast } from '../shared/Toast';
import { useUndoToast } from '../../hooks/useUndoToast';
import { useNoteDelete } from './useNoteDelete';
import { CalculatedValue } from '../shared/CalculatedValue';
import { MonsterStatBlock } from './MonsterStatBlock';
import { MonsterEditorDialog } from './MonsterEditorDialog';
import { HabitatFilter, MonsterFilterBar, RecentCreatures, useMonsterFilter } from './MonsterFilterBar';
import { formatNumber } from '../../logic/dm-format';
import styles from './dm.module.css';
import lib from './library.module.css';

interface LibraryPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenEncounter: () => void;
  /** A Library key to open selected, handed over by the page that linked here. */
  initialKey?: string;
  /** Opens a journal note (used by the saved NPC rows). */
  onOpenJournal?: OpenJournal;
}

/** The Source select value that lists the NPCs saved in the active campaign's journal instead of creatures. */
const SAVED_NPCS = 'npc-note';

const ORIGIN_LABEL: Record<LibraryOrigin, string> = {
  npc: 'Monster Manual NPCs',
  creature: 'Creatures',
  'monster-manual': 'Monster Manual (2024)',
  custom: 'My monsters',
};

/** One line on the target encounter: combatant count, XP (with its breakdown), difficulty fit, and a link to open it. */
function EncounterSummaryLine({
  summary,
  name,
  combatants,
  onOpen,
}: {
  summary: ReturnType<typeof encounterSummary>;
  name: string;
  combatants: number;
  onOpen: () => void;
}) {
  return (
    <p className={styles.muted} style={{ marginTop: 8 }} data-testid="library-encounter-summary">
      {name}: {combatants} {combatants === 1 ? 'combatant' : 'combatants'} ·{' '}
      <CalculatedValue label="Encounter XP" breakdown={summary.xpBreakdown}>
        {formatNumber(summary.xp)} XP
      </CalculatedValue>{' '}
      · {summary.fit}{' '}
      <button type="button" className={styles.btn} onClick={onOpen}>
        Open encounter
      </button>
    </p>
  );
}

/** Search the creatures, read a stat block, copy one into your own monsters, or send it into an encounter. */
export function LibraryPage({ dm, onNotify, onOpenEncounter, initialKey, onOpenJournal }: LibraryPageProps) {
  const campaign = activeCampaign(dm.data);
  const [origin, setOrigin] = useState<LibraryOrigin | typeof SAVED_NPCS | ''>('');
  const [budgetFit, setBudgetFit] = useState<EncounterDifficulty | ''>('');
  const [selectedKey, setSelectedKey] = useState<string | null>(initialKey ?? null);
  const [editing, setEditing] = useState<{ monster: DmCustomMonster; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<LibraryMonster | null>(null);
  const undoToast = useUndoToast();
  const [encounterId, setEncounterId] = useState('');
  const [qty, setQty] = useState('1');
  const [group, setGroup] = useState(true);
  // After a saved NPC is deleted, focus goes to this row's Delete button, or to the fallback when no row is left.
  const focusAfterDelete = useRef<{ id: string | null } | null>(null);
  const sourceRef = useRef<HTMLSelectElement>(null);
  const emptyNpcRef = useRef<HTMLDivElement>(null);
  const [recentKeys, setRecentKeys] = useState<string[]>(loadRecentCreatures);
  const statRef = useRef<HTMLDivElement>(null);
  const isNarrow = useMediaQuery('(max-width: 767px)');

  const all = useMemo(() => libraryMonsters(dm.data), [dm.data]);
  const openEncounters = (campaign?.encounters ?? []).filter((e) => e.status !== 'ended');
  const chosenEncounter =
    openEncounters.find((e) => e.id === encounterId) ??
    openEncounters.find((e) => e.id === campaign?.activeEncounterId) ??
    openEncounters[0];
  // DMG 2024 ch.4 "XP Budget per Character": the XP still unspent against the chosen difficulty limits which creatures fit.
  const remaining = campaign && chosenEncounter && budgetFit ? remainingXp(campaign, chosenEncounter, budgetFit) : null;
  const filter = useMonsterFilter(all, origin && origin !== SAVED_NPCS ? origin : undefined, remaining ? remaining.total : null);
  const savedNpcs = campaign ? filterNpcNotes(npcNotes(campaign), filter.query) : [];
  const showSavedNpcs = (origin === '' || origin === SAVED_NPCS) && savedNpcs.length > 0;
  const showNoSavedNpcs = origin === SAVED_NPCS && savedNpcs.length === 0;
  // Deleting a saved NPC is the journal's own delete (same confirmation wording, links and Undo).
  const npcDelete = useNoteDelete({
    dm,
    campaignId: campaign?.id ?? '',
    journal: campaign?.journal ?? [],
    title: 'Delete saved NPC',
    extraMessage:
      'The note is removed from the journal. Combatants already in encounters keep their name and stat block but lose the link to the note; Undo brings the link back.',
    onDeleted: (removed: DmNote) => {
      const at = savedNpcs.findIndex((n) => n.id === removed.id);
      const next = savedNpcs[at + 1] ?? savedNpcs[at - 1];
      focusAfterDelete.current = { id: next ? next.id : null };
    },
  });
  useEffect(() => {
    const want = focusAfterDelete.current;
    if (!want) return;
    focusAfterDelete.current = null;
    const row = want.id ? document.querySelector<HTMLElement>(`[data-npc-delete="${want.id}"]`) : null;
    (row ?? emptyNpcRef.current ?? sourceRef.current)?.focus();
  }, [dm.data]);
  const shown = filter.matches;
  const selected = all.find((m) => m.key === selectedKey) ?? null;
  const recent = recentKeys.flatMap((k) => all.find((m) => m.key === k) ?? []);

  // On a narrow screen the stat block sits below the list, so bring it into view when a creature is picked.
  useEffect(() => {
    if (selectedKey && isNarrow) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      statRef.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    }
    // Only a new selection scrolls, not a change of screen width.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const count = parseCopyCount(qty);

  const edit = (m: LibraryMonster) => {
    const found = dm.data.customMonsters.find((c) => c.id === m.customId);
    if (found) setEditing({ monster: found, isNew: false });
  };

  const copy = (m: LibraryMonster) => {
    const made = customFromLibrary(m, crypto.randomUUID(), clockNow());
    setEditing({ monster: made, isNew: true });
  };

  const addToEncounter = (m: LibraryMonster) => {
    if (!campaign || !chosenEncounter) return;
    const list = libraryCombatants(m, count, group, () => crypto.randomUUID());
    if (!list) {
      onNotify(notAddableMessage(m.name));
      return;
    }
    setRecentKeys(recordRecentCreature(m.key));
    const next = addCombatants(chosenEncounter, list, dm.data.customMonsters);
    const now = clockNow();
    dm.update((d) => saveEncounter(d, campaign.id, next, now));
    onNotify(`${count > 1 ? `${count} × ` : ''}${m.name} added to ${chosenEncounter.name}.`);
  };

  /** No open encounter: make one (named for the creature) and put the creature straight into it. */
  const createAndAdd = (m: LibraryMonster) => {
    if (!campaign) return;
    const list = libraryCombatants(m, count, group, () => crypto.randomUUID());
    if (!list) {
      onNotify(notAddableMessage(m.name));
      return;
    }
    setRecentKeys(recordRecentCreature(m.key));
    const now = clockNow();
    const created = createEncounter(crypto.randomUUID(), `${m.name} encounter`, now);
    const next = addCombatants(created, list, dm.data.customMonsters);
    dm.update((d) => saveEncounter(d, campaign.id, next, now));
    onNotify(`${count > 1 ? `${count} × ` : ''}${m.name} added to the new encounter "${next.name}".`);
  };

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Library</h1>
          <div className={styles.muted}>
            {all.length} creatures · {shown.length} shown
          </div>
        </div>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => setEditing({ monster: blankCustomMonster(crypto.randomUUID(), clockNow()), isNew: true })}
        >
          New custom monster
        </button>
      </div>

      <Card>
        <div className={lib.filters}>
          <MonsterFilterBar filter={filter} searchLabel="Search by name">
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Source</span>
              <select ref={sourceRef} className={styles.input} value={origin} onChange={(e) => setOrigin(e.target.value as LibraryOrigin | typeof SAVED_NPCS | '')}>
                <option value="">All</option>
                {(Object.keys(ORIGIN_LABEL) as LibraryOrigin[]).map((o) => (
                  <option key={o} value={o}>
                    {ORIGIN_LABEL[o]}
                  </option>
                ))}
                <option value={SAVED_NPCS}>Saved NPCs (journal)</option>
              </select>
            </label>
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Fits remaining budget</span>
              <select
                className={styles.input}
                value={budgetFit}
                onChange={(e) => setBudgetFit(e.target.value as EncounterDifficulty | '')}
                disabled={!chosenEncounter}
              >
                <option value="">Off</option>
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_LABELS[d]} budget
                  </option>
                ))}
              </select>
            </label>
          </MonsterFilterBar>
        </div>
        <HabitatFilter filter={filter} />
        {!chosenEncounter && (
          <p className={styles.muted}>Open an encounter to filter creatures by the XP it has left.</p>
        )}
        {chosenEncounter && budgetFit && !remaining && (
          <p className={styles.muted}>Add party members to the campaign to compare creatures with a budget.</p>
        )}
        {chosenEncounter && remaining && (
          <p className={styles.muted} data-testid="library-remaining-budget">
            {chosenEncounter.name}:{' '}
            <CalculatedValue
              label={`XP left (${DIFFICULTY_LABELS[budgetFit as EncounterDifficulty]} budget)`}
              breakdown={remaining}
            >
              {formatNumber(remaining.total)} XP left
            </CalculatedValue>
            . Only creatures worth that much or less are shown.
          </p>
        )}
      </Card>

      <RecentCreatures monsters={recent} selectedKey={selectedKey} onSelect={setSelectedKey} />

      {showSavedNpcs && (
        <Card>
          <SectionHeader icon={BookOpen} title={`Saved NPCs (${savedNpcs.length})`} />
          <ul className={lib.npcList} aria-label="Saved NPCs">
            {savedNpcs.map((n) => {
              const block = n.statBlockKey ? all.find((m) => m.key === n.statBlockKey) : undefined;
              return (
                <li key={n.id} className={lib.npcRow} data-testid="saved-npc-row">
                  <span className={lib.npcText}>
                  <span>{n.title}</span>
                  <span className={lib.resultMeta}>
                    {block ? `Stat block: ${block.name} (${block.source})` : 'No stat block attached'}
                  </span>
                  </span>
                  <span className={lib.npcActions}>
                    {block && (
                      <button type="button" className={styles.btn} onClick={() => setSelectedKey(block.key)}>
                        View stat block
                      </button>
                    )}
                    {onOpenJournal && (
                      <button type="button" className={styles.btn} onClick={() => onOpenJournal(n.id)}>
                        Open journal
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.btnDanger}
                      data-npc-delete={n.id}
                      aria-label={`Delete ${n.title}`}
                      onClick={() => npcDelete.request(n)}
                    >
                      Delete
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {showNoSavedNpcs && (
        <Card>
          <div ref={emptyNpcRef} tabIndex={-1}>
            <SectionHeader icon={BookOpen} title="Saved NPCs (0)" />
            <p className={styles.muted}>No saved NPCs match. NPCs you generate or write in the Journal appear here.</p>
          </div>
        </Card>
      )}
      <div className={lib.layout}>
        <ul className={lib.results} aria-label="Creatures">
          {shown.length === 0 && origin !== SAVED_NPCS && <li className={styles.muted} style={{ padding: 12 }}>No creature matches those filters.</li>}
          {(origin === SAVED_NPCS ? [] : shown).map((m) => (
            <li key={m.key}>
              <button
                type="button"
                className={m.key === selectedKey ? lib.resultButtonActive : lib.resultButton}
                onClick={() => setSelectedKey(m.key)}
                aria-pressed={m.key === selectedKey}
              >
                <span>{m.name}</span>
                <span className={lib.resultMeta}>
                  {m.cr !== null ? `CR ${m.cr}` : 'CR ?'} · {typeOf(m) || 'Creature'}
                  {m.origin === 'custom' ? ' · custom' : ` · ${ORIGIN_LABEL[m.origin]}`}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className={styles.stack} ref={statRef}>
          {!selected ? (
            <Card>
              <SectionHeader icon={BookOpen} title="Stat block" />
              <p className={styles.muted}>Pick a creature from the list to read its stat block.</p>
            </Card>
          ) : (
            <>
              <Card>
                <div className={lib.actions}>
                  {selected.addable && (
                    <>
                      {openEncounters.length > 1 && (
                        <label className={`${styles.field} ${styles.fieldMd}`}>
                          <span className={styles.fieldLabel}>Encounter</span>
                          <select
                            className={styles.input}
                            value={chosenEncounter?.id ?? ''}
                            onChange={(e) => setEncounterId(e.target.value)}
                          >
                            {openEncounters.map((e) => (
                              <option key={e.id} value={e.id}>
                                {e.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className={`${styles.field} ${styles.fieldXs}`}>
                        <span className={styles.fieldLabel}>How many</span>
                        <input
                          className={styles.input}
                          type="number"
                          min={1}
                          max={MAX_COMBATANTS}
                          value={qty}
                          onChange={(e) => setQty(e.target.value)}
                        />
                      </label>
                      {count > 1 && (
                        <label className={styles.row}>
                          <input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />
                          <span>One Initiative roll</span>
                        </label>
                      )}
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => addToEncounter(selected)}
                        disabled={!chosenEncounter}
                      >
                        Add to {chosenEncounter ? chosenEncounter.name : 'encounter'}
                      </button>
                    </>
                  )}
                  <button type="button" className={styles.btn} onClick={() => copy(selected)}>
                    Make an editable copy
                  </button>
                  {selected.origin === 'custom' && (
                    <>
                      <button type="button" className={styles.btn} onClick={() => edit(selected)}>
                        Edit
                      </button>
                      <button type="button" className={styles.btnDanger} onClick={() => setDeleting(selected)}>
                        Delete
                      </button>
                    </>
                  )}
                </div>
                {selected.addable && campaign && chosenEncounter && (
                  <EncounterSummaryLine
                    summary={encounterSummary(campaign, chosenEncounter)}
                    name={chosenEncounter.name}
                    combatants={chosenEncounter.combatants.length}
                    onOpen={() => {
                      dm.update((d) => openEncounter(d, campaign.id, chosenEncounter.id));
                      onOpenEncounter();
                    }}
                  />
                )}
                {selected.addable && !chosenEncounter && (
                  <p className={styles.muted} style={{ marginTop: 8 }}>
                    {campaign
                      ? 'There is no open encounter to add to. '
                      : 'Create a campaign and an encounter first. '}
                    {campaign && (
                      <button type="button" className={styles.btnPrimary} onClick={() => createAndAdd(selected)}>
                        Create encounter and add
                      </button>
                    )}{' '}
                    <button type="button" className={styles.btn} onClick={onOpenEncounter}>
                      Go to Encounter
                    </button>
                  </p>
                )}
                {!selected.addable && (
                  <p className={styles.muted} style={{ marginTop: 8 }}>
                    This creature has no fixed Armor Class or Hit Points, so it cannot go straight into an encounter. Make an
                    editable copy and fill them in.
                  </p>
                )}
              </Card>
              <Card>
                <MonsterStatBlock monster={selected} />
              </Card>
            </>
          )}
        </div>
      </div>

      {editing && (
        <MonsterEditorDialog
          monster={editing.monster}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={(monster) => {
            const now = clockNow();
            dm.update((d) => saveCustomMonster(d, monster, now));
            setSelectedKey(`custom:${monster.id}`);
            setEditing(null);
            onNotify(`${monster.name} saved to your monsters.`);
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete monster"
          message={`Delete "${deleting.name}" from your monsters? Encounters that already use it keep their copy.`}
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const id = deleting.customId;
            const index = dm.data.customMonsters.findIndex((m) => m.id === id);
            const removed = index >= 0 ? dm.data.customMonsters[index] : undefined;
            if (id) dm.update((d) => deleteCustomMonster(d, id));
            setSelectedKey(null);
            setDeleting(null);
            if (removed) {
              undoToast.show(`"${removed.name}" deleted`, removed, index, (item, at) => {
                dm.update((d) => restoreCustomMonster(d, item as DmCustomMonster, at));
                setSelectedKey(`custom:${(item as DmCustomMonster).id}`);
              });
            }
          }}
        />
      )}
      {npcDelete.dialog}
      {npcDelete.toast}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </div>
  );
}
