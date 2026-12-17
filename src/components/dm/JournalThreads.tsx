/**
 * Story threads, routes and faction presence in the Journal (campaign pack format 1.1, group 4).
 *
 * - ThreadsPanel: every thread of the campaign, its states with a control to change the current one (each change is
 *   logged with the time and can be undone), and every entry that links to it with the effect text.
 * - ThreadLinksView: the threads one entry links to, with their current state.
 * - RoutesView, FactionsHere, FactionPresence: routes of a place, factions present at a place, and a faction's presence.
 *
 * Nothing here is a calculated total, so there is no breakdown. Threads are the DM's own bookkeeping: there is no game rule
 * involved and nothing here is part of the player copy.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useState } from 'react';
import { GitBranch } from 'lucide-react';
import type { DmCampaign, DmEncounter, DmNote, DmRoute, DmThread, DmThreadLink } from '../../types/dm';
import type { DmApi } from './dmApi';
import { clockNow } from '../../logic/dm-mode';
import {
  PRESENCE_KIND_INFO,
  THREAD_LIMITS,
  canLinkThread,
  deleteThread,
  factionsHere,
  linkedEntities,
  newThread,
  removeThreadLink,
  routeLabel,
  routesOf,
  routesOfPlace,
  saveThread,
  setThreadLink,
  setThreadState,
  stateStep,
  threadsOf,
  threadsOfEntry,
  undoThreadState,
  type LinkedEntity,
  type ThreadTarget,
  type ThreadTargetType,
} from '../../logic/dm-threads';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './dm.module.css';
import jr from './journal.module.css';

const TARGET_LABEL: Record<ThreadTargetType, string> = {
  place: 'Place',
  npc: 'NPC',
  quest: 'Quest',
  faction: 'Faction',
  encounter: 'Encounter',
  route: 'Route',
};

/** The current state of a thread, with a tooltip that gives the thread's kind, place in the order and description. */
export function ThreadStateText({ thread }: { thread: DmThread }) {
  const sections = [
    { label: 'Kind', text: thread.kind },
    { label: 'State', text: `${thread.currentState} (${stateStep(thread)}). All states in order: ${thread.states.join(', ')}.` },
  ];
  if (thread.description.trim() !== '') sections.push({ label: 'What it is', text: thread.description });
  return (
    <ContentTooltip className={jr.factTrigger} content={{ title: thread.name, sections }} ariaLabel={`About ${thread.name}: ${thread.currentState}`}>
      {thread.currentState}
    </ContentTooltip>
  );
}

interface LinksViewProps {
  campaign: Pick<DmCampaign, 'ext'>;
  links: readonly DmThreadLink[] | undefined;
  onOpenThread?: (id: string) => void;
  /** Test id of the section (a route inside a place uses its own). */
  testId?: string;
}

/** "Story threads" on an entry: each linked thread, its current state, the link's note and its effect. */
export function ThreadLinksView({ campaign, links, onOpenThread, testId = 'thread-links' }: LinksViewProps) {
  const items = threadsOfEntry(campaign, links);
  if (items.length === 0) return null;
  return (
    <section aria-label="Story threads" data-testid={testId}>
      <h3 className={jr.sectionTitle}>Story threads</h3>
      <ul className={styles.stack}>
        {items.map(({ thread, link }) => (
          <li key={thread.id} className={styles.stack}>
            <div className={styles.row}>
              {onOpenThread ? (
                <button type="button" className={jr.link} onClick={() => onOpenThread(thread.id)} aria-label={`Open thread ${thread.name}`}>
                  {thread.name}
                </button>
              ) : (
                <strong>{thread.name}</strong>
              )}
              <span className={styles.muted}>{thread.kind}:</span>
              <ThreadStateText thread={thread} />
            </div>
            {link.note ? <div className={styles.muted}>{link.note}</div> : null}
            {link.effect ? (
              <div>
                <span className={styles.muted}>Effect: </span>
                {link.effect}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Routes" on a place: the roads that start or end here, with the place at the other end. */
export function RoutesView({ campaign, place, onOpen, onOpenThread }: { campaign: DmCampaign; place: DmNote; onOpen: (id: string) => void; onOpenThread?: (id: string) => void }) {
  if (place.kind !== 'location') return null;
  const routes = routesOfPlace(campaign, place.id);
  if (routes.length === 0) return null;
  return (
    <section aria-label="Routes" data-testid="place-routes">
      <h3 className={jr.sectionTitle}>Routes</h3>
      <ul className={styles.stack}>
        {routes.map(({ route, other }) => (
          <li key={route.id} className={styles.stack}>
            <div className={styles.row}>
              {route.name ? <strong>{route.name}</strong> : null}
              {other ? (
                <button type="button" className={jr.link} onClick={() => onOpen(other.id)} aria-label={`Open ${other.title}`}>
                  {route.name ? `to ${other.title}` : other.title}
                </button>
              ) : (
                <span className={styles.muted}>to a place that no longer exists</span>
              )}
              {route.travelTime || route.travelDays !== undefined ? (
                <span className={styles.muted}>{route.travelTime ?? `${route.travelDays} ${route.travelDays === 1 ? 'day' : 'days'}`}</span>
              ) : null}
              {route.terrain ? <span className={styles.muted}>{route.terrain}</span> : null}
            </div>
            {route.notes ? <div className={jr.body}>{route.notes}</div> : null}
            <ThreadLinksView campaign={campaign} links={route.threadLinks} onOpenThread={onOpenThread} testId="route-thread-links" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Factions here" on a place: the factions present, how, and the NPC who is their agent when given. */
export function FactionsHere({ place, journal, onOpen }: { place: DmNote; journal: DmNote[]; onOpen: (id: string) => void }) {
  const here = factionsHere(journal, place);
  if (here.length === 0) return null;
  return (
    <section aria-label="Factions here" data-testid="factions-here">
      <h3 className={jr.sectionTitle}>Factions here</h3>
      <ul className={styles.stack}>
        {here.map(({ faction, presence, npc }, i) => (
          <li key={`${faction.id}-${i}`} className={styles.row}>
            <button type="button" className={jr.link} onClick={() => onOpen(faction.id)} aria-label={`Open ${faction.title}`}>
              {faction.title}
            </button>
            <PresenceKindText kind={presence.kind} />
            {npc ? (
              <button type="button" className={jr.link} onClick={() => onOpen(npc.id)} aria-label={`Open ${npc.title}`}>
                {npc.title}
              </button>
            ) : null}
            {presence.note ? <span className={styles.muted}>{presence.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PresenceKindText({ kind }: { kind: keyof typeof PRESENCE_KIND_INFO }) {
  const info = PRESENCE_KIND_INFO[kind];
  return (
    <ContentTooltip className={jr.factTrigger} content={{ title: info.label, sections: [{ label: 'What it is', text: info.description }] }} ariaLabel={`About ${info.label}`}>
      {info.label}
    </ContentTooltip>
  );
}

/** "Presence" on a faction: each place it is present at, how, and the agent. */
export function FactionPresence({ note, journal, onOpen }: { note: DmNote; journal: DmNote[]; onOpen: (id: string) => void }) {
  if (note.kind !== 'faction') return null;
  const rows = (note.presence ?? []).flatMap((p) => {
    const place = journal.find((n) => n.id === p.placeId && n.kind === 'location');
    return place ? [{ p, place, npc: p.npcId ? journal.find((n) => n.id === p.npcId && n.kind === 'npc') : undefined }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <section aria-label="Presence" data-testid="faction-presence">
      <h3 className={jr.sectionTitle}>Presence</h3>
      <ul className={styles.stack}>
        {rows.map(({ p, place, npc }, i) => (
          <li key={`${place.id}-${i}`} className={styles.row}>
            <button type="button" className={jr.link} onClick={() => onOpen(place.id)} aria-label={`Open ${place.title}`}>
              {place.title}
            </button>
            <PresenceKindText kind={p.kind} />
            {npc ? (
              <button type="button" className={jr.link} onClick={() => onOpen(npc.id)} aria-label={`Open ${npc.title}`}>
                {npc.title}
              </button>
            ) : null}
            {p.note ? <span className={styles.muted}>{p.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where an encounter or quest happens: its places and timing, as one line each. Used by the Journal and the Encounter page. */
export function PlacesAndTiming({ places, timing, onOpen, label }: { places: DmNote[]; timing?: string; onOpen?: (id: string) => void; label?: string }) {
  if (places.length === 0 && !timing) return null;
  return (
    <dl className={styles.stack} data-testid="places-timing">
      {places.length > 0 && (
        <div className={styles.row}>
          <dt className={styles.fieldLabel}>{label ?? (places.length === 1 ? 'Place' : 'Places')}</dt>
          <dd className={styles.row}>
            {places.map((p) =>
              onOpen ? (
                <button key={p.id} type="button" className={jr.link} onClick={() => onOpen(p.id)} aria-label={`Open ${p.title}`}>
                  {p.title}
                </button>
              ) : (
                <span key={p.id}>{p.title}</span>
              ),
            )}
          </dd>
        </div>
      )}
      {timing ? (
        <div className={styles.row}>
          <dt className={styles.fieldLabel}>Timing</dt>
          <dd data-testid="timing">{timing}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** The place titles and timing of an encounter as one muted line of the encounter list ("at The Rusty Anchor, The cellar, night 2"). */
export function EncounterWhere({ campaign, encounter }: { campaign: DmCampaign; encounter: DmEncounter }) {
  const ids = [encounter.placeId, ...(encounter.placeIds ?? [])].filter((x): x is string => x !== undefined);
  const titles = ids.flatMap((id) => campaign.journal.filter((n) => n.id === id && n.kind === 'location').map((n) => n.title));
  const parts = [...(titles.length > 0 ? [`at ${titles.join(', ')}`] : []), ...(encounter.timing ? [encounter.timing] : [])];
  if (parts.length === 0) return null;
  return (
    <span className={styles.muted} data-testid="encounter-where">
      {' '}
      ({parts.join(', ')})
    </span>
  );
}

/** The story threads, routes and places of one encounter, for the Encounter page. */
export function EncounterContext({ campaign, encounter }: { campaign: DmCampaign; encounter: DmEncounter }) {
  const ids = [encounter.placeId, ...(encounter.placeIds ?? [])].filter((x): x is string => x !== undefined);
  const places = ids.flatMap((id) => campaign.journal.filter((n) => n.id === id && n.kind === 'location'));
  if (places.length === 0 && !encounter.timing && threadsOfEntry(campaign, encounter.threadLinks).length === 0) return null;
  return (
    <section aria-label="Where and when" data-testid="encounter-context">
      <PlacesAndTiming places={places} timing={encounter.timing} />
      <ThreadLinksView campaign={campaign} links={encounter.threadLinks} />
    </section>
  );
}

// ------------------------------------------------------------------ panel

const fmtTime = (at: number): string => (at > 0 ? new Date(at).toLocaleString() : 'unknown time');

interface PanelProps {
  dm: DmApi;
  campaign: DmCampaign;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenNote: (id: string) => void;
  onNotify: (text: string) => void;
}

/** Every story thread of the campaign: pick one to see and change its state and to see what links to it. */
export function ThreadsPanel({ dm, campaign, selectedId, onSelect, onOpenNote, onNotify }: PanelProps) {
  const threads = threadsOf(campaign);
  const selected = threads.find((t) => t.id === selectedId);
  const create = () => {
    if (threads.length >= THREAD_LIMITS.threadsMax) {
      onNotify(`A campaign holds up to ${THREAD_LIMITS.threadsMax} story threads.`);
      return;
    }
    const id = crypto.randomUUID();
    dm.update((d) => saveThread(d, campaign.id, newThread(id), clockNow()));
    onSelect(id);
  };
  return (
    <Card>
      <div className={styles.stack} data-testid="threads-panel">
        <SectionHeader icon={GitBranch} title="Story threads" />
        <p className={styles.muted}>
          A thread is anything you follow over time: a secret, an ember, a countdown, a rumour. It has ordered states and one current state. Entries link to it, so
          you can see what it touches.
        </p>
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={create}>
            New thread
          </button>
        </div>
        {threads.length === 0 ? (
          <p className={styles.muted}>No story threads yet. Import a pack that has threads, or press New thread.</p>
        ) : (
          <ul className={styles.chips} aria-label="Story threads">
            {threads.map((t) => (
              <li key={t.id}>
                <button type="button" className={t.id === selectedId ? styles.btnPrimary : styles.btn} aria-pressed={t.id === selectedId} onClick={() => onSelect(t.id === selectedId ? null : t.id)}>
                  {t.name} · {t.currentState}
                </button>
              </li>
            ))}
          </ul>
        )}
        {selected && <ThreadDetail key={selected.id} dm={dm} campaign={campaign} thread={selected} onOpenNote={onOpenNote} onDeleted={() => onSelect(null)} />}
      </div>
    </Card>
  );
}

function ThreadDetail({ dm, campaign, thread, onOpenNote, onDeleted }: { dm: DmApi; campaign: DmCampaign; thread: DmThread; onOpenNote: (id: string) => void; onDeleted: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const linked = linkedEntities(campaign, thread.id);
  const history = thread.history ?? [];
  const update = dm.update;
  return (
    <article className={jr.note} aria-label={`${thread.name} thread`} data-testid="thread-detail">
      <header className={jr.noteHead}>
        <div>
          <h3 className={jr.noteTitle}>{thread.name}</h3>
          <div className={styles.muted}>
            <ContentTooltip
              className={jr.factTrigger}
              content={{ title: `Kind: ${thread.kind}`, sections: [{ label: 'What it is', text: 'A free label the pack or you chose, such as secret, ember, clock or rumour. The app treats every kind the same.' }] }}
              ariaLabel={`About the kind ${thread.kind}`}
            >
              {thread.kind}
            </ContentTooltip>
            {thread.dmOnly ? ' · DM only' : ' · Not a DM secret'}
          </div>
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
            {editing ? 'Close editor' : 'Edit'}
          </button>
          <button type="button" className={styles.btnDanger} onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        </div>
      </header>

      {confirmDelete && (
        <div className={styles.row} role="alert">
          <span>
            Delete "{thread.name}"? Its {linked.length} {linked.length === 1 ? 'link is' : 'links are'} removed too.
          </span>
          <button
            type="button"
            className={styles.btnDanger}
            onClick={() => {
              update((d) => deleteThread(d, campaign.id, thread.id, clockNow()));
              onDeleted();
            }}
          >
            Yes, delete
          </button>
          <button type="button" className={styles.btn} onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
        </div>
      )}

      {editing && <ThreadEditor dm={dm} campaignId={campaign.id} thread={thread} />}

      {thread.description.trim() !== '' && <div className={jr.body}>{thread.description}</div>}

      <section aria-label="State">
        <h4 className={jr.sectionTitle}>State</h4>
        <div className={styles.row} role="group" aria-label={`State of ${thread.name}`}>
          {thread.states.map((s) => (
            <button
              key={s}
              type="button"
              className={s === thread.currentState ? styles.btnPrimary : styles.btn}
              aria-pressed={s === thread.currentState}
              onClick={() => update((d) => setThreadState(d, campaign.id, thread.id, s, clockNow()))}
            >
              {s}
            </button>
          ))}
          <button type="button" className={styles.btn} disabled={history.length === 0} onClick={() => update((d) => undoThreadState(d, campaign.id, thread.id, clockNow()))}>
            Undo last change
          </button>
        </div>
        {history.length > 0 && (
          <ol className={styles.stack} aria-label="History" data-testid="thread-history">
            {[...history].reverse().map((h, i) => (
              <li key={`${h.at}-${i}`} className={styles.muted}>
                {fmtTime(h.at)}: {h.from} to {h.to}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="Linked entries" data-testid="thread-linked">
        <h4 className={jr.sectionTitle}>Linked entries</h4>
        {linked.length === 0 ? (
          <p className={styles.muted}>Nothing links to this thread yet.</p>
        ) : (
          <ul className={styles.stack}>
            {linked.map((l) => (
              <LinkedRow key={`${l.type}-${l.id}`} l={l} onOpenNote={onOpenNote} onRemove={() => update((d) => removeThreadLink(d, campaign.id, { type: l.type, id: l.id }, thread.id, clockNow()))} />
            ))}
          </ul>
        )}
        <LinkForm dm={dm} campaign={campaign} thread={thread} />
      </section>
    </article>
  );
}

function LinkedRow({ l, onOpenNote, onRemove }: { l: LinkedEntity; onOpenNote: (id: string) => void; onRemove: () => void }) {
  const isNote = l.type !== 'encounter' && l.type !== 'route';
  return (
    <li className={styles.stack}>
      <div className={styles.row}>
        <span className={styles.muted}>{TARGET_LABEL[l.type]}</span>
        {isNote ? (
          <button type="button" className={jr.link} onClick={() => onOpenNote(l.id)} aria-label={`Open ${l.title}`}>
            {l.title}
          </button>
        ) : (
          <strong>{l.title}</strong>
        )}
        <button type="button" className={styles.btn} onClick={onRemove} aria-label={`Remove the link from ${l.title}`}>
          Remove link
        </button>
      </div>
      {l.link.note ? <div className={styles.muted}>{l.link.note}</div> : null}
      {l.link.effect ? (
        <div>
          <span className={styles.muted}>Effect: </span>
          {l.link.effect}
        </div>
      ) : null}
    </li>
  );
}

function ThreadEditor({ dm, campaignId, thread }: { dm: DmApi; campaignId: string; thread: DmThread }) {
  const [name, setName] = useState(thread.name);
  const [kind, setKind] = useState(thread.kind);
  const [description, setDescription] = useState(thread.description);
  const [states, setStates] = useState(thread.states.join(', '));
  const [dmOnly, setDmOnly] = useState(thread.dmOnly);
  const save = () => {
    const list = states.split(',');
    dm.update((d) => saveThread(d, campaignId, { ...thread, name, kind, description, states: list, dmOnly }, clockNow()));
  };
  return (
    <form
      className={styles.formGrid}
      aria-label={`Edit ${thread.name}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Name</span>
        <input className={styles.input} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={`${styles.field} ${styles.fieldMd}`}>
        <span className={styles.fieldLabel}>Kind</span>
        <input className={styles.input} value={kind} maxLength={THREAD_LIMITS.kindMax} onChange={(e) => setKind(e.target.value)} placeholder="secret, ember, clock" />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>States in order, separated by commas (2 to {THREAD_LIMITS.statesMax})</span>
        <input className={styles.input} value={states} onChange={(e) => setStates(e.target.value)} placeholder="Hidden, Hinted, Found" />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Description</span>
        <textarea className={styles.textarea} value={description} maxLength={THREAD_LIMITS.descriptionMax} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className={styles.row}>
        <input type="checkbox" checked={dmOnly} onChange={(e) => setDmOnly(e.target.checked)} />
        <span>DM only (a secret of yours)</span>
      </label>
      <div className={styles.row}>
        <button type="submit" className={styles.btnPrimary}>
          Save thread
        </button>
      </div>
    </form>
  );
}

/** Link an entry to the thread, or change the note and effect of an existing link. */
function LinkForm({ dm, campaign, thread }: { dm: DmApi; campaign: DmCampaign; thread: DmThread }) {
  const [target, setTarget] = useState('');
  const [note, setNote] = useState('');
  const [effect, setEffect] = useState('');
  const options: { value: string; label: string }[] = [
    ...campaign.journal.filter(canLinkThread).map((n) => ({ value: `${n.kind === 'location' ? 'place' : n.kind}:${n.id}`, label: `${n.kind === 'location' ? 'Place' : n.kind === 'npc' ? 'NPC' : n.kind === 'quest' ? 'Quest' : 'Faction'}: ${n.title}` })),
    ...campaign.encounters.map((e) => ({ value: `encounter:${e.id}`, label: `Encounter: ${e.name}` })),
    ...routesOf(campaign).map((r: DmRoute) => ({ value: `route:${r.id}`, label: `Route: ${routeLabel(r, campaign.journal)}` })),
  ];
  const submit = () => {
    const at = target.indexOf(':');
    if (at < 0) return;
    const t: ThreadTarget = { type: target.slice(0, at) as ThreadTargetType, id: target.slice(at + 1) };
    dm.update((d) => setThreadLink(d, campaign.id, t, { threadId: thread.id, note, effect }, clockNow()));
    setNote('');
    setEffect('');
  };
  return (
    <form
      className={styles.formGrid}
      aria-label="Link an entry to this thread"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Link an entry</span>
        <select className={styles.input} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">{options.length === 0 ? 'No entries to link yet' : 'Choose an entry'}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Note (how it touches the thread)</span>
        <input className={styles.input} value={note} maxLength={THREAD_LIMITS.linkNoteMax} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Effect (what happens as the thread changes)</span>
        <input className={styles.input} value={effect} maxLength={THREAD_LIMITS.effectMax} onChange={(e) => setEffect(e.target.value)} placeholder="the chapel window cracks when this reaches Dead" />
      </label>
      <div className={styles.row}>
        <button type="submit" className={styles.btn} disabled={target === ''}>
          Link entry
        </button>
      </div>
    </form>
  );
}
