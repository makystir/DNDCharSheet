import { useEffect, useMemo, useRef, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import type { DmNote, DmNoteKind, DmPlaceKind, DmQuestStatus, DmVisibility } from '../../types/dm';
import { PACK_PLACE_KINDS, PLACE_KIND_INFO } from '../../logic/dm-pack';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import {
  appendToLatestSession,
  KIND_LABELS,
  KIND_PLURAL,
  NOTE_KINDS,
  QUEST_STATUSES,
  STATUS_LABELS,
  discardUntouched,
  newNote,
  noteById,
  openThreads,
  patchNote,
  placeTags,
  retitleNote,
  saveNote,
  searchJournal,
  toggleChecklistLine,
  MAX_NOTES,
  type NotePatch,
} from '../../logic/dm-journal';
import { clockNow } from '../../logic/dm-mode';
import { tablesOf } from '../../logic/dm-tables';
import { rulesOf } from '../../logic/dm-rules';
import { useMediaQuery } from '../../hooks/useMediaQuery';

import type { DmCommandRequest } from '../../logic/dm-actions';
import { formatAgo } from '../../logic/dm-format';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { useNoteDelete } from './useNoteDelete';
import { withoutStatBlockLine } from '../../logic/npc-stat-blocks';
import { NoteEditor, NoteView } from './JournalNote';
import { ThreadsPanel } from './JournalThreads';
import { threadsOf } from '../../logic/dm-threads';
import { VisibilityMark } from './PlayerVersion';
import { VISIBILITIES, VISIBILITY_INFO } from '../../logic/dm-visibility';
import { RenownPanel } from './RenownPanel';
import { DmCommandRunner } from './DmCommandRunner';
import { useDmCommand } from '../../hooks/useDmCommand';
import styles from './dm.module.css';
import jr from './journal.module.css';
import { CreateCampaignButton } from './CreateCampaignButton';

interface JournalPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenCampaign: () => void;
  /** A note to open selected, for example the one a combat summary was just added to. */
  initialNoteId?: string;
  /** A story thread to open selected, for example the one a search result named. */
  initialThreadId?: string;
  /** A palette command or per-page key for this page (new session note, quick note). */
  command?: DmCommandRequest | null;
  onCommandHandled?: () => void;
}

/** Longest quick note, in characters. */
const MAX_QUICK_NOTE = 500;

/** Sessions, NPCs, places, quests and notes for the open campaign, with search and links between them. */
export function JournalPage({ dm, onNotify, onOpenCampaign, initialNoteId, initialThreadId, command, onCommandHandled }: JournalPageProps) {
  const campaign = activeCampaign(dm.data);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<DmNoteKind | ''>('');
  const [status, setStatus] = useState<DmQuestStatus | ''>('');
  const [placeKind, setPlaceKind] = useState<DmPlaceKind | ''>('');
  const [tag, setTag] = useState('');
  const [visibility, setVisibility] = useState<DmVisibility | ''>('');
  const [threadFilter, setThreadFilter] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId ?? null);
  const threadsRef = useRef<HTMLDivElement>(null);
  // Opening a thread (from a link, or a search result) brings the Story threads panel into view.
  useEffect(() => {
    if (selectedThreadId) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      threadsRef.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    }
    // Only a new selection scrolls.
  }, [selectedThreadId]);
  const [selectedId, setSelectedId] = useState<string | null>(initialNoteId ?? null);
  const [editing, setEditing] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const isNarrow = useMediaQuery('(max-width: 767px)');
  // On a narrow screen the entry sits below the list, so bring it into view when one is picked (as the Library does).
  useEffect(() => {
    if (selectedId && isNarrow) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      detailRef.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    }
    // Only a new selection scrolls, not a change of screen width.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  const [quick, setQuick] = useState('');
  const quickRef = useRef<HTMLInputElement>(null);
  // With no campaign the page shows only "Create a campaign first", so a command has nothing to act on; drop it.
  useDmCommand(campaign ? null : command, onCommandHandled, () => onNotify('Create a campaign first. The journal belongs to a campaign.'));

  // A new entry is saved so it can be edited, but dropped again if it is left exactly as created.
  const fresh = useRef<(Pick<DmNote, 'id' | 'title' | 'body'> & { campaignId: string }) | null>(null);
  const updateRef = useRef(dm.update);
  useEffect(() => {
    updateRef.current = dm.update;
  });
  // Leaving the Journal tab (the page unmounts) also drops an untouched new entry.
  useEffect(
    () => () => {
      const f = fresh.current;
      fresh.current = null;
      if (f) updateRef.current((d) => discardUntouched(d, f.campaignId, f, clockNow()));
    },
    [],
  );
  const journal = useMemo(() => campaign?.journal ?? [], [campaign]);
  const noteDelete = useNoteDelete({
    dm,
    campaignId: campaign?.id ?? '',
    journal,
    title: 'Delete entry',
    onDeleted: (removed) => {
      if (fresh.current?.id === removed.id) fresh.current = null;
      setSelectedId(null);
    },
    onRestored: (restored) => setSelectedId(restored.id),
  });
  const threads = useMemo(() => openThreads(journal), [journal]);
  // The time the list's "edited" text counts from; it moves on when the journal changes.
  const listedAt = useMemo(() => (journal ? clockNow() : 0), [journal]);
  const tags = useMemo(() => placeTags(journal), [journal]);
  const hits = useMemo(
    () =>
      searchJournal(journal, {
        query,
        kind: kind || undefined,
        status: kind === 'quest' && status ? status : undefined,
        placeKind: kind === 'location' && placeKind ? placeKind : undefined,
        tag: kind === 'location' && tag && tags.includes(tag) ? tag : undefined,
        visibility: visibility || undefined,
        threadId: threadFilter || undefined,
      }),
    [journal, query, kind, status, placeKind, tag, tags, visibility, threadFilter],
  );

  if (!campaign) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>Journal</h1>
        <Card>
          <div className={styles.stack}>
            <p className={styles.muted}>Create a campaign first. The journal belongs to a campaign.</p>
            <div className={styles.row}>
              <CreateCampaignButton dm={dm} onNotify={onNotify} />
              <button type="button" className={styles.btnPrimary} onClick={onOpenCampaign}>
                Go to Campaign
              </button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const selected = noteById(journal, selectedId);
  const campaignId = campaign.id;
  const rules = rulesOf(campaign);
  // Faction entries are only offered when Renown is on, but an existing faction entry (rule turned off afterwards) still shows.
  const availableKinds = NOTE_KINDS.filter((k) => k !== 'faction' || rules.renown);

  /** Drops an untouched new entry and returns the journal as it stands afterwards. */
  const dropFresh = (): DmNote[] => {
    const f = fresh.current;
    fresh.current = null;
    if (!f) return journal;
    const now = clockNow();
    dm.update((d) => discardUntouched(d, f.campaignId, f, now));
    const after = discardUntouched(dm.data, f.campaignId, f, now);
    return after.campaigns.find((c) => c.id === campaignId)?.journal ?? journal;
  };
  const create = (k: DmNoteKind, title?: string) => {
    const current = dropFresh();
    if (current.length >= MAX_NOTES) {
      onNotify(`A campaign journal holds up to ${MAX_NOTES} entries.`);
      return;
    }
    const now = clockNow();
    const note = newNote(current, { id: crypto.randomUUID(), kind: k, now, title });
    dm.update((d) => saveNote(d, campaignId, note, now));
    if (title === undefined) fresh.current = { campaignId, id: note.id, title: note.title, body: note.body };
    setSelectedId(note.id);
    setEditing(true);
    // Make sure the new entry shows in the list.
    setQuery('');
    if (kind !== '' && kind !== k) setKind('');
  };

  /** Adds one line to the latest session note (a new session note when there is none). */
  const addQuickNote = () => {
    const text = quick.trim();
    if (!text) return;
    const result = appendToLatestSession(dm.data, campaignId, text, crypto.randomUUID(), clockNow());
    dm.replace(result.data);
    setQuick('');
    onNotify(`Added to ${result.created ? 'the new session note' : 'session note'} "${result.title}".`);
  };

  const patch = (id: string, p: NotePatch) => {
    const now = clockNow();
    dm.update((d) => patchNote(d, campaignId, id, p, now));
  };

  return (
    <div className={styles.page}>
      <DmCommandRunner
        command={command}
        onHandled={onCommandHandled}
        handler={(id) => {
          if (id === 'new-session') create('session');
          // Later than this commit: the page container moves focus to the main region after a route change.
          else if (id === 'quick-note') window.setTimeout(() => quickRef.current?.focus(), 0);
        }}
      />
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Journal</h1>
          <div className={styles.muted}>
            {campaign.name} · {journal.length} {journal.length === 1 ? 'entry' : 'entries'}
          </div>
        </div>
      </div>

      <Card>
        <div className={styles.stack}>
          <div className={jr.newRow} role="group" aria-label="New entry">
            {availableKinds.map((k) => (
              <button key={k} type="button" className={k === 'session' ? styles.btnPrimary : styles.btn} onClick={() => create(k)}>
                New {KIND_LABELS[k].toLowerCase()}
              </button>
            ))}
          </div>
          <form
            className={styles.row}
            onSubmit={(e) => {
              e.preventDefault();
              addQuickNote();
            }}
          >
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Quick note</span>
              <input
                ref={quickRef}
                className={styles.input}
                value={quick}
                maxLength={MAX_QUICK_NOTE}
                onChange={(e) => setQuick(e.target.value)}
                placeholder="A line for the latest session note"
              />
            </label>
            <button type="submit" className={styles.btn} style={{ alignSelf: 'flex-end' }} disabled={quick.trim() === ''}>
              Add to session note
            </button>
          </form>
          <div className={styles.row}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Search titles and text</span>
              <input
                className={styles.input}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="For example: innkeeper"
              />
            </label>
            <label className={`${styles.field} ${styles.fieldMd}`}>
              <span className={styles.fieldLabel}>Show</span>
              <select className={styles.input} value={kind} onChange={(e) => setKind(e.target.value as DmNoteKind | '')}>
                <option value="">Everything</option>
                {NOTE_KINDS.filter((k) => k !== 'faction' || rules.renown || journal.some((n) => n.kind === 'faction')).map((k) => (
                  <option key={k} value={k}>
                    {KIND_PLURAL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${styles.field} ${styles.fieldSm}`}>
              <span className={styles.fieldLabel}>Who can see it</span>
              <select className={styles.input} value={visibility} onChange={(e) => setVisibility(e.target.value as DmVisibility | '')}>
                <option value="">Any</option>
                {VISIBILITIES.map((v) => (
                  <option key={v} value={v} title={VISIBILITY_INFO[v].description}>
                    {VISIBILITY_INFO[v].label}
                  </option>
                ))}
              </select>
            </label>
            {threadsOf(campaign).length > 0 && (
              <label className={`${styles.field} ${styles.fieldMd}`}>
                <span className={styles.fieldLabel}>Story thread</span>
                <select className={styles.input} value={threadFilter} onChange={(e) => setThreadFilter(e.target.value)}>
                  <option value="">Any</option>
                  {threadsOf(campaign).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.currentState})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {kind === 'quest' && (
              <label className={`${styles.field} ${styles.fieldSm}`}>
                <span className={styles.fieldLabel}>Quest status</span>
                <select className={styles.input} value={status} onChange={(e) => setStatus(e.target.value as DmQuestStatus | '')}>
                  <option value="">Any</option>
                  {QUEST_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {kind === 'location' && (
              <label className={`${styles.field} ${styles.fieldMd}`}>
                <span className={styles.fieldLabel}>Kind of place</span>
                <select className={styles.input} value={placeKind} onChange={(e) => setPlaceKind(e.target.value as DmPlaceKind | '')}>
                  <option value="">Any</option>
                  {PACK_PLACE_KINDS.map((k) => (
                    <option key={k} value={k} title={PLACE_KIND_INFO[k].description}>
                      {PLACE_KIND_INFO[k].label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {kind === 'location' && tags.length > 0 && (
              <label className={`${styles.field} ${styles.fieldMd}`}>
                <span className={styles.fieldLabel}>Tag</span>
                <select className={styles.input} value={tag} onChange={(e) => setTag(e.target.value)}>
                  <option value="">Any</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p className={jr.threads} data-testid="open-threads">
            Open threads:{' '}
            <CalculatedValue
              label="Open threads"
              breakdown={{
                total: threads.openQuests + threads.uncheckedItems,
                components: [
                  { label: 'Open quests', value: threads.openQuests },
                  { label: 'Unchecked items in open quests and sessions', value: threads.uncheckedItems },
                ],
              }}
            >
              {threads.openQuests + threads.uncheckedItems}
            </CalculatedValue>{' '}
            ({threads.openQuests} open {threads.openQuests === 1 ? 'quest' : 'quests'}, {threads.uncheckedItems} unchecked{' '}
            {threads.uncheckedItems === 1 ? 'item' : 'items'})
          </p>
        </div>
      </Card>

      <div className={jr.layout}>
        <ul className={jr.list} aria-label="Journal entries">
          {hits.length === 0 && (
            <li className={styles.muted} style={{ padding: 12 }}>
              {journal.length === 0 ? 'No entries yet. Start with a session, an NPC or a place.' : 'Nothing matches that search.'}
            </li>
          )}
          {hits.map(({ note, snippet }) => (
            <li key={note.id}>
              <button
                type="button"
                className={note.id === selectedId ? jr.itemActive : jr.item}
                aria-pressed={note.id === selectedId}
                onClick={() => {
                  dropFresh();
                  setSelectedId(note.id);
                  setEditing(false);
                }}
              >
                <span>{note.title}</span>
                <span className={jr.itemMeta}>
                  {KIND_LABELS[note.kind]}
                  {note.kind === 'session' && note.sessionNumber !== null ? ` ${note.sessionNumber}` : ''}
                  {note.updatedAt > 0 ? ` · Edited ${formatAgo(note.updatedAt, Math.max(listedAt, note.updatedAt))}` : ''}
                  {note.kind === 'quest' ? ` · ${STATUS_LABELS[note.status]}` : ''}
                </span>
                <span>
                  <VisibilityMark note={note} />
                </span>
                {snippet && <span className={jr.snippet}>{snippet}</span>}
              </button>
            </li>
          ))}
        </ul>

        <div ref={detailRef}>
        <Card>
          {!selected ? (
            <>
              <SectionHeader icon={NotebookPen} title="Entry" />
              <p className={styles.muted}>Pick an entry from the list, or start a new one.</p>
            </>
          ) : editing ? (
            <NoteEditor
              key={selected.id}
              note={selected}
              journal={journal}
              onTitle={(title) => {
                const now = clockNow();
                dm.update((d) => retitleNote(d, campaignId, selected.id, title, now));
              }}
              onPatch={(p) => patch(selected.id, p)}
              onDone={() => {
                dropFresh();
                setEditing(false);
              }}
            />
          ) : (
            <NoteView
              note={selected}
              journal={journal}
              onOpen={(id) => setSelectedId(id)}
              onCreateLinked={(title) => create('note', title)}
              onEdit={() => setEditing(true)}
              onDelete={() => noteDelete.request(selected)}
              onStatus={(s) => patch(selected.id, { status: s })}
              onStatBlock={(key) => patch(selected.id, { statBlockKey: key, body: withoutStatBlockLine(selected.body) })}
              onToggleCheck={(line) => patch(selected.id, { body: toggleChecklistLine(selected.body, line) })}
              tables={tablesOf(campaign)}
              campaign={campaign}
              onOpenThread={(id) => setSelectedThreadId(id)}
            />
          )}
          {selected && !editing && selected.kind === 'faction' && rules.renown && (
            <RenownPanel dm={dm} campaign={campaign} note={selected} />
          )}
        </Card>
        </div>
      </div>

      <div ref={threadsRef}>
        <ThreadsPanel
          dm={dm}
          campaign={campaign}
          selectedId={selectedThreadId}
          onSelect={setSelectedThreadId}
          onOpenNote={(id) => {
            dropFresh();
            setSelectedId(id);
            setEditing(false);
          }}
          onNotify={onNotify}
        />
      </div>

      {noteDelete.dialog}
      {noteDelete.toast}

    </div>
  );
}


