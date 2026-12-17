import { useRef, useState } from 'react';
import type { DmCampaign, DmNote, DmNoteKind, DmQuestStatus, DmTable, DmVisibility } from '../../types/dm';
import {
  KIND_LABELS,
  MAX_BODY,
  MAX_TITLE,
  NOTE_KINDS,
  QUEST_STATUSES,
  STATUS_LABELS,
  backlinks,
  hasPlaceFacts,
  parseBody,
  parseChecklist,
  resolveLink,
} from '../../logic/dm-journal';
import styles from './dm.module.css';
import jr from './journal.module.css';
import { JournalNpcStatBlock } from './NpcStatBlockRow';
import { PeopleHere, PlaceFacts, PlaceTables, PlacesOfNpc } from './JournalPlaceFacts';
import { PlaceMenuView } from './PlaceMenuView';
import { PlayerSettings, PlayerVersion, VisibilityBadge } from './PlayerVersion';
import { tablesOfPlace } from '../../logic/dm-tables';
import { allPlaceIds } from '../../logic/dm-threads';
import { FactionPresence, FactionsHere, PlacesAndTiming, RoutesView, ThreadLinksView } from './JournalThreads';

interface NoteViewProps {
  note: DmNote;
  journal: DmNote[];
  onOpen: (id: string) => void;
  onCreateLinked: (title: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatus: (status: DmQuestStatus) => void;
  /** NPC entries: store a Library stat block key ('' removes it). */
  onStatBlock?: (key: string) => void;
  /** Tick or untick the checklist line (zero-based line number in the body). */
  onToggleCheck?: (line: number) => void;
  /** The campaign's random tables, for the ones listed on a place. */
  tables?: DmTable[];
  /** The open campaign, for routes and story threads (absent in older callers: those sections are left out). */
  campaign?: DmCampaign;
  /** Open a story thread in the Story threads panel. */
  onOpenThread?: (id: string) => void;
}

/** One entry, read-only, with its `[[links]]` as buttons and the entries that link back to it. */
export function NoteView({ note, journal, onOpen, onCreateLinked, onEdit, onDelete, onStatus, onStatBlock, onToggleCheck, tables = [], campaign, onOpenThread }: NoteViewProps) {
  const checklist = new Map(parseChecklist(note.body).map((c) => [c.line, c]));
  const bodyLines = note.body.split('\n');
  const back = backlinks(journal, note);
  return (
    <article className={jr.note} aria-label={`${note.title} entry`}>
      <header className={jr.noteHead}>
        <div>
          <h2 className={jr.noteTitle}>{note.title}</h2>
          <div className={styles.muted}>
            {KIND_LABELS[note.kind]}
            {note.kind === 'session' && note.sessionNumber !== null && ` ${note.sessionNumber}`}
          </div>
          <VisibilityBadge note={note} />
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={onEdit}>
            Edit
          </button>
          <button type="button" className={styles.btnDanger} onClick={onDelete}>
            Delete
          </button>
        </div>
      </header>

      {note.kind === 'quest' && (
        <label className={`${styles.field} ${styles.fieldMd}`}>
          <span className={styles.fieldLabel}>Quest status</span>
          <select className={styles.input} value={note.status} onChange={(e) => onStatus(e.target.value as DmQuestStatus)}>
            {QUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      )}

      <NoteDetails note={note} journal={journal} onOpen={onOpen} />
      {note.kind === 'location' && <PeopleHere note={note} journal={journal} onOpen={onOpen} />}
      {note.kind === 'location' && <PlaceMenuView note={note} />}
      {note.kind === 'location' && <PlaceTables tables={tablesOfPlace(tables, note)} />}
      {note.kind === 'npc' && <PlacesOfNpc note={note} journal={journal} onOpen={onOpen} />}
      {note.kind === 'location' && <FactionsHere place={note} journal={journal} onOpen={onOpen} />}
      {note.kind === 'location' && campaign && <RoutesView campaign={campaign} place={note} onOpen={onOpen} onOpenThread={onOpenThread} />}
      {note.kind === 'faction' && <FactionPresence note={note} journal={journal} onOpen={onOpen} />}
      {campaign && canHaveThreads(note) && <ThreadLinksView campaign={campaign} links={note.threadLinks} onOpenThread={onOpenThread} />}
      <div className={jr.body} data-testid="note-body">
        {note.body.trim() === '' ? (
          <span className={styles.muted}>Nothing written yet. Press Edit to add to it. Write [[Another entry]] to link to it.</span>
        ) : (
          bodyLines.map((lineText, li) => {
            const item = checklist.get(li);
            const text = item ? item.text : lineText;
            const parts = parseBody(text).map((s, i) => {
              if (s.type === 'text') return <span key={i}>{s.text}</span>;
              const target = resolveLink(journal, s.title);
              return target ? (
                <button key={i} type="button" className={jr.link} onClick={() => onOpen(target.id)} aria-label={`Open ${target.title}`}>
                  {s.title}
                </button>
              ) : (
                <button
                  key={i}
                  type="button"
                  className={jr.linkMissing}
                  onClick={() => onCreateLinked(s.title)}
                  aria-label={`Create ${s.title}`}
                  title="No entry has this title yet. Press to create it."
                >
                  {s.title} (new)
                </button>
              );
            });
            if (item) {
              return (
                <label key={li} className={jr.checkRow}>
                  <input type="checkbox" checked={item.checked} onChange={() => onToggleCheck?.(li)} disabled={!onToggleCheck} />
                  <span className={item.checked ? jr.checkDone : undefined}>{item.text.trim() === '' ? '(empty item)' : parts}</span>
                </label>
              );
            }
            return (
              <span key={li}>
                {parts}
                {li < bodyLines.length - 1 ? '\n' : ''}
              </span>
            );          })
        )}
      </div>

      <PlayerVersion key={note.id} note={note} journal={journal} />
      {note.kind === 'npc' && onStatBlock && <JournalNpcStatBlock key={note.id} note={note} onAttach={onStatBlock} />}
      {back.length > 0 && (
        <section aria-label="Linked from">
          <h3 className={jr.sectionTitle}>Linked from</h3>
          <div className={styles.chips}>
            {back.map((b) => (
              <button key={b.id} type="button" className={jr.link} onClick={() => onOpen(b.id)} aria-label={`Open ${b.title}`}>
                {b.title}
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

const canHaveThreads = (note: DmNote): boolean => note.kind === 'location' || note.kind === 'npc' || note.kind === 'quest' || note.kind === 'faction';

/** Read-only facts that only a campaign pack import sets: place kind, links to other entries, and where it came from. */
function NoteDetails({ note, journal, onOpen }: { note: DmNote; journal: DmNote[]; onOpen: (id: string) => void }) {
  const refs: { label: string; id: string | undefined }[] = [
    { label: 'Inside', id: note.parentId },
    { label: note.kind === 'npc' ? 'Found at' : 'Place', id: note.placeId },
    { label: 'Quest giver', id: note.giverId },
    { label: 'Leader', id: note.leaderId },
  ];
  const links = refs.flatMap((r) => {
    const target = r.id ? journal.find((n) => n.id === r.id) : undefined;
    return target ? [{ label: r.label, target }] : [];
  });
  // A quest's further places (after placeId) and its timing.
  const morePlaces = note.kind === 'quest' ? allPlaceIds(note).slice(note.placeId !== undefined ? 1 : 0).flatMap((id) => journal.filter((n) => n.id === id && n.kind === 'location')) : [];
  const timing = note.kind === 'quest' ? note.timing : undefined;
  if (!hasPlaceFacts(note) && !note.role && links.length === 0 && !note.imported && morePlaces.length === 0 && !timing) return null;
  return (
    <section aria-label="Details" data-testid="note-details">
      <h3 className={jr.sectionTitle}>Details</h3>
      <PlaceFacts note={note} />
      {note.kind === 'quest' && (morePlaces.length > 0 || timing) && (
        <PlacesAndTiming places={morePlaces} timing={timing} onOpen={onOpen} label="Also at" />
      )}
      <dl className={styles.stack}>
        {note.role && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Role</dt>
            <dd>{note.role}</dd>
          </div>
        )}
        {links.map((l) => (
          <div key={l.label} className={styles.row}>
            <dt className={styles.fieldLabel}>{l.label}</dt>
            <dd>
              <button type="button" className={jr.link} onClick={() => onOpen(l.target.id)} aria-label={`Open ${l.target.title}`}>
                {l.target.title}
              </button>
            </dd>
          </div>
        ))}
        {note.imported && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Source</dt>
            <dd>Imported from {note.imported.packTitle ?? 'a campaign pack'}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
interface NoteEditorProps {
  note: DmNote;
  journal: DmNote[];
  onTitle: (title: string) => void;
  onPatch: (patch: { body?: string; kind?: DmNoteKind; status?: DmQuestStatus; sessionNumber?: number | null; visibility?: DmVisibility; playerText?: string }) => void;
  onDone: () => void;
}

/** Edit one entry. Changes are saved as you type; the title is saved when you leave the field. */
export function NoteEditor({ note, journal, onTitle, onPatch, onDone }: NoteEditorProps) {
  const [body, setBody] = useState(note.body);
  const ref = useRef<HTMLTextAreaElement>(null);
  const others = journal.filter((n) => n.id !== note.id).sort((a, b) => a.title.localeCompare(b.title));

  const change = (value: string) => {
    setBody(value);
    onPatch({ body: value });
  };

  const insertLink = (title: string) => {
    if (title === '') return;
    const el = ref.current;
    const at = el ? el.selectionStart : body.length;
    const end = el ? el.selectionEnd : body.length;
    const next = `${body.slice(0, at)}[[${title}]]${body.slice(end)}`;
    change(next);
  };

  return (
    <div className={jr.note} role="group" aria-label={`Editing ${note.title}`}>
      <div className={styles.formGrid}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Title</span>
          <input
            key={`${note.id}-${note.title}`}
            className={styles.input}
            defaultValue={note.title}
            maxLength={MAX_TITLE}
            onBlur={(e) => {
              const v = e.currentTarget.value;
              if (v.trim() === '') e.currentTarget.value = note.title;
              else onTitle(v);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
        <label className={`${styles.field} ${styles.fieldSm}`}>
          <span className={styles.fieldLabel}>Kind</span>
          <select className={styles.input} value={note.kind} onChange={(e) => onPatch({ kind: e.target.value as DmNoteKind })}>
            {NOTE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        {note.kind === 'quest' && (
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Quest status</span>
            <select className={styles.input} value={note.status} onChange={(e) => onPatch({ status: e.target.value as DmQuestStatus })}>
              {QUEST_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        {note.kind === 'session' && (
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Session number</span>
            <input
              className={styles.input}
              type="number"
              min={1}
              value={note.sessionNumber ?? ''}
              onChange={(e) => onPatch({ sessionNumber: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </label>
        )}
      </div>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>Text</span>
        <textarea
          ref={ref}
          className={styles.textarea}
          style={{ minHeight: 260 }}
          value={body}
          maxLength={MAX_BODY}
          onChange={(e) => change(e.target.value)}
        />
      </label>

      <PlayerSettings note={note} onPatch={onPatch} />
      <div className={styles.row}>
        <label className={`${styles.field} ${styles.fieldLg}`}>
          <span className={styles.fieldLabel}>Insert a link to...</span>
          <select
            className={styles.input}
            value=""
            onChange={(e) => {
              insertLink(e.target.value);
            }}
            disabled={others.length === 0}
          >
            <option value="">{others.length === 0 ? 'No other entries yet' : 'Choose an entry'}</option>
            {others.map((n) => (
              <option key={n.id} value={n.title}>
                {n.title}
              </option>
            ))}
          </select>
        </label>
        <span className={styles.muted}>
          You can also type [[Title]]. If you change a title, links to it are updated.
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" className={styles.btnPrimary} onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}
