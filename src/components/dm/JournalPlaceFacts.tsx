import { useState } from 'react';
import type { DmMembership, DmNote, DmTable } from '../../types/dm';
import { peopleHere, placesOfNpc } from '../../logic/dm-journal';
import { MEMBERSHIP_ROLE_INFO, PLACE_KIND_INFO } from '../../logic/dm-pack';
import { rollLine, rollTable, validateTable, type TableRollResult } from '../../logic/dm-tables';
import { createDefaultRng } from '../../logic/random';
import type { TooltipContent } from '../../logic/tooltip-content';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './dm.module.css';
import jr from './journal.module.css';

/** The fields of a room template, in the order they are shown, with what each one is for. */
const ROOM_FIELDS = [
  { key: 'readAloud', label: 'Read aloud', description: 'Text to read to the players when they enter.' },
  { key: 'dmReality', label: 'What is really happening', description: 'The truth of the room, for the DM only.' },
  { key: 'interactables', label: 'Things to interact with', description: 'Objects and features the players can use, open or examine.' },
  { key: 'threats', label: 'Threats', description: 'Monsters, traps and other dangers here.' },
] as const;

const TAG_TOOLTIP: TooltipContent = {
  title: 'Tag',
  sections: [{ label: 'What it is', text: 'A short label for this place, such as smith, ford or thin place. Search the Journal for a tag to find every place that has it.' }],
};

/** The kind of place, with a tooltip that says what the kind is. 'kingdom' (older saves) reads Realm. */
export function PlaceKindText({ kind }: { kind: NonNullable<DmNote['placeKind']> }) {
  const info = PLACE_KIND_INFO[kind];
  return (
    <ContentTooltip className={jr.factTrigger} content={{ title: info.label, sections: [{ label: 'What it is', text: info.description }] }} ariaLabel={`About ${info.label}`}>
      {info.label}
    </ContentTooltip>
  );
}

/** How one NPC belongs to one place: the role (with a tooltip) and the optional "when". */
function MembershipText({ membership }: { membership: DmMembership }) {
  const info = MEMBERSHIP_ROLE_INFO[membership.role];
  const label = membership.roleLabel ?? info.label;
  const sections = [{ label: 'Role', text: `${info.label}: ${info.description}` }];
  if (membership.roleLabel) sections.push({ label: 'Described as', text: membership.roleLabel });
  if (membership.when) sections.push({ label: 'When', text: membership.when });
  return (
    <>
      <ContentTooltip className={jr.factTrigger} content={{ title: label, sections }} ariaLabel={`About the role ${label}`}>
        {label}
      </ContentTooltip>
      {membership.when ? <span className={styles.muted}> · {membership.when}</span> : null}
    </>
  );
}

interface FactsProps {
  note: DmNote;
  journal: DmNote[];
  onOpen: (id: string) => void;
}

/** The tags of a place as chips, each with its tooltip. */
export function PlaceTagList({ tags, className }: { tags: readonly string[]; className?: string }) {
  return (
    <ul className={className ?? styles.chips} aria-label="Tags" data-testid="note-tags">
      {tags.map((t) => (
        <li key={t} className={jr.tagChip}>
          <ContentTooltip className={jr.tagTrigger} content={{ ...TAG_TOOLTIP, title: `Tag: ${t}` }} ariaLabel={`About the tag ${t}`}>
            {t}
          </ContentTooltip>
        </li>
      ))}
    </ul>
  );
}

/**
 * Version 1.1 facts of a place or NPC: kind, aliases, tags, mobile, and the room template sections.
 * `headline` leaves out the kind and the tags, for a page that already shows them beside the title (the Play scene).
 */
export function PlaceFacts({ note, headline = false }: Pick<FactsProps, 'note'> & { headline?: boolean }) {
  const room = note.roomTemplate;
  return (
    <>
      <dl className={styles.stack}>
        {note.placeKind && !headline && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Kind of place</dt>
            <dd>
              <PlaceKindText kind={note.placeKind} />
            </dd>
          </div>
        )}
        {note.aliases && note.aliases.length > 0 && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Also known as</dt>
            <dd data-testid="note-aliases">{note.aliases.join(', ')}</dd>
          </div>
        )}
        {note.tags && note.tags.length > 0 && !headline && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Tags</dt>
            <dd>
              <PlaceTagList tags={note.tags} />
            </dd>
          </div>
        )}
        {(note.mobile || note.availability) && (
          <div className={styles.row}>
            <dt className={styles.fieldLabel}>Mobile</dt>
            <dd data-testid="note-mobile">
              <ContentTooltip
                className={jr.factTrigger}
                content={{
                  title: 'Mobile place',
                  sections: [{ label: 'What it is', text: 'This place moves or comes and goes, such as a camp, a ship or a travelling court. The availability says when or where to find it.' }],
                }}
                ariaLabel="About mobile places"
              >
                {note.mobile ? 'Moves or comes and goes' : 'Availability'}
              </ContentTooltip>
              {note.availability ? <span>: {note.availability}</span> : null}
            </dd>
          </div>
        )}
      </dl>
      {room &&
        ROOM_FIELDS.filter((f) => room[f.key]).map((f) => (
          <section key={f.key} aria-label={f.label} data-testid={`room-${f.key}`}>
            <h4 className={jr.sectionTitle} title={f.description}>
              {f.label}
            </h4>
            <p className={jr.body}>{room[f.key]}</p>
          </section>
        ))}
    </>
  );
}

/** "People here" on a place: the NPCs that belong to it, each with role and "when". Derived from the NPC notes. */
export function PeopleHere({ note, journal, onOpen }: FactsProps) {
  const people = peopleHere(journal, note);
  if (people.length === 0) return null;
  return (
    <section aria-label="People here" data-testid="people-here">
      <h3 className={jr.sectionTitle}>People here</h3>
      <ul className={styles.stack}>
        {people.map(({ npc, membership }, i) => (
          <li key={`${npc.id}-${i}`} className={styles.row}>
            <button type="button" className={jr.link} onClick={() => onOpen(npc.id)} aria-label={`Open ${npc.title}`}>
              {npc.title}
            </button>
            <MembershipText membership={membership} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Places" on an NPC: the places it belongs to, with role and "when". */
export function PlacesOfNpc({ note, journal, onOpen }: FactsProps) {
  const places = placesOfNpc(journal, note);
  if (places.length === 0) return null;
  return (
    <section aria-label="Places" data-testid="npc-places">
      <h3 className={jr.sectionTitle}>Places</h3>
      <ul className={styles.stack}>
        {places.map(({ place, membership }, i) => (
          <li key={`${place.id}-${i}`} className={styles.row}>
            <button type="button" className={jr.link} onClick={() => onOpen(place.id)} aria-label={`Open ${place.title}`}>
              {place.title}
            </button>
            <MembershipText membership={membership} />
          </li>
        ))}
      </ul>
    </section>
  );
}

type OkRoll = Extract<TableRollResult, { ok: true }>;

/**
 * "Tables here" on a place: the random tables listed on it (rumours heard at an inn), each with a Roll button. A roll uses
 * the same roller as My tables (rollTable in dm-tables.ts): a list table picks by weight, a die table rolls its die.
 */
export function PlaceTables({ tables, onRoll, hideTitle = false }: { tables: DmTable[]; onRoll?: (line: string) => void; hideTitle?: boolean }) {
  const [results, setResults] = useState<Record<string, OkRoll | string>>({});
  if (tables.length === 0) return null;
  const roll = (t: DmTable) => {
    const r = rollTable(t, createDefaultRng());
    setResults((cur) => ({ ...cur, [t.id]: r.ok ? r : (r.errors[0] ?? 'This table cannot be rolled.') }));
    if (r.ok) onRoll?.(rollLine(t, r));
  };
  return (
    <section aria-label="Tables here" data-testid="place-tables">
      {!hideTitle && <h3 className={jr.sectionTitle}>Tables here</h3>}
      <ul className={styles.stack}>
        {tables.map((t) => {
          const result = results[t.id];
          const problems = validateTable(t);
          return (
            <li key={t.id} className={styles.stack}>
              <div className={styles.row}>
                <strong>{t.name}</strong>
                <span className={styles.muted}>
                  {t.mode === 'die' ? `d${t.sides ?? '?'} table` : 'List table'}, {t.rows.length} {t.rows.length === 1 ? 'row' : 'rows'}
                </span>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={problems.length > 0}
                  title={problems[0]}
                  aria-label={`Roll ${t.name}`}
                  onClick={() => roll(t)}
                >
                  Roll
                </button>
              </div>
              <div aria-live="polite" data-testid={`table-result-${t.id}`}>
                {result === undefined ? null : typeof result === 'string' ? (
                  <span className={styles.error}>{result}</span>
                ) : (
                  <>
                    <strong>{result.text}</strong>{' '}
                    <span className={styles.muted}>{t.mode === 'die' ? `d${t.sides} rolled ${result.roll}` : `Row ${result.rowIndex + 1}`}</span>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}