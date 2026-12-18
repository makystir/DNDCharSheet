/**
 * The Play page card stack: one card per opened entry (NPC, place, encounter, quest, faction, thread, table or note),
 * newest first. Every card has Pin and Close; the newest takes focus when it opens. All text from the journal is
 * rendered as React text, never HTML. The DM's own bookkeeping: no game rule and no calculated total here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Lock, Pin, PinOff, X } from 'lucide-react';
import type { DmCampaign, DmData, DmNote, DmPlayRef, DmThread, DmVisibility } from '../../types/dm';
import { cardData, openFacts } from '../../logic/dm-play-scene';
import type { PlayCardData } from '../../logic/dm-play-scene';
import { rollLine, rollTable } from '../../logic/dm-tables';
import type { TableRollResult } from '../../logic/dm-tables';
import { createDefaultRng } from '../../logic/random';
import { MEMBERSHIP_ROLE_INFO } from '../../logic/dm-pack';
import { visibilityOf } from '../../logic/dm-visibility';
import { PlayerVersion } from './PlayerVersion';
import { Breadcrumb, ClampedText, KindIcon, RichText } from './PlayParts';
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
export function LinkBtn({ label, onClick, name, title }: { label: string; onClick: () => void; name?: string; title?: string }) {
  return (
    <button type="button" className={styles.linkBtn} onClick={onClick} aria-label={name} title={title}>
      {label}
    </button>
  );
}

/** The state control of a thread: each change is logged with its time by setThreadState and can be undone on the Journal page. */
export function ThreadStateSelect({ thread, onChange, showName = true }: { thread: DmThread; onChange: (threadId: string, state: string) => void; showName?: boolean }) {
  return (
    <label className={styles.itemRow}>
      <span className={showName ? dmStyles.muted : styles.srOnly}>State of {thread.name}</span>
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
        <RichText key={i} text={s} />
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
  /** The place that is the current scene, if any. Its card does not repeat the scene's text. */
  sceneId?: string;
  /** Bring the scene panel into view (the narrow layout shows one panel at a time). */
  onShowScene?: () => void;
}

export function PlayCards(props: CardsProps) {
  const { campaign, cards, pins, hideDmOnly, sceneId, onClose, onTogglePin } = props;
  const topRef = useRef<HTMLElement>(null);
  // The newest card is open. An older card is one line until its header is clicked (and stays as the DM left it).
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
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
            {n.body && <ClampedText text={n.body} />}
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
        // The scene panel already shows this place in full, so its card says so instead of repeating the text.
        if (data.note.id === sceneId) {
          return (
            <div className={styles.actionRow}>
              <span className={styles.rowMuted}>This is the current scene. Its description, people and routes are in the scene panel.</span>
              {props.onShowScene && (
                <button type="button" className={styles.smallBtn} onClick={props.onShowScene}>
                  Show scene
                </button>
              )}
            </div>
          );
        }
        return (
          <>
            <Breadcrumb crumbs={data.breadcrumb} currentId={data.note.id} label="Where it is" verb="Open" onGo={(id) => props.onOpenRef(note(id))} />
            <div className={styles.actionRow}>
              <button type="button" className={styles.smallBtnPrimary} onClick={() => props.onMakeScene(data.note.id)}>
                Make current scene
              </button>
            </div>
            {data.note.body && <ClampedText text={data.note.body} />}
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
            {data.note.body && <ClampedText text={data.note.body} />}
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
            {data.note.body && <ClampedText text={data.note.body} />}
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
        return data.note.body ? <ClampedText text={data.note.body} /> : <p className={styles.empty}>This note is empty.</p>;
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
            {data.thread.description && <ClampedText text={data.thread.description} />}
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
        const key = `${ref.type}:${ref.id}`;
        const pinned = pins.some((p) => sameRef(p, ref));
        const title = titleOf(data);
        const expanded = i === 0 || expandedKeys[key] === true;
        const bodyId = `play-card-body-${ref.type}-${ref.id}`;
        const heading = (
          <>
            <KindIcon type={data.type} />
            <span className={styles.cardTitle}>{title}</span>
            <span className={styles.rowMuted}>{kindLabel[data.type]}</span>
            <DmOnlyMark visibility={dmOnlyOf(data)} />
          </>
        );
        return (
          <article
            key={key}
            ref={i === 0 ? topRef : undefined}
            tabIndex={-1}
            className={`${styles.panel} ${expanded ? '' : styles.cardCollapsed}`}
            aria-label={`${kindLabel[data.type]} card: ${title}`}
            data-testid="play-card"
          >
            <div className={styles.cardHead}>
              <h3 className={styles.cardHeading}>
                {i === 0 ? (
                  <span className={styles.cardToggle}>{heading}</span>
                ) : (
                  <button
                    type="button"
                    className={styles.cardToggle}
                    aria-expanded={expanded}
                    aria-controls={bodyId}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} ${kindLabel[data.type]} card: ${title}`}
                    onClick={() => setExpandedKeys((cur) => ({ ...cur, [key]: !expanded }))}
                  >
                    {expanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                    {heading}
                  </button>
                )}
              </h3>
              <div className={styles.iconRow}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-pressed={pinned}
                  aria-label={`${pinned ? 'Unpin' : 'Pin'} ${title}`}
                  title={pinned ? 'Unpin' : 'Pin'}
                  onClick={() => onTogglePin(ref, pinned)}
                >
                  {pinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                </button>
                <button type="button" className={styles.iconBtn} aria-label={`Close ${title}`} title="Close" onClick={() => onClose(ref)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div id={bodyId} className={styles.cardBody} hidden={!expanded}>
              {body(data)}
            </div>
          </article>
        );
      })}
    </div>
  );
}