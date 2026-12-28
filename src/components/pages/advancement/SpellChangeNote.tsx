import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { magicInitiateHeld } from '../../../logic/feat-spell-picks';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import styles from '../AdvancementPage.module.css';

/**
 * Spell Change reminder for Magic Initiate (PHB 2024 p.201 "Magic Initiate"): whenever you gain a new level you can
 * replace one of the feat's spells with a different spell of the same level from the same list. Shown only when the
 * character holds the feat. The replacement itself is made in the existing pickers (Origin choices for a background
 * or Versatile feat, Feat spell picks on the Spells page for a feat taken at a level), which never lock Magic Initiate.
 */
export function SpellChangeNote({ character }: { character: Character }) {
  const held = magicInitiateHeld(character);
  if (held.length === 0) return null;
  return (
    <Card id="adv-section-spell-change" anchor="spell-change">
      <SectionHeader icon={Sparkles} title="Spell change" />
      <p className={styles.hint}>
        When you gain a level, you can replace one spell of a Magic Initiate feat with a different spell of the same level
        from the same list. This is optional, so it is not on your To do list.
      </p>
      <ul className={styles.pendingList}>
        {held.map((f) => (
          <li key={`${f.featId}-${f.level}`} className={styles.pendingItem} data-testid={`spell-change-${f.featId}-${f.level}`}>
            {f.featName}
            {f.level > 0 ? ` (level ${f.level} feat)` : ''}.{' '}
            <a className={styles.inlineLink} href={f.level > 0 ? '#spells/summary' : '#character/identity'}>
              {f.level > 0 ? 'Change on the Spells page' : 'Change in Origin choices'}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}
