import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { FeatSpellPickFields } from '../../shared/FeatSpellPickFields';
import { applyFeatSpellPicks, featSpellPicksLocked, featSpellSelections } from '../../../logic/feat-spell-picks';
import { legalFeatSpellPicks } from '../../../logic/feat-spell-rules';
import { proficienciesAlreadyGranted } from '../../../logic/proficiency-granted';
import styles from './FeatSpellPicksCard.module.css';

interface FeatSpellPicksCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * The spell picks of feats taken in a later feat slot: Magic Initiate, Fey-Touched, Shadow-Touched and Ritual Caster
 * (PHB 2024 chapter 5 "Feat List"). Picks owed show here until made; Ritual Caster owes one more each time the
 * Proficiency Bonus rises. A spell another source already grants is listed but disabled, with the source named.
 * A complete set is locked unless the feat is Magic Initiate (Spell Change, p.201) or the retraining house rule is on.
 * Renders nothing without such a feat. Carries `fix-feat-spell-picks`.
 *
 * Counts, lists and the duplicate rule come from logic/feat-spell-rules, logic/feat-spell-picks and
 * logic/proficiency-granted; nothing is computed here.
 */
export function FeatSpellPicksCard({ character, onChange }: FeatSpellPicksCardProps) {
  const feats = featSpellSelections(character);
  if (feats.length === 0) return null;
  return (
    <Card anchor="feat-spell-picks">
      <SectionHeader icon={Sparkles} title="Feat spell picks" />
      {feats.map((f) => {
        const picks = legalFeatSpellPicks(f.selection);
        const locked = featSpellPicksLocked(character, f.selection);
        return (
          <section key={f.key} className={styles.feat} aria-label={`${f.featName} spell picks`} data-testid={`feat-spell-picks-${f.selection.level}-${f.selection.featId}`}>
            <h4 className={styles.name}>
              {f.featName} (level {f.selection.level} feat): {f.have} of {f.need} chosen
            </h4>
            <FeatSpellPickFields
              featId={f.selection.featId}
              featName={f.featName}
              picks={picks}
              characterLevel={character.level}
              unavailable={proficienciesAlreadyGranted(character, 'spell', [f.key])}
              lockedIds={locked ? [...picks.cantrips, ...picks.level1] : []}
              collapseKey={`${character.id}:feat-picks:${f.key}`}
              onChange={(next) => onChange(applyFeatSpellPicks(character, f.selection, next))}
            />
            {locked && (
              <p className={styles.note} role="note">
                These picks are saved. Replace them by turning on the Retraining house rule in Settings.
              </p>
            )}
          </section>
        );
      })}
    </Card>
  );
}
