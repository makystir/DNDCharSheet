/**
 * The Play page card stack: one card per opened entry (NPC, place, encounter, quest, faction, thread, table or note),
 * newest first. Every card has Pin and Close; the newest takes focus when it opens. All text from the journal is
 * rendered as React text, never HTML. The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useEffect, useRef, useState } from 'react';
import { Lock, Pin, PinOff, X } from 'lucide-react';
import type { DmCampaign, DmData, DmNote, DmPlayRef, DmThread, DmVisibility } from '../../types/dm';
import { cardData, openFacts } from '../../logic/dm-play-scene';
import type { PlayCardData } from '../../logic/dm-play-scene';
import { rollLine, rollTable } from '../../logic/dm-tables';
import type { TableRollResult } from '../../logic/dm-tables';
import { createDefaultRng } from '../../logic/random';
import { MEMBERSHIP_ROLE_INFO } from '../../logic/dm-pack';
import { visibilityOf } from '../../logic/dm-visibility';
import { PlayerVersion } from './PlayerVersion';
import { PlaceFacts } from './JournalPlaceFacts';
import { AddToEncounterButton } from './GeneratorActions';
import type { DmApi } from './dmApi';
import dmStyles from './dm.module.css';
import styles from './play.module.css';

const sameRef = (a: DmPlayRef, b: DmPlayRef): boolean => a.type === b.type && a.id === b.id;

/** "DM only" marker for entries that are secret. */
export function DmOnlyMark({ visibility }: { visibility: DmVisibility | boolean }) {
  const dmOnly = typeof visibility === 'boolean' ? visibility : visibility === 'dm';
  if (!dmOnly) return null;
  return (
    <span className={styles.dmMark} title="Only you can see this entry. Hide DM-only removes it from this page.">
      <Lock size={12} aria-hidden="true" /> DM only
    </span>
  );
}

/** A tappable name that opens another card or scene. */
export function LinkBtn({ label, onClick, name }: { label: string; onClick: () => void; name?: string }) {
  return (
    <button type="button" className={styles.linkBtn} onClick={onClick} aria-label={name}>
      {label}
    </button>
  );
}

/** The state control of a thread: each change is logged with its time by setThreadState and can be undone on the Journal page. */
export function ThreadStateSelect({ thread, onChange }: { thread: DmThread; onChange: (threadId: string, state: string) => void }) {
  return (
    <label className={styles.itemRow}>
      <span className={dmStyles.muted}>State of {thread.name}</span>
      <select className={styles.stateSelect} value={thread.currentState} onChange={(e) => onChange(thread.id, e.target.value)}>
        {thread.states.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </label>
  );
}

/** DM secrets, collapsed until opened. */
export function Secrets({ secrets }: { secrets: readonly string[] }) {
  if (secrets.length === 0) return null;
  return (
    <details className={styles.secrets} data-testid="play-secrets">
      <summary>What is really happening (DM only)</summary>
      {secrets.map((s, i) => (
        <p key={i} className={styles.body}>
          {s}
        </p>
      ))}
    </details>
  );
}

function TableRoller({ table, onRoll }: { table: Extract<PlayCardData, { type: 'table' }>['table']; onRoll?: (line: string) => void }) {
  const [result, setResult] = useState<string | undefined>(undefined);
  const roll = () => {
    const r: TableRollResult = rollTable(table, createDefaultRng());
    const line = r.ok ? rollLine(table, r) : undefined;
    setResult(line ?? (r.ok ? '' : (r.errors[0] ?? 'This table cannot be rolled.')));
    if (line) onRoll?.(line);
  };
  return (
    <>
      <button type="button" className={dmStyles.btnPrimary} onClick={roll} aria-label={`Roll ${table.name}`}>
        Roll
      </button>
      <p className={styles.body} aria-live="polite" data-testid="play-table-result">
        {result}
      </p>
    </>
  );
}

interface CardsProps {
  campaign: DmCampaign;
  dm: DmApi;
  cards: readonly DmPlayRef[];
  pins: readonly DmPlayRef[];
  hideDmOnly: boolean;
  onNotify: (text: string) => void;
  onOpenRef: (ref: DmPlayRef) => void;
  onClose: (ref: DmPlayRef) => void;
  onTogglePin: (ref: DmPlayRef, pinned: boolean) => void;
  onMakeScene: (placeId: string) => void;
  onThreadState: (threadId: string, state: string) => void;
  onOpenLibrary: (key: string) => void;
  onOpenEncounterPage: (encounterId: string) => void;
  /** Called with the result line of each successful table roll (the session log). */
  onRoll?: (line: string) => void;
}

export function PlayCards(props: CardsProps) {
  const { campaign, cards, pins, hideDmOnly, onClose, onTogglePin } = props;
  const topRef = useRef<HTMLElement>(null);
  const topKey = cards[0] ? `${cards[0].type}:${cards[0].id}` : '';
  // Focus moves to the card that was just opened.
  useEffect(() => {
    if (topKey !== '') topRef.current?.focus();
  }, [topKey]);

  const note = (id: string) => ({ type: 'note' as const, id });
  const noteLink = (n: DmNote | undefined, extra?: string) =>
    n ? (
      <span className={styles.itemRow} key={n.id}>
        <LinkBtn label={n.title} name={`Open ${n.title}`} onClick={() => props.onOpenRef(note(n.id))} />
        {extra ? <span className={dmStyles.muted}>{extra}</span> : null}
      </span>
    ) : null;
  const threadList = (threads: DmThread[]) =>
    threads.length > 0 && (
      <section aria-label="Story threads">
        <h4 className={styles.sectionTitle}>Story threads</h4>
        {threads.map((t) => (
          <ThreadStateSelect key={t.id} thread={t} onChange={props.onThreadState} />
        ))}
      </section>
    );

  const body = (data: PlayCardData) => {
    switch (data.type) {
      case 'npc': {
        const n = data.note;
        return (
          <>
            {data.role && <p className={dmStyles.muted}>{data.role}</p>}
            {n.body && <p className={styles.body}>{n.body}</p>}
            {data.places.length > 0 && (
              <section aria-label="Places">
                <h4 className={styles.sectionTitle}>Places</h4>
                <ul className={styles.linkList}>
                  {data.places.map(({ place, membership }, i) => (
                    <li key={`${place.id}-${i}`}>{noteLink(place, membership.roleLabel ?? MEMBERSHIP_ROLE_INFO[membership.role].label)}</li>
                  ))}
                </ul>
              </section>
            )}
            {threadList(data.threads)}
            <div className={dmStyles.row}>
              {data.statBlockKey && (
                <button type="button" className={dmStyles.btn} onClick={() => props.onOpenLibrary(data.statBlockKey ?? '')}>
                  View stat block
                </button>
              )}
              <AddToEncounterButton
                dm={props.dm}
                onNotify={props.onNotify}
                npcName={n.title}
                statBlockKey={data.statBlockKey}
                prepare={(d: DmData) => ({ data: d, note: { id: n.id, title: n.title }, savedNow: false, onSaved: () => undefined })}
              />
            </div>
            <PlayerVersion note={n} journal={campaign.journal} />
          </>
        );
      }
      case 'place': {
        const { note: shownNote, secrets } = openFacts(data.note, hideDmOnly);
        return (
          <>
            <ul className={styles.crumbs} aria-label="Where it is">
              {data.breadcrumb.map((b, i) => (
                <li key={b.id}>
                  {i > 0 && <span className={styles.crumbSep} aria-hidden="true">{' > '}</span>}
                  {b.id === data.note.id ? <strong>{b.title}</strong> : noteLink(b)}
                </li>
              ))}
            </ul>
            <div className={dmStyles.row}>
              <button type="button" className={dmStyles.btnPrimary} onClick={() => props.onMakeScene(data.note.id)}>
                Make current scene
              </button>
            </div>
            {data.note.body && <p className={styles.body}>{data.note.body}</p>}
            <PlaceFacts note={shownNote} />
            <Secrets secrets={secrets} />
            {data.children.length > 0 && (
              <section aria-label="Inside">
                <h4 className={styles.sectionTitle}>Inside</h4>
                <ul className={styles.linkList}>
                  {data.children.map((c) => (
                    <li key={c.id}>{noteLink(c)}</li>
                  ))}
                </ul>
              </section>
            )}
            {threadList(data.threads)}
            <PlayerVersion note={data.note} journal={campaign.journal} />
          </>
        );
      }
      case 'quest':
        return (
          <>
            <p className={dmStyles.muted}>Status: {data.note.status}</p>
            {data.giver && <div className={styles.itemRow}><span className={dmStyles.muted}>Given by</span>{noteLink(data.giver)}</div>}
            {data.note.body && <p className={styles.body}>{data.note.body}</p>}
            {data.places.length > 0 && (
              <ul className={styles.linkList} aria-label="Places">
                {data.places.map((p) => (
                  <li key={p.id}>{noteLink(p)}</li>
                ))}
              </ul>
            )}
            {threadList(data.threads)}
            <PlayerVersion note={data.note} journal={campaign.journal} />
          </>
        );
      case 'faction':
        return (
          <>
            {data.leader && <div className={styles.itemRow}><span className={dmStyles.muted}>Led by</span>{noteLink(data.leader)}</div>}
            {data.note.body && <p className={styles.body}>{data.note.body}</p>}
            {data.presence.length > 0 && (
              <section aria-label="Presence">
                <h4 className={styles.sectionTitle}>Presence</h4>
                <ul className={styles.linkList}>
                  {data.presence.map((p, i) => (
                    <li key={i} className={styles.itemRow}>
                      {noteLink(p.place)}
                      {p.npc && noteLink(p.npc)}
                      {p.presence.note && <span className={dmStyles.muted}>{p.presence.note}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {threadList(data.threads)}
            <PlayerVersion note={data.note} journal={campaign.journal} />
          </>
        );
      case 'note':
        return data.note.body ? <p className={styles.body}>{data.note.body}</p> : <p className={styles.empty}>This note is empty.</p>;
      case 'encounter':
        return (
          <>
            <p className={dmStyles.muted}>
              {data.combatants.length} {data.combatants.length === 1 ? 'combatant' : 'combatants'}
              {data.encounter.timing ? ` Â· ${data.encounter.timing}` : ''}
            </p>
            <ul className={styles.linkList} aria-label="Combatants">
              {data.combatants.map((c) => (
                <li key={c.id}>{c.name}</li>
              ))}
            </ul>
            {data.places.length > 0 && (
              <ul className={styles.linkList} aria-label="Places">
                {data.places.map((p) => (
                  <li key={p.id}>{noteLink(p)}</li>
                ))}
              </ul>
            )}
            {threadList(data.threads)}
            <div className={dmStyles.row}>
              <button type="button" className={dmStyles.btn} onClick={() => props.onOpenEncounterPage(data.encounter.id)}>
                Open in Encounter page
              </button>
            </div>
          </>
        );
      case 'thread':
        return (
          <>
            <p className={dmStyles.muted}>{data.thread.kind}</p>
            {data.thread.description && <p className={styles.body}>{data.thread.description}</p>}
            <ThreadStateSelect thread={data.thread} onChange={props.onThreadState} />
            {data.linked.length > 0 && (
              <section aria-label="Linked entries">
                <h4 className={styles.sectionTitle}>Linked entries</h4>
                <ul className={dmStyles.stack}>
                  {data.linked.map((l) => (
                    <li key={`${l.type}-${l.id}`} className={styles.itemRow}>
                      {l.type === 'place' || l.type === 'npc' || l.type === 'quest' || l.type === 'faction' ? (
                        <LinkBtn label={l.title} name={`Open ${l.title}`} onClick={() => props.onOpenRef(note(l.id))} />
                      ) : l.type === 'encounter' ? (
                        <LinkBtn label={l.title} name={`Open ${l.title}`} onClick={() => props.onOpenRef({ type: 'encounter', id: l.id })} />
                      ) : (
                        <span>{l.title}</span>
                      )}
                      <span className={dmStyles.muted}>{l.type}</span>
                      {l.link.effect && <span>{l.link.effect}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        );
      case 'table':
        return (
          <>
            <p className={dmStyles.muted}>
              {data.table.mode === 'die' ? `d${data.table.sides ?? '?'} table` : 'List table'}, {data.table.rows.length} {data.table.rows.length === 1 ? 'row' : 'rows'}
            </p>
            {data.place && <div className={styles.itemRow}><span className={dmStyles.muted}>Found at</span>{noteLink(data.place)}</div>}
            <TableRoller table={data.table} onRoll={props.onRoll} />
          </>
        );
    }
  };

  const titleOf = (data: PlayCardData): string => {
    switch (data.type) {
      case 'encounter':
        return data.encounter.name;
      case 'thread':
        return data.thread.name;
      case 'table':
        return data.table.name;
      default:
        return data.note.title || 'Untitled';
    }
  };
  const dmOnlyOf = (data: PlayCardData): boolean => {
    switch (data.type) {
      case 'encounter':
        return visibilityOf(data.encounter) === 'dm';
      case 'thread':
        return data.thread.dmOnly;
      case 'table':
        return false;
      default:
        return visibilityOf(data.note) === 'dm';
    }
  };
  const kindLabel: Record<PlayCardData['type'], string> = { npc: 'NPC', place: 'Place', quest: 'Quest', faction: 'Faction', note: 'Note', encounter: 'Encounter', thread: 'Thread', table: 'Table' };

  return (
    <div className={styles.cardStack} data-testid="play-cards">
      {cards.length === 0 && <p className={styles.empty}>Open a result from the search to see its card here. Escape closes the top card.</p>}
      {cards.map((ref, i) => {
        const data = cardData(campaign, ref, { hideDmOnly });
        if (!data) return null;
        const pinned = pins.some((p) => sameRef(p, ref));
        const title = titleOf(data);
        return (
          <article
            key={`${ref.type}:${ref.id}`}
            ref={i === 0 ? topRef : undefined}
            tabIndex={-1}
            className={styles.panel}
            aria-label={`${kindLabel[data.type]} card: ${title}`}
            data-testid="play-card"
          >
            <div className={styles.panelHead}>
              <div>
                <h3 className={styles.panelTitle}>{title}</h3>
                <span className={dmStyles.muted}>{kindLabel[data.type]} </span>
                <DmOnlyMark visibility={dmOnlyOf(data)} />
              </div>
              <div className={dmStyles.row}>
                <button
                  type="button"
                  className={dmStyles.btn}
                  aria-pressed={pinned}
                  aria-label={`${pinned ? 'Unpin' : 'Pin'} ${title}`}
                  onClick={() => onTogglePin(ref, pinned)}
                >
                  {pinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                </button>
                <button type="button" className={dmStyles.btn} aria-label={`Close ${title}`} onClick={() => onClose(ref)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
            {body(data)}
          </article>
        );
      })}
    </div>
  );
}
