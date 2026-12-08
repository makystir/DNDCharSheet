import { useMemo } from 'react';
import type { Character } from '../../../types/character';
import { characterDuplicateFlags } from '../../../logic/proficiency-granted';
import styles from './ClassChoicesPending.module.css';

/**
 * A notice for every pick that duplicates another source on the character (an old save, an import, or a change
 * that came later such as a species spell unlocking at level 3). Nothing is removed: the player opens the picker
 * named in the notice and chooses a replacement. Non-blocking.
 */
export function DuplicateFlagsNote({ character }: { character: Character }) {
  const flags = useMemo(() => characterDuplicateFlags(character), [character]);
  if (flags.length === 0) return null;
  return (
    <>
      {flags.map((flag) => (
        <p key={`${flag.kind}-${flag.item}-${flag.text}`} className={styles.warning} role="note" data-testid={`duplicate-flag-${flag.kind}`}>
          {flag.text}
        </p>
      ))}
    </>
  );
}
