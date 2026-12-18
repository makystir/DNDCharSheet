/**
 * The current scene of the Play page: the place the party is at, with what is around it (parent, siblings, children,
 * routes with travel time), who is there by role, its menu, rumour tables, encounters, quests, factions and threads.
 * Everything is derived from the journal by sceneContext, so nothing is stored twice. Names are tappable: a place makes
 * it the scene, anything else opens a card. DM secrets are collapsed. All text is rendered as text, never HTML.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import type { DmNote, DmPlayRef } from '../../types/dm';
import type { PlaySceneContext } from '../../logic/dm-play-scene';
import { MEMBERSHIP_ROLE_INFO } from '../../logic/dm-pack';
import { openFacts } from '../../logic/dm-play-scene';
import { visibilityOf } from '../../logic/dm-visibility';
import { PlaceFacts, PlaceTables } from './JournalPlaceFacts';
import { PlaceMenuView } from './PlaceMenuView';
import { DmOnlyMark, LinkBtn, Secrets, ThreadStateSelect } from './PlayCards';
import dmStyles from './dm.module.css';
import styles from './play.module.css';

interface SceneProps {
  ctx: PlaySceneContext | undefined;
  hasScene: boolean;
  hideDmOnly: boolean;
  canBack: boolean;
  onBack: () => void;
  onClear: () => void;
  onMakeScene: (placeId: string) => void;
  onOpenRef: (ref: DmPlayRef) => void;
  onThreadState: (threadId: string, state: string) => void;
  onRoll?: (line: string) => void;
}

function PlaceLinks({ title, places, onMakeScene }: { title: string; places: DmNote[]; onMakeScene: (id: string) => void }) {
  if (places.length === 0) return null;
  return (
    <section aria-label={title}>
      <h4 className={styles.sectionTitle}>{title}</h4>
      <ul className={styles.linkList}>
        {places.map((p) => (
          <li key={p.id}>
            <LinkBtn label={p.title} name={`Go to ${p.title}`} onClick={() => onMakeScene(p.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PlayScene({ ctx, hasScene, hideDmOnly, canBack, onBack, onClear, onMakeScene, onOpenRef, onThreadState, onRoll }: SceneProps) {
  const noteRef = (id: string): DmPlayRef => ({ type: 'note', id });
  if (!ctx) {
    return (
      <section className={styles.panel} aria-label="Current scene" data-testid="play-scene">
        <h2 className={styles.panelTitle}>Current scene</h2>
        <p className={styles.empty}>
          {hasScene
            ? 'The scene place is gone or hidden.'
            : 'No scene yet. Search for a place and choose Make current scene to see its people, routes and neighbours here.'}
        </p>
        <div className={dmStyles.row}>
          {canBack && (
            <button type="button" className={dmStyles.btn} onClick={onBack}>
              Back
            </button>
          )}
          {hasScene && (
            <button type="button" className={dmStyles.btn} onClick={onClear}>
              Clear scene
            </button>
          )}
        </div>
      </section>
    );
  }
  const { place } = ctx;
  const { note: factsNote } = openFacts(place, hideDmOnly);
  return (
    <section className={styles.panel} aria-label="Current scene" data-testid="play-scene">
      <div className={styles.panelHead}>
        <div>
          <h2 className={styles.panelTitle}>{place.title}</h2>
          <DmOnlyMark visibility={visibilityOf(place)} />
        </div>
        <div className={dmStyles.row}>
          <button type="button" className={dmStyles.btn} onClick={onBack} disabled={!canBack} title="Back to the previous scene (Alt+Left)">
            Back
          </button>
          <button type="button" className={dmStyles.btn} onClick={onClear}>
            Clear scene
          </button>
        </div>
      </div>
      <ul className={styles.crumbs} aria-label="Where this is">
        {ctx.breadcrumb.map((b, i) => (
          <li key={b.id}>
            {i > 0 && (
              <span className={styles.crumbSep} aria-hidden="true">
                {' > '}
              </span>
            )}
            {b.id === place.id ? <strong aria-current="location">{b.title}</strong> : <LinkBtn label={b.title} name={`Go to ${b.title}`} onClick={() => onMakeScene(b.id)} />}
          </li>
        ))}
      </ul>
      {place.body && <p className={styles.body}>{place.body}</p>}
      <PlaceFacts note={factsNote} />
      <Secrets secrets={ctx.dmOnlySecrets} />
      {ctx.parent && <PlaceLinks title="Parent" places={[ctx.parent]} onMakeScene={onMakeScene} />}
      <PlaceLinks title="Inside" places={ctx.children} onMakeScene={onMakeScene} />
      <PlaceLinks title="Nearby (same parent)" places={ctx.siblings} onMakeScene={onMakeScene} />
      {ctx.routes.length > 0 && (
        <section aria-label="Routes">
          <h4 className={styles.sectionTitle}>Routes</h4>
          <ul className={dmStyles.stack}>
            {ctx.routes.map(({ route, other, travelTime }) => (
              <li key={route.id} className={styles.itemRow}>
                {other ? <LinkBtn label={other.title} name={`Go to ${other.title}`} onClick={() => onMakeScene(other.id)} /> : <span>Unknown place</span>}
                {route.name && <span>{route.name}</span>}
                <span className={dmStyles.muted}>{travelTime || 'No travel time listed'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ctx.people.length > 0 && (
        <section aria-label="People here">
          <h4 className={styles.sectionTitle}>People here</h4>
          {ctx.people.map((group) => (
            <div key={group.role}>
              <h5 className={dmStyles.muted}>{MEMBERSHIP_ROLE_INFO[group.role].label}</h5>
              <ul className={styles.linkList}>
                {group.people.map(({ npc, membership }, i) => (
                  <li key={`${npc.id}-${i}`} className={styles.itemRow}>
                    <LinkBtn label={npc.title} name={`Open ${npc.title}`} onClick={() => onOpenRef(noteRef(npc.id))} />
                    {membership.roleLabel && <span className={dmStyles.muted}>{membership.roleLabel}</span>}
                    {membership.when && <span className={dmStyles.muted}>{membership.when}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      <PlaceMenuView note={place} />
      <PlaceTables tables={ctx.tables} onRoll={onRoll} />
      {ctx.encounters.length > 0 && (
        <section aria-label="Encounters here">
          <h4 className={styles.sectionTitle}>Encounters here</h4>
          <ul className={styles.linkList}>
            {ctx.encounters.map((e) => (
              <li key={e.id}>
                <LinkBtn label={e.name} name={`Open ${e.name}`} onClick={() => onOpenRef({ type: 'encounter', id: e.id })} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {ctx.quests.length > 0 && (
        <section aria-label="Quests here">
          <h4 className={styles.sectionTitle}>Quests here</h4>
          <ul className={styles.linkList}>
            {ctx.quests.map((q) => (
              <li key={q.id} className={styles.itemRow}>
                <LinkBtn label={q.title} name={`Open ${q.title}`} onClick={() => onOpenRef(noteRef(q.id))} />
                <span className={dmStyles.muted}>{q.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ctx.factions.length > 0 && (
        <section aria-label="Factions here">
          <h4 className={styles.sectionTitle}>Factions here</h4>
          <ul className={styles.linkList}>
            {ctx.factions.map(({ faction }) => (
              <li key={faction.id}>
                <LinkBtn label={faction.title} name={`Open ${faction.title}`} onClick={() => onOpenRef(noteRef(faction.id))} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {ctx.threads.length > 0 && (
        <section aria-label="Story threads here">
          <h4 className={styles.sectionTitle}>Story threads here</h4>
          {ctx.threads.map((t) => (
            <div key={t.id} className={styles.itemRow}>
              <LinkBtn label={t.name} name={`Open ${t.name}`} onClick={() => onOpenRef({ type: 'thread', id: t.id })} />
              <ThreadStateSelect thread={t} onChange={onThreadState} />
            </div>
          ))}
        </section>
      )}
    </section>
  );
}
