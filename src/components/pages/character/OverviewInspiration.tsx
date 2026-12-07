import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import styles from './OverviewInspiration.module.css';

export interface OverviewInspirationProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * Heroic Inspiration toggle. PHB 2024 "Heroic Inspiration" (Docs/PlayersHandbook.md
 * L498-501): with it, you can expend it to reroll any die right after rolling it
 * and must use the new roll; you can never have more than one; the DM awards it.
 *
 * MANUAL, except Human Resourceful (PHB 2024 p.194): a Long Rest (logic/rests.ts) and character
 * creation set it for a Human. Otherwise the sheet never changes it. It is edited here on
 * the Overview and nowhere else (a documented exception to the one-editor rule) (Print and the share viewer show it read-only).
 */
export function OverviewInspiration({ character, onChange }: OverviewInspirationProps) {
  const has = character.heroicInspiration === true;
  return (
    <Card>
      <SectionHeader icon={Sparkles} title="Heroic Inspiration" />
      <button
        type="button"
        className={has ? `${styles.toggle} ${styles.on}` : styles.toggle}
        aria-pressed={has}
        data-testid="heroic-inspiration-toggle"
        onClick={() => onChange({ ...character, heroicInspiration: !has })}
      >
        Heroic Inspiration: {has ? 'Yes' : 'No'}
      </button>
      <p className={styles.rule}>
        Spend it to reroll any die right after rolling it, and use the new roll. You
        can never have more than one.
      </p>
      <p className={styles.note}>
        Some features grant it (e.g. Musician): set it yourself. A Human gets it back after every Long Rest (Resourceful), and the sheet does that for you.
      </p>
    </Card>
  );
}
