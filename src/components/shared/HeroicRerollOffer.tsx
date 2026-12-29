import { Sparkles } from 'lucide-react';
import styles from './HeroicRerollOffer.module.css';
export interface HeroicRerollOfferProps {
  /** Every die of the roll on screen (two for Advantage or Disadvantage). */
  faces: number[];
  /** True while the character holds Heroic Inspiration, so the offer is shown. */
  held: boolean;
  /** Set after a spend: the die that was replaced and the die that replaced it. */
  spent: { was: number; now: number } | null;
  onReroll: (index: number) => void;
  onUndo: () => void;
}
/**
 * Spend Heroic Inspiration on the roll that is on screen (improvement program A1).
 * PHB 2024 "Heroic Inspiration" (Docs/PlayersHandbook.md L498-L500): you can expend it to reroll any die
 * immediately after rolling it, and you must use the new roll. With Advantage or Disadvantage the book
 * lets you reroll one of the two dice, not both (L496), so each die has its own button. Undo gives the
 * Heroic Inspiration back and puts the earlier roll back.
 */
export function HeroicRerollOffer({ faces, held, spent, onReroll, onUndo }: HeroicRerollOfferProps) {
  if (spent) {
    return (
      <span className={styles.offer} role="status" aria-live="polite" data-testid="heroic-reroll-result">
        <span className={styles.text}>
          Heroic Inspiration spent: the {spent.was} became {spent.now}.
        </span>
        <button type="button" className={styles.button} onClick={onUndo}>
          Undo
        </button>
      </span>
    );
  }
  if (!held) return null;
  return (
    <span className={styles.offer} role="group" aria-label="Spend Heroic Inspiration">
      {faces.map((face, i) => (
        <button
          key={i}
          type="button"
          className={styles.button}
          aria-label={
            faces.length === 1
              ? 'Spend Heroic Inspiration: reroll this roll'
              : `Spend Heroic Inspiration: reroll the ${i === 0 ? 'first' : 'second'} die (${face})`
          }
          onClick={() => onReroll(i)}
        >
          <Sparkles size={16} aria-hidden="true" />
          <span>{faces.length === 1 ? 'Inspiration: reroll' : `Reroll the ${face}`}</span>
        </button>
      ))}
    </span>
  );
}
