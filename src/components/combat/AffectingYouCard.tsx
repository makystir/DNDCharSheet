import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Character } from '../../types/character';
import { trackedEffects } from '../../logic/combat-effects';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { AddButton } from '../shared/AddButton';
import { addCondition, exhaustionLevelOf } from '../../logic/conditions';
import { getCondition, type ConditionId } from '../../data/conditions';
import { useRecentConditions } from '../../hooks/useRecentConditions';
import { derivedConditionIds } from '../../logic/hit-points-state';
import { ActiveConditions } from './ActiveConditions';
import { EffectsCard } from './EffectsCard';
import styles from './ActiveConditions.module.css';

export interface AffectingYouCardProps {
  character: Character;
  onChange: (next: Character) => void;
  /** The condition picker's open state, when the page owns it (so a button at the top of Combat opens the same picker). */
  pickerOpen?: boolean;
  onPickerOpenChange?: (open: boolean) => void;
}

/**
 * "Affecting you": the character's conditions (including Exhaustion and the ones
 * it has at 0 HP) and the effects it is tracking (Bless, Rage...), in one card.
 * With nothing to show it is a single line plus the Add condition and Track
 * effect buttons, so it costs almost no space on the Combat page.
 */
export function AffectingYouCard({ character, onChange, pickerOpen: pickerOpenProp, onPickerOpenChange }: AffectingYouCardProps) {
  const [ownPickerOpen, setOwnPickerOpen] = useState(false);
  const pickerOpen = pickerOpenProp ?? ownPickerOpen;
  const setPickerOpen = onPickerOpenChange ?? setOwnPickerOpen;
  const [effectFormOpen, setEffectFormOpen] = useState(false);
  const { recent, remember } = useRecentConditions();
  // One-tap chips for conditions added recently on this device, skipping the ones already on the sheet.
  // Exhaustion stays offered because tapping it adds a level (PHB 2024 "Exhaustion").
  const activeIds = new Set<string>((character.conditions ?? []).map((c) => c.id));
  const chips = recent.filter((id) => id === 'exhaustion' || !activeIds.has(id)) as ConditionId[];
  // Nothing stored, no Exhaustion, nothing from 0 HP, and no tracked effect.
  const empty =
    (character.conditions ?? []).length === 0 &&
    exhaustionLevelOf(character) === 0 &&
    derivedConditionIds(character).length === 0 &&
    trackedEffects(character).length === 0;

  return (
    <Card>
      <SectionHeader
        icon={AlertTriangle}
        title="Affecting you"
        action={
          <div className={styles.headerActions}>
            <AddButton label="Add condition" onClick={() => setPickerOpen(true)} />
            <AddButton label="Track effect" onClick={() => setEffectFormOpen(true)} />
          </div>
        }
      />
      {empty && !effectFormOpen && (
        <p className={styles.emptyLine} data-testid="affecting-you-empty">
          No conditions or tracked effects.
        </p>
      )}
      {chips.length > 0 && (
        <div className={styles.recents} role="group" aria-label="Recent conditions">
          <span className={styles.recentsLabel}>Recent</span>
          {chips.map((id) => (
            <button
              key={id}
              type="button"
              className={styles.recentChip}
              aria-label={`Add ${getCondition(id)?.name ?? id}`}
              onClick={() => onChange(addCondition(character, id))}
            >
              + {getCondition(id)?.name ?? id}
            </button>
          ))}
        </div>
      )}
      <ActiveConditions
        character={character}
        onChange={onChange}
        pickerOpen={pickerOpen}
        onClosePicker={() => setPickerOpen(false)}
        onConditionApplied={remember}
      />
      <EffectsCard
        character={character}
        onChange={onChange}
        formOpen={effectFormOpen}
        onCloseForm={() => setEffectFormOpen(false)}
      />
    </Card>
  );
}
