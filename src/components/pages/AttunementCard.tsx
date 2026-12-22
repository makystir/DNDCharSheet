import { Link2 } from 'lucide-react';
import type { Character, InventoryItem } from '../../types/character';
import {
  attunedCountBreakdown,
  attunedItems,
  attunementLimitBreakdown,
  attunementRequirement,
  trackedItems,
} from '../../logic/attunement';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './AttunementCard.module.css';

export interface AttunementCardProps {
  character: Character;
  /** The display name of an inventory item. */
  nameOf: (item: InventoryItem) => string;
  /** Mark or unmark an item. The page refuses (and sets `message`) when the book would. */
  onToggle: (item: InventoryItem, on: boolean) => void;
  /** Why the last attempt was refused, or null. */
  message: string | null;
}

/**
 * The attunement tracker (UX report P22). It lists the items that say they require attunement (and any
 * item already marked Attuned) with an Attuned checkbox, counts them against the limit, and reminds the
 * player when the limit is reached. PHB 2024 p.217 "Magic Items: Attunement" (Docs/PlayersHandbook.md
 * L10565-10579): no more than three magic items at a time, one copy of an item only, and the Short Rest
 * the player plays out before ticking. The app only counts and reminds. Nothing is shown when no item
 * needs attunement, so a character without magic items sees no extra card.
 */
export function AttunementCard({ character, nameOf, onToggle, message }: AttunementCardProps) {
  const tracked = trackedItems(character);
  if (tracked.length === 0) return null;
  const limit = attunementLimitBreakdown(character);
  const count = attunedItems(character).length;
  const countBreakdown = attunedCountBreakdown(character, nameOf);
  return (
    <Card anchor="attunement">
      <SectionHeader icon={Link2} title="Attunement" />
      <p className={styles.summary}>
        Attuned to{' '}
        <CalculatedValue label="Attuned items" breakdown={countBreakdown}>
          {count}
        </CalculatedValue>{' '}
        of{' '}
        <CalculatedValue label="Attunement limit" breakdown={limit}>
          {limit.total}
        </CalculatedValue>{' '}
        magic items
      </p>
      {count === limit.total && (
        <p className={styles.reminder} role="status">
          You are attuned to the most items the rules allow ({limit.total}). To attune to another, end your Attunement to one first.
        </p>
      )}
      {count > limit.total && (
        <p className={styles.reminder} role="status">
          You are attuned to more items than the rules allow ({limit.total}). End your Attunement to {count - limit.total} of them.
        </p>
      )}
      {message && (
        <p className={styles.blocked} role="alert">
          {message}
        </p>
      )}
      <ul className={styles.list} aria-label="Items that need attunement">
        {tracked.map((item) => {
          const name = nameOf(item);
          const req = attunementRequirement(item);
          return (
            <li key={item.id} className={styles.row}>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={item.attuned === true}
                  onChange={(e) => onToggle(item, e.target.checked)}
                  aria-label={`Attuned to ${name}`}
                />
                <span className={styles.name}>{name}</span>
              </label>
              {req && <span className={styles.req}>{req}</span>}
            </li>
          );
        })}
      </ul>
      <details className={styles.ruleFold}>
        <summary className={styles.ruleSummary}>How attunement works</summary>
        <p className={styles.rule}>
        Attuning takes a Short Rest spent focused on only that item, touching it (an interrupted rest fails). Tick Attuned when you have done that. It
        ends if you no longer meet its prerequisites, the item is more than 100 feet away for 24 hours, you die, or another creature attunes to it. You
        can also end it with another Short Rest focused on the item, unless the item is cursed (PHB 2024 p.217).
        </p>
      </details>
    </Card>
  );
}