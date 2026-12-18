/**
 * Small shared pieces of the Play page: the kind icon, a collapsible section that remembers its state on this device,
 * readable prose with a Show more clamp, and a one-line breadcrumb. The scene, the cards and the lookup overlay all use
 * them, so they look the same. All text is rendered as text, never HTML. Presentation only: no game rule here.
 *
 * ui-parity: PWACharSheet has no DM journal, so there is no counterpart to match.
 */
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Dices, GitBranch, MapPin, Scroll, StickyNote, Swords, User, Users } from 'lucide-react';
import type { PlayEntryType } from '../../logic/dm-play-search';
import { usePersistedOpen } from './playPrefs';
import styles from './play.module.css';

const KIND_ICONS = { place: MapPin, npc: User, quest: Scroll, faction: Users, thread: GitBranch, encounter: Swords, table: Dices, note: StickyNote } as const;

/** The small icon of an entry kind. Decorative: the kind is always also written or in the accessible name. */
export function KindIcon({ type, size = 14 }: { type: PlayEntryType; size?: number }) {
  const Icon = KIND_ICONS[type];
  return <Icon size={size} aria-hidden="true" className={styles.kindIcon} />;
}

interface DisclosureProps {
  /** Key of the remembered open state (per device). */
  id: string;
  title: string;
  /** Accessible name of the section when it differs from the title. */
  label?: string;
  count?: number;
  defaultOpen?: boolean;
  /** Element id, for the jump chips. */
  anchorId?: string;
  className?: string;
  /** Heading level of the title. */
  level?: 3 | 4;
  children: ReactNode;
}

/** A titled section that can be collapsed. The state is remembered per section on this device. */
export function Disclosure({ id, title, label, count, defaultOpen = true, anchorId, className, level = 4, children }: DisclosureProps) {
  const [open, setOpen] = usePersistedOpen(id, defaultOpen);
  const Heading = level === 3 ? 'h3' : 'h4';
  return (
    <section id={anchorId} aria-label={label ?? title} className={`${styles.section}${className ? ` ${className}` : ''}`}>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className={styles.sectionSummary}>
          <Heading className={styles.sectionTitle}>{title}</Heading>
          {count !== undefined && (
            <span className={styles.count} aria-label={`${count} ${count === 1 ? 'entry' : 'entries'}`}>
              {count}
            </span>
          )}
        </summary>
        <div className={styles.sectionBody}>{children}</div>
      </details>
    </section>
  );
}

/** "Seline's room: DC 13 ..." on a line of its own: a short label before a colon. */
const LABEL_LINE = /^([A-Z][^:.!?\n]{0,38}):\s+(\S[\s\S]*)$/;

/**
 * Prose with its paragraphs and line breaks kept. A line that starts with a short label and a colon ("Seline's room:")
 * gets the label in bold; the words themselves are never changed or dropped.
 */
export function RichText({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim() !== '');
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} className={styles.prose}>
          {p.split('\n').map((line, j) => {
            const m = LABEL_LINE.exec(line);
            return (
              <span key={j} className={styles.proseLine}>
                {m ? (
                  <>
                    <strong>{m[1]}:</strong> {m[2]}
                  </>
                ) : (
                  line
                )}
              </span>
            );
          })}
        </p>
      ))}
    </>
  );
}

/** More than this many characters or lines is clamped to about six lines until Show more. */
const CLAMP_CHARS = 320;
const CLAMP_LINES = 6;

/** Long text clamped to about six lines with a Show more toggle. The full text is always in the page. */
export function ClampedText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const long = text.length > CLAMP_CHARS || text.split('\n').length > CLAMP_LINES;
  return (
    <div className={styles.clampBox}>
      <div id={bodyId} className={long && !open ? `${styles.clamped}` : undefined}>
        <RichText text={text} />
      </div>
      {long && (
        <button type="button" className={styles.moreBtn} aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

export interface Crumb {
  id: string;
  title: string;
}

interface BreadcrumbProps {
  crumbs: readonly Crumb[];
  currentId: string;
  /** Accessible name of the list. */
  label: string;
  /** "Go to" for the scene, "Open" for a card. */
  verb: string;
  onGo: (id: string) => void;
}

/**
 * The path of a place on one line. Each crumb is a button that shrinks with an ellipsis; its full text is in its title.
 * A chain of more than four shows the first and the last two with a button for the middle, which opens the whole path.
 */
export function Breadcrumb({ crumbs, currentId, label, verb, onGo }: BreadcrumbProps) {
  const [expanded, setExpanded] = useState(false);
  const collapsed = crumbs.length > 4 && !expanded;
  const hidden = collapsed ? crumbs.slice(1, crumbs.length - 2) : [];
  const shown: (Crumb | null)[] = collapsed ? [crumbs[0], null, ...crumbs.slice(-2)] : [...crumbs];
  const full = crumbs.map((c) => c.title).join(' > ');
  return (
    <ul className={`${styles.crumbs}${expanded ? ` ${styles.crumbsOpen}` : ''}`} aria-label={label} title={full}>
      {shown.map((c, i) => (
        <li key={c ? c.id : 'more'} className={c && c.id === currentId ? styles.crumbCurrent : styles.crumb}>
          {i > 0 && (
            <span className={styles.crumbSep} aria-hidden="true">
              ›
            </span>
          )}
          {c === null ? (
            <button
              type="button"
              className={styles.crumbBtn}
              aria-label={`Show the full path: ${hidden.map((h) => h.title).join(', ')}`}
              title={full}
              onClick={() => setExpanded(true)}
            >
              …
            </button>
          ) : c.id === currentId ? (
            <strong className={styles.crumbName} aria-current="location" title={c.title}>
              {c.title}
            </strong>
          ) : (
            <button type="button" className={styles.crumbBtn} aria-label={`${verb} ${c.title}`} title={c.title} onClick={() => onGo(c.id)}>
              <span className={styles.crumbName}>{c.title}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
