import { useId, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Character, FeatSelection } from '../../../types/character';
import { SKILLS } from '../../../types/character';
import { getFeat } from '../../../data/feats';
import { proficiencyBonusBreakdown } from '../../../logic/abilities';
import { classFeaturesByLevelTagged } from '../../../logic/classes';
import { characterFeats } from '../../../logic/feats';
import { speciesTraits } from '../../../logic/species';
import { allResistances } from '../../../logic/resistance-picks';
import { classFlavorForFeature } from '../../../logic/class-flavor';
import { knownLanguages } from '../../../logic/languages';
import { formatLanguage } from '../sheet-helpers';
import { Card } from '../../shared/Card';
import { MaybeContentTooltip } from '../../shared/ContentTooltip';
import {
  resolveClassFeatureTooltip,
  resolveFeatTooltip,
  resolveLanguageTooltip,
  resolveSpeciesTraitTooltip,
} from '../../../logic/tooltip-content';
import { getClass } from '../../../data/classes';
import { resolveSpecies } from '../../../logic/species';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { SectionHeader } from '../../shared/SectionHeader';
import { usePersistedExpanded } from '../../../hooks/usePersistedExpanded';
import { OverviewEmpty, OverviewLinkAnchor } from './OverviewShared';
import styles from './OverviewTraits.module.css';

export interface OverviewTraitsProps {
  character: Character;
}

/** One-line text that expands on demand (keyboard accessible button). */
function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <p className={expanded ? styles.text : `${styles.text} ${styles.clamped}`}>{text}</p>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? 'Show less' : 'Show more'}
      </button>
    </>
  );
}

function choiceLine(selection: FeatSelection): string | null {
  const choices = selection.choices;
  if (!choices) return null;
  const parts: string[] = [];
  if (choices.skills?.length) {
    parts.push(
      `Skills: ${choices.skills.map((id) => SKILLS.find((s) => s.id === id)?.name ?? id).join(', ')}`,
    );
  }
  if (choices.tools?.length) parts.push(`Tools: ${choices.tools.join(', ')}`);
  if (choices.notes?.trim()) parts.push(choices.notes.trim());
  return parts.length > 0 ? parts.join(' \u00B7 ') : null;
}

/**
 * Read-only mirror of known languages, species traits, feats and gained class features. The
 * effect texts come from the existing data catalogs; feats are edited only on
 * Advancement, class on Class & Features.
 *
 * The card's own "Traits and feats" header is the collapse toggle (one header,
 * folded by default, same localStorage key as before).
 */
export function OverviewTraits({ character }: OverviewTraitsProps) {
  const [expanded, toggle] = usePersistedExpanded('dnd-collapse-overview-traits', false);
  const titleId = useId();
  const traits = speciesTraits(character);
  // Species Resistances plus the damage types chosen for Boon of Energy Resistance and Fiendish Resilience (read-only).
  const resistances = allResistances(character);
  // Common is always known, plus chosen and class-granted languages (PHB 2024
  // "Choose Languages"). Stored ids are lowercase; formatLanguage title-cases them.
  const languages = knownLanguages(character);
  const feats = characterFeats(character);
  const proficiency = proficiencyBonusBreakdown(character.level);
  const features = [...classFeaturesByLevelTagged(character).values()]
    .flat()
    // Hide ASI / Epic Boon placeholders; those appear as feats once chosen.
    .filter(({ feature }) => feature.kind !== 'asi-marker');

  return (
    <Card>
      <SectionHeader
        icon={Sparkles}
        title="Traits and feats"
        titleId={titleId}
        collapsible
        collapsed={!expanded}
        onToggleCollapse={toggle}
      />
      <div className={styles.body} role="region" aria-labelledby={titleId} hidden={!expanded}>
        <p className={styles.languages} data-testid="overview-languages">
          <span className={styles.groupTitle}>Languages</span>
          <span>
            {languages.map((id, i) => (
              <span key={id}>
                {i > 0 && ', '}
                <MaybeContentTooltip content={resolveLanguageTooltip(id)}>{formatLanguage(id)}</MaybeContentTooltip>
              </span>
            ))}
          </span>
        </p>
        {resistances.length > 0 && (
          <p className={styles.languages} data-testid="overview-resistances">
            <span className={styles.groupTitle}>Resistances</span>
            <span>
              {resistances.map((r, i) => {
                const trait = traits.find((t) => t.name === r.traitName);
                return (
                  <span key={`${r.traitName}-${r.type}`}>
                    {i > 0 && ', '}
                    <MaybeContentTooltip content={trait ? resolveSpeciesTraitTooltip(trait, r.speciesName) : undefined}>
                      {r.type}
                    </MaybeContentTooltip>
                  </span>
                );
              })}
            </span>
          </p>
        )}
        <div className={styles.groups}>
          <section className={styles.group} aria-label="Species traits">
            <h4 className={styles.groupTitle}>Species traits</h4>
            {traits.length === 0 ? (
              <OverviewEmpty text="No species selected" />
            ) : (
              <ul className={styles.list}>
                {traits.map((trait) => (
                  <li key={trait.name} className={styles.item} data-testid="overview-species-trait">
                    <span className={styles.name}>
                      <MaybeContentTooltip
                        content={resolveSpeciesTraitTooltip(trait, resolveSpecies(character)?.name)}
                      >
                        {trait.name}
                      </MaybeContentTooltip>
                    </span>
                    <ExpandableText text={trait.effect} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.group} aria-label="Feats">
            <h4 className={styles.groupTitle}>Feats</h4>
            {feats.length === 0 ? (
              <OverviewEmpty text="No feats yet" />
            ) : (
              <ul className={styles.list}>
                {feats.map((selection, i) => {
                  const feat = getFeat(selection.featId);
                  const choices = choiceLine(selection);
                  return (
                    <li
                      key={`${selection.featId}-${selection.level}-${i}`}
                      className={styles.item}
                      data-testid="overview-feat"
                    >
                      <span className={styles.name}>
                        <MaybeContentTooltip content={resolveFeatTooltip(selection.featId)}>
                          {feat?.name ?? selection.featId}
                        </MaybeContentTooltip>
                        <span className={styles.tag}>
                          {selection.level === 0 ? 'Origin (Background)' : 'Feat'}
                        </span>
                      </span>
                      {feat && <ExpandableText text={feat.effect} />}
                      {selection.featId === 'lucky' && (
                        <p className={styles.derived} data-testid="overview-lucky">
                          Luck Points: up to{' '}
                          <CalculatedValue label="Proficiency Bonus" breakdown={proficiency} />{' '}
                          per Long Rest
                        </p>
                      )}
                      {choices && <p className={styles.muted}>{choices}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            <OverviewLinkAnchor href="#advancement" text="Manage feats on Level Up" />
          </section>

          <section className={styles.group} aria-label="Class features">
            <h4 className={styles.groupTitle}>Class features</h4>
            {features.length === 0 ? (
              <OverviewEmpty text="No class selected" />
            ) : (
              <ul className={styles.list}>
                {features.map(({ feature, classId, subclassName }) => (
                  <li key={`${classId}-${subclassName ?? ''}-${feature.name}-${feature.level}`} className={styles.line}>
                    <span className={styles.name}>
                      <MaybeContentTooltip
                        content={resolveClassFeatureTooltip(feature, getClass(classId)?.name)}
                      >
                        {feature.name}
                      </MaybeContentTooltip>
                    </span>
                    <span className={styles.muted}>{subclassName ? `${subclassName}, ` : ''}Level {feature.level}</span>
                    {(() => {
                      const flavor = classFlavorForFeature(character, feature.name);
                      return flavor ? (
                        <span className={styles.muted} data-testid="overview-class-flavor">
                          {flavor.tableName}: {flavor.text}
                        </span>
                      ) : null;
                    })()}
                  </li>
                ))}
              </ul>
            )}
            <OverviewLinkAnchor href="#character/build" text="Full list on Class & Features" />
          </section>
        </div>
      </div>
    </Card>
  );
}
