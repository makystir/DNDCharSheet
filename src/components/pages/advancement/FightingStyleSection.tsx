import { useState } from 'react';
import { Swords, Trash2 } from 'lucide-react';
import type { Character } from '../../../types/character';
import { getFeat } from '../../../data/feats';
import { getSpell } from '../../../data/spells';
import { spellsForClass } from '../../../data/spells';
import type { SpellId } from '../../../data/spells';
import {
  applyFightingStyle,
  applyFightingStyleAlternative,
  fightingStyleCantripsOwed,
  fightingStyleSlots,
  removeFeat,
  removeFightingStyleAlternative,
} from '../../../logic/feats';
import {
  FIGHTING_STYLE_ALTERNATIVE_CANTRIPS,
  alternativeTooltip,
  fightingStyleAlternativeFor,
} from '../../../logic/fighting-style-alternative';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { ContentTooltip } from '../../shared/ContentTooltip';
import { resolveFeatTooltip } from '../../../logic/tooltip-content';
import { FeatPicker } from '../../shared/FeatPicker';
import { SpellPickList } from '../../shared/SpellPickList';
import { proficienciesAlreadyGranted } from '../../../logic/proficiency-granted';
import styles from './FeatSlotsSection.module.css';

export interface FightingStyleSectionProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Injected clock for the log timestamps (deterministic in tests). */
  now?: () => number;
}

/**
 * The Fighting Style feat pick for each class that has the Fighting Style
 * feature (Fighter 1, Paladin 2, Ranger 2 — PHB 2024 class feature tables).
 * Fighting Style feats are not offered in Ability Score Improvement slots; this
 * is where the class feature's pick lives. A pick can be swapped (a Fighter may
 * change it on gaining a Fighter level) or removed. Renders nothing for a
 * character without the feature.
 *
 * A Paladin may take Blessed Warrior (two Cleric cantrips) and a Ranger Druidic Warrior
 * (two Druid cantrips) instead of the feat (PHB 2024 pp.110 and 120); the cantrips are picked
 * here. A subclass "Additional Fighting Style" (Champion) adds a second row for its class.
 */
export function FightingStyleSection({ character, onChange, now = Date.now }: FightingStyleSectionProps) {
  // The class whose Fighting Style pick is open.
  const [pickingClass, setPickingClass] = useState<string | null>(null);

  const slots = fightingStyleSlots(character);
  if (slots.length === 0) return null;

  const pickingSlot = slots.find((s) => s.key === pickingClass);

  return (
    <Card id="adv-section-fighting-style" anchor="fighting-style">
      <SectionHeader icon={Swords} title="Fighting Style" />
      <ul className={styles.slotList}>
        {slots.map((slot) => {
          const feat = slot.filled ? getFeat(slot.filled.featId) : undefined;
          const content = feat ? resolveFeatTooltip(feat.id) : null;
          // Distinguishes a subclass slot (e.g. Champion) from the class's own slot.
          const slotName = slot.subclassFeature ? `${slot.className} ${slot.subclassFeature}` : slot.className;
          const alternativeDef = fightingStyleAlternativeFor(slot.classId, slot.key);
          return (
            <li key={slot.key} className={styles.slot}>
              <span className={styles.slotLevel}>
                {slot.className} {slot.featureLevel}{slot.subclassFeature ? ` (${slot.subclassFeature})` : ''}
              </span>
              {slot.filled && feat ? (
                <div className={styles.filled}>
                  <span className={styles.featName}>
                    {content ? <ContentTooltip content={content}>{feat.name}</ContentTooltip> : feat.name}
                  </span>
                  <button
                    type="button"
                    className={styles.chooseBtn}
                    onClick={() => setPickingClass(slot.key)}
                    aria-label={`Change ${slotName} Fighting Style`}
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => onChange(removeFeat(character, 0, now(), feat.id))}
                    aria-label={`Remove ${slotName} Fighting Style ${feat.name}`}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              ) : slot.alternative ? (
                <div className={styles.filled}>
                  <span className={styles.featName}>
                    <ContentTooltip content={alternativeTooltip(slot.alternative.def)}>{slot.alternative.def.name}</ContentTooltip>
                  </span>
                  <button
                    type="button"
                    className={styles.chooseBtn}
                    onClick={() => setPickingClass(slot.key)}
                    aria-label={`Choose a Fighting Style feat for ${slotName} instead of ${slot.alternative.def.name}`}
                  >
                    Take a feat instead
                  </button>
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => onChange(removeFightingStyleAlternative(character, slot.key))}
                    aria-label={`Remove ${slotName} Fighting Style ${slot.alternative.def.name}`}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                  <div className={styles.cantripPicks} id={`fix-fighting-style-cantrips-${slot.key}`}>
                    <p className={styles.summary}>
                      {slot.alternative.def.listName} cantrips ({slot.alternative.cantrips.length} of {FIGHTING_STYLE_ALTERNATIVE_CANTRIPS} chosen
                      {fightingStyleCantripsOwed(slot) > 0 ? `, ${fightingStyleCantripsOwed(slot)} still owed` : ''}). Recommended:{' '}
                      {slot.alternative.def.recommended.map((id) => getSpell(id)?.name ?? id).join(' and ')}.
                    </p>
                    <SpellPickList
                      filterable
                      filterLabel={`${slot.alternative.def.name} cantrips`}
                      spells={spellsForClass(slot.alternative.def.listClassId).filter((s) => s.level === 0)}
                      selectedIds={slot.alternative.cantrips}
                      atCap={slot.alternative.cantrips.length >= FIGHTING_STYLE_ALTERNATIVE_CANTRIPS}
                      recommendedIds={slot.alternative.def.recommended}
                      recommendedSource={`PHB 2024 p.${slot.alternative.def.page}`}
                      unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`fighting-style-alt:${slot.classId}`])}
                      collapseUnselected={{
                        label: 'cantrips you can learn',
                        sessionKey: `${character.id}:fighting-style:${slot.key}`,
                        chosen: slot.alternative.cantrips.length,
                        cap: FIGHTING_STYLE_ALTERNATIVE_CANTRIPS,
                      }}
                      onToggle={(id: SpellId, checked: boolean) => {
                        const current = slot.alternative?.cantrips ?? [];
                        const next = checked ? [...current, id] : current.filter((c) => c !== id);
                        onChange(applyFightingStyleAlternative(character, slot.key, next, now()));
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.chooseBtn}
                    onClick={() => setPickingClass(slot.key)}
                    aria-label={`Choose a Fighting Style feat for ${slotName}`}
                  >
                    Choose a Fighting Style feat…
                  </button>
                  {alternativeDef && (
                    <button
                      type="button"
                      className={styles.chooseBtn}
                      onClick={() => onChange(applyFightingStyleAlternative(character, slot.key, [], now()))}
                      aria-label={`Take ${alternativeDef.name} for ${slotName} instead of a feat`}
                    >
                      Take {alternativeDef.name}…
                    </button>
                  )}
                </>
              )}
              {slot.filled && feat && alternativeDef && (
                <button
                  type="button"
                  className={styles.chooseBtn}
                  onClick={() => onChange(applyFightingStyleAlternative(character, slot.key, [], now()))}
                  aria-label={`Take ${alternativeDef.name} for ${slotName} instead of ${feat.name}`}
                >
                  Take {alternativeDef.name} instead
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {pickingSlot !== undefined && (
        <FeatPicker
          character={character}
          slotLevel={pickingSlot.featureLevel}
          categories={['fighting-style']}
          title={`Choose a Fighting Style feat — ${pickingSlot.className}${pickingSlot.subclassFeature ? ` (${pickingSlot.subclassFeature})` : ''}`}
          onSelect={(featId) => {
            setPickingClass(null);
            onChange(applyFightingStyle(character, pickingSlot.key, featId, now()));
          }}
          onClose={() => setPickingClass(null)}
        />
      )}
    </Card>
  );
}
