import type { Character } from '../../../types/character';
import { ADD_COMPANION_TEXT, COMPANIONS_HASH, hasCompanionRecords } from '../../../logic/companion-presence';
import { partyRoster } from '../../../logic/party-roster';
import styles from './OverviewCompanionsLink.module.css';

const SHOWN_NAMES = 3;

export interface OverviewCompanionsLinkProps {
  character: Character;
}

/**
 * The "Allies and companions" line at the end of the Overview. The Companions nav item is hidden for a
 * character with nobody to track, so this line is one of the places that always says where to add one: it
 * lists who is tracked (names only; the Companions page holds the details) or offers the add link.
 */
export function OverviewCompanionsLink({ character }: OverviewCompanionsLinkProps) {
  const roster = hasCompanionRecords(character) ? partyRoster(character) : [];
  const names = roster.map((r) => r.name);
  const more = names.length - SHOWN_NAMES;
  return (
    <p className={styles.line} data-testid="overview-companions-link">
      <span className={styles.title}>Allies and companions</span>
      {names.length > 0 ? (
        <>
          <span className={styles.names}>
            {names.slice(0, SHOWN_NAMES).join(', ')}
            {more > 0 ? ` and ${more} more` : ''}
          </span>
          <a className={styles.link} href="#companions">
            Open Companions
          </a>
        </>
      ) : (
        <>
          <span className={styles.names}>None yet.</span>
          <a className={styles.link} href={COMPANIONS_HASH}>
            {ADD_COMPANION_TEXT}
          </a>
        </>
      )}
    </p>
  );
}
