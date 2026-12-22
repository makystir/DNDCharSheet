/**
 * The current scene of the Play page: the place the party is at, with what is around it (parent, siblings, children,
 * routes with travel time), who is there by role, its menu, rumour tables, encounters, quests, factions and threads.
 * Everything is derived from the journal by sceneContext, so nothing is stored twice. Names are tappable: a place makes
 * it the scene, anything else opens a card. DM secrets are collapsed. All text is rendered as text, never HTML.
 *
 * Layout: a header (path on one line, Back and Clear, title with kind and tags, actions), the description with a
 * readable line length, then the sections in a grid that is one column in a narrow scene and two in a wide one
 * (the scene is its own container, see play.module.css). Sections with nothing in them are not drawn.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, Copy, Pin, PinOff, X } from 'lucide-react';
import type { DmNote, DmPlayRef } from '../../types/dm';
import type { PlaySceneContext } from '../../logic/dm-play-scene';
import { hasPlayerVersion, playerVersionText } from '../../logic/dm-player-copy';
import { MEMBERSHIP_ROLE_INFO } from '../../logic/dm-pack';
import { openFacts } from '../../logic/dm-play-scene';
import { visibilityOf } from '../../logic/dm-visibility';
import { PlaceFacts, PlaceKindText, PlaceTables, PlaceTagList } from './JournalPlaceFacts';
import { PlaceMenuView } from './PlaceMenuView';
import { DmOnlyMark, LinkBtn, Secrets, ThreadStateSelect } from './PlayCards';
import { Breadcrumb, ClampedText, Disclosure, KindIcon } from './PlayParts';
import { copyResultText, copyText } from './copyText';
import styles from './play.module.css';

/** Menu rows shown before Show all. */
const MENU_ROWS = 8;

interface SceneProps {
  ctx: PlaySceneContext | undefined;
  hasScene: boolean;
  hideDmOnly: boolean;
  canBack: boolean;
  /** The journal, for the player version of the place. */
  journal: DmNote[];
  pinned: boolean;
  onBack: () => void;
  onClear: () => void;
  onTogglePin: (placeId: string, pinned: boolean) => void;
  onMakeScene: (placeId: string) => void;
  onOpenRef: (ref: DmPlayRef) => void;
  /** Open the Encounter page on this encounter (the Play to Encounter link). */
  onOpenEncounterPage?: (encounterId: string) => void;
  onThreadState: (threadId: string, state: string) => void;
  onRoll?: (line: string) => void;
}

function PlaceChips({ title, places, onMakeScene }: { title: string; places: DmNote[]; onMakeScene: (id: string) => void }) {
  if (places.length === 0) return null;
  return (
    <section aria-label={title} className={styles.subGroup}>
      <h5 className={styles.subTitle}>{title}</h5>
      <ul className={styles.chipList}>
        {places.map((p) => (
          <li key={p.id}>
            <button type="button" className={styles.chipLink} aria-label={`Go to ${p.title}`} title={p.title} onClick={() => onMakeScene(p.id)}>
              <KindIcon type="place" size={12} />
              <span className={styles.chipText}>{p.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A hover or long-press hint for a person: who they are and the start of their notes. */
function quickCard(npc: DmNote, roleLabel: string | undefined): string {
  const body = npc.body.trim().replace(/\s+/g, ' ');
  const head = [npc.title, roleLabel ?? npc.role].filter(Boolean).join(', ');
  return body === '' ? head : `${head}: ${body.length > 160 ? `${body.slice(0, 160)}...` : body}`;
}

/** Copy player version: puts the player-safe text of the place on the clipboard (the same text the place card offers). */
function CopyPlayerVersion({ note, journal }: { note: DmNote; journal: DmNote[] }) {
  const [status, setStatus] = useState('');
  if (!hasPlayerVersion(note, journal)) return null;
  const copy = async () => setStatus(copyResultText(await copyText(playerVersionText(note, journal) ?? '')));
  return (
    <>
      <button
        type="button"
        className={styles.iconBtn}
        aria-label={`Copy the player version of ${note.title}`}
        title="Copy player version: the text the players may be told, without DM-only text"
        onClick={copy}
      >
        <Copy size={16} aria-hidden="true" />
      </button>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </span>
    </>
  );
}

interface SceneSection {
  key: string;
  title: string;
  node: ReactNode;
}

export function PlayScene({ ctx, hasScene, hideDmOnly, canBack, journal, pinned, onBack, onClear, onTogglePin, onMakeScene, onOpenRef, onOpenEncounterPage, onThreadState, onRoll }: SceneProps) {
  const baseId = useId();
  const noteRef = (id: string): DmPlayRef => ({ type: 'note', id });
  if (!ctx) {
    return (
      <section className={`${styles.panel} ${styles.scene}`} aria-label="Current scene" data-testid="play-scene">
        <h2 className={styles.panelTitle}>Current scene</h2>
        <p className={styles.empty}>
          {hasScene
            ? 'The scene place is gone or hidden.'
            : 'No scene yet. Search for a place and choose Make current scene to see its people, routes and neighbours here.'}
        </p>
        <div className={styles.actionRow}>
          {canBack && (
            <button type="button" className={styles.smallBtn} onClick={onBack}>
              Back
            </button>
          )}
          {hasScene && (
            <button type="button" className={styles.smallBtn} onClick={onClear}>
              Clear scene
            </button>
          )}
        </div>
      </section>
    );
  }
  const { place } = ctx;
  const { note: factsNote } = openFacts(place, hideDmOnly);
  const anchor = (key: string) => `${baseId}-${key}`;

  const sections: SceneSection[] = [];
  if (ctx.people.length > 0) {
    const count = ctx.people.reduce((n, g) => n + g.people.length, 0);
    sections.push({
      key: 'people',
      title: 'People here',
      node: (
        <Disclosure id="scene-people" title="People here" count={count} anchorId={anchor('people')}>
          {ctx.people.map((group) => (
            <div key={group.role} className={styles.subGroup}>
              <h5 className={styles.subTitle}>{MEMBERSHIP_ROLE_INFO[group.role].label}</h5>
              <ul className={styles.rows}>
                {group.people.map(({ npc, membership }, i) => (
                  <li key={`${npc.id}-${i}`} className={styles.personRow}>
                    <LinkBtn label={npc.title} name={`Open ${npc.title}`} title={quickCard(npc, membership.roleLabel)} onClick={() => onOpenRef(noteRef(npc.id))} />
                    {membership.roleLabel && <span className={styles.rowMuted}>{membership.roleLabel}</span>}
                    {membership.when && <span className={styles.rowMuted}>{membership.when}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Disclosure>
      ),
    });
  }
  if (place.menu) {
    sections.push({
      key: 'menu',
      title: 'Menu',
      node: (
        <div id={anchor('menu')}>
          <PlaceMenuView note={place} limit={MENU_ROWS} />
        </div>
      ),
    });
  }
  if (ctx.tables.length > 0) {
    sections.push({
      key: 'tables',
      title: 'Rumours and tables',
      node: (
        <Disclosure id="scene-tables" title="Rumours and tables" count={ctx.tables.length} anchorId={anchor('tables')}>
          <PlaceTables tables={ctx.tables} onRoll={onRoll} hideTitle />
        </Disclosure>
      ),
    });
  }
  if (ctx.parent || ctx.children.length > 0 || ctx.siblings.length > 0) {
    sections.push({
      key: 'around',
      title: 'Places around',
      node: (
        <Disclosure id="scene-around" title="Places around" anchorId={anchor('around')}>
          {ctx.parent && <PlaceChips title="Parent" places={[ctx.parent]} onMakeScene={onMakeScene} />}
          <PlaceChips title="Inside" places={ctx.children} onMakeScene={onMakeScene} />
          <PlaceChips title="Nearby (same parent)" places={ctx.siblings} onMakeScene={onMakeScene} />
        </Disclosure>
      ),
    });
  }
  if (ctx.routes.length > 0) {
    sections.push({
      key: 'routes',
      title: 'Routes',
      node: (
        <Disclosure id="scene-routes" title="Routes" count={ctx.routes.length} anchorId={anchor('routes')}>
          <ul className={styles.rows}>
            {ctx.routes.map(({ route, other, travelTime }) => (
              <li key={route.id} className={styles.personRow}>
                {other ? <LinkBtn label={other.title} name={`Go to ${other.title}`} onClick={() => onMakeScene(other.id)} /> : <span>Unknown place</span>}
                {route.name && <span>{route.name}</span>}
                <span className={styles.rowMuted}>{travelTime || 'No travel time listed'}</span>
              </li>
            ))}
          </ul>
        </Disclosure>
      ),
    });
  }
  if (ctx.encounters.length > 0) {
    sections.push({
      key: 'encounters',
      title: 'Encounters here',
      node: (
        <Disclosure id="scene-encounters" title="Encounters here" count={ctx.encounters.length} anchorId={anchor('encounters')}>
          <ul className={styles.rows}>
            {ctx.encounters.map((e) => (
              <li key={e.id} className={styles.personRow}>
                <KindIcon type="encounter" />
                <LinkBtn label={e.name} name={`Open ${e.name}`} onClick={() => onOpenRef({ type: 'encounter', id: e.id })} />
              </li>
            ))}
          </ul>
        </Disclosure>
      ),
    });
  }
  if (ctx.quests.length > 0) {
    sections.push({
      key: 'quests',
      title: 'Quests here',
      node: (
        <Disclosure id="scene-quests" title="Quests here" count={ctx.quests.length} anchorId={anchor('quests')}>
          <ul className={styles.rows}>
            {ctx.quests.map((q) => (
              <li key={q.id} className={styles.personRow}>
                <KindIcon type="quest" />
                <LinkBtn label={q.title} name={`Open ${q.title}`} onClick={() => onOpenRef(noteRef(q.id))} />
                <span className={styles.badge}>{q.status}</span>
              </li>
            ))}
          </ul>
        </Disclosure>
      ),
    });
  }
  if (ctx.factions.length > 0) {
    sections.push({
      key: 'factions',
      title: 'Factions here',
      node: (
        <Disclosure id="scene-factions" title="Factions here" count={ctx.factions.length} anchorId={anchor('factions')}>
          <ul className={styles.rows}>
            {ctx.factions.map(({ faction }) => (
              <li key={faction.id} className={styles.personRow}>
                <KindIcon type="faction" />
                <LinkBtn label={faction.title} name={`Open ${faction.title}`} onClick={() => onOpenRef(noteRef(faction.id))} />
              </li>
            ))}
          </ul>
        </Disclosure>
      ),
    });
  }
  if (ctx.threads.length > 0) {
    sections.push({
      key: 'threads',
      title: 'Story threads here',
      node: (
        <Disclosure id="scene-threads" title="Story threads here" count={ctx.threads.length} anchorId={anchor('threads')}>
          <ul className={styles.rows}>
            {ctx.threads.map((t) => (
              <li key={t.id} className={styles.personRow}>
                <KindIcon type="thread" />
                <LinkBtn label={t.name} name={`Open ${t.name}`} onClick={() => onOpenRef({ type: 'thread', id: t.id })} />
                <ThreadStateSelect thread={t} onChange={onThreadState} showName={false} />
              </li>
            ))}
          </ul>
        </Disclosure>
      ),
    });
  }
  const jump = (key: string) => {
    const el = document.getElementById(anchor(key));
    if (!el) return;
    el.querySelector('details')?.setAttribute('open', '');
    el.scrollIntoView?.({ block: 'start' });
    (el.querySelector('summary') ?? el.querySelector('h3'))?.focus?.();
  };
  const kind = place.placeKind;
  const tags = place.tags ?? [];
  return (
    <section className={`${styles.panel} ${styles.scene}`} aria-label="Current scene" data-testid="play-scene">
      <header className={styles.sceneHead}>
        <div className={styles.sceneNav}>
          <Breadcrumb
            crumbs={ctx.breadcrumb}
            currentId={place.id}
            label="Where this is"
            verb="Go to"
            onGo={onMakeScene}
          />
          <div className={styles.iconRow}>
            <button type="button" className={styles.iconBtn} onClick={onBack} disabled={!canBack} aria-label="Back" title="Back to the previous scene (Alt+Left)">
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <button type="button" className={styles.iconBtn} onClick={onClear} aria-label="Clear scene" title="Clear scene">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={styles.titleRow}>
          <h2 className={styles.panelTitle}>{place.title}</h2>
          {kind && <PlaceKindText kind={kind} />}
          {tags.length > 0 && <PlaceTagList tags={tags} className={styles.tagList} />}
          <DmOnlyMark visibility={visibilityOf(place)} />
          <div className={styles.titleActions}>
            {onOpenEncounterPage && ctx.encounters.length > 0 && (
              <button
                type="button"
                className={styles.smallBtn}
                data-testid="open-encounter"
                title={ctx.encounters.length === 1 ? `Run ${ctx.encounters[0].name} on the Encounter page` : 'Run an encounter from this place on the Encounter page'}
                onClick={() => onOpenEncounterPage(ctx.encounters[0].id)}
              >
                Open Encounter
              </button>
            )}
            <CopyPlayerVersion note={place} journal={journal} />
            <button
              type="button"
              className={styles.iconBtn}
              aria-pressed={pinned}
              aria-label={`${pinned ? 'Unpin' : 'Pin'} ${place.title}`}
              title={pinned ? 'Unpin this place' : 'Pin this place'}
              onClick={() => onTogglePin(place.id, pinned)}
            >
              {pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>
      {(place.body || factsNote.aliases?.length || factsNote.mobile || factsNote.availability || factsNote.roomTemplate) && (
        <section aria-label="Description" className={styles.description}>
          {place.body && <ClampedText text={place.body} />}
          <PlaceFacts note={factsNote} headline />
        </section>
      )}
      {sections.length >= 4 && (
        <nav className={styles.jumpNav} aria-label="Scene sections">
          {sections.map((s) => (
            <button key={s.key} type="button" className={styles.jumpChip} onClick={() => jump(s.key)}>
              {s.title}
            </button>
          ))}
        </nav>
      )}
      <div className={styles.sections}>
        {sections.map((s) => (
          <div key={s.key} className={styles.gridItem}>
            {s.node}
          </div>
        ))}
        {ctx.dmOnlySecrets.length > 0 && (
          <div className={`${styles.gridItem} ${styles.spanAll}`}>
            <Secrets secrets={ctx.dmOnlySecrets} />
          </div>
        )}
      </div>
    </section>
  );
}
