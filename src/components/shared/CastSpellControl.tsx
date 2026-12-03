import { useState } from 'react';
import type { Character } from '../../types/character';
import { getSpell } from '../../data/spells';
import { castSpell } from '../../logic/cast-spell';
import { castSlotOptions, planCast, type SlotCastPlan } from '../../logic/spell-slot-spend';
import { SpellName } from './SpellName';
import styles from './CastSpellControl.module.css';

export interface CastSpellControlProps {
  character: Character;
  spellId: string;
  onChange: (next: Character) => void;
  /** App-level Toast sink: the result text (slot used, Concentration changes). */
  onNotify?: (message: string) => void;
}

const slotLabel = (o: SlotCastPlan) => (o.source === 'pact' ? `Pact Magic, level ${o.level}` : `Level ${o.level}`);

/**
 * The Cast button for one spell (UX report P8). A cantrip, or a spell with only one slot that can cast
 * it, casts at once. When a higher slot is also available, one extra tap opens a row of slot buttons
 * (lowest first). The app does not work out what a higher slot changes; the row names the spell, whose
 * tooltip holds its "Using a Higher-Level Spell Slot" text.
 */
export function CastSpellControl({ character, spellId, onChange, onNotify }: CastSpellControlProps) {
  const [picking, setPicking] = useState(false);
  const spell = getSpell(spellId);
  if (!spell) return null;
  const options = castSlotOptions(character, spell.level);
  const plan = planCast(character, spell.level);
  const blocked = plan.kind === 'none' ? plan.reason : undefined;

  const cast = (chosen?: SlotCastPlan) => {
    setPicking(false);
    const out = castSpell(character, spellId, chosen);
    if (!out) return;
    onChange(out.character);
    onNotify?.(out.message);
  };

  const onCastClick = () => (options.length > 1 ? setPicking(true) : cast());

  return (
    <>
      <button
        type="button"
        className={styles.castBtn}
        aria-label={`Cast ${spell.name}`}
        aria-expanded={options.length > 1 ? picking : undefined}
        disabled={blocked !== undefined}
        onClick={onCastClick}
      >
        Cast
      </button>
      {blocked && (
        <span className={styles.note} role="note">
          {blocked}
        </span>
      )}
      {picking && options.length > 1 && (
        <span className={styles.picker} role="group" aria-label={`Slot for ${spell.name}`}>
          <span className={styles.pickerText}>
            Cast <SpellName id={spellId} /> with a slot (read its higher-level text before choosing):
          </span>
          {options.map((o) => (
            <button
              key={`${o.source}-${o.level}`}
              type="button"
              className={styles.slotBtn}
              aria-label={`Cast ${spell.name} with ${o.source === 'pact' ? `a Pact Magic slot (level ${o.level})` : `a level ${o.level} slot`}`}
              onClick={() => cast(o)}
            >
              {slotLabel(o)}
            </button>
          ))}
          <button type="button" className={styles.cancelBtn} onClick={() => setPicking(false)}>
            Cancel
          </button>
        </span>
      )}
    </>
  );
}
