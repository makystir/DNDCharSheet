import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { getSpell } from '../../data/spells';
import { castSpell, castSpellAsRitual, canCastAsRitual, trackSpellEffect, type CastOutcome } from '../../logic/cast-spell';
import { castSlotOptions, planCast, type CastPlan, type SlotCastPlan } from '../../logic/spell-slot-spend';
import { generateUUID } from '../../logic/uuid';
import { SpellName } from './SpellName';
import { SpellDamageRoll } from './SpellDamageRoll';
import { hasSpellDamage } from '../../logic/spell-damage-roll';
import styles from './CastSpellControl.module.css';

export interface CastSpellControlProps {
  character: Character;
  spellId: string;
  onChange: (next: Character) => void;
  /**
   * App-level Toast sink: the result text (slot used, Concentration changes). A spell with a countable
   * duration also passes a Track N rounds action that adds it to the Effects list.
   */
  onNotify?: (message: string, action?: { label: string; onAction: () => void }) => void;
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
  // The slot level of the latest cast, so Roll damage uses it (O32). Null until this control casts the spell.
  const [castLevel, setCastLevel] = useState<number | null>(null);
  // The toast action runs after the render that follows the cast, so it adds the effect to the newest character.
  const latest = useRef(character);
  useEffect(() => {
    latest.current = character;
  }, [character]);
  const spell = getSpell(spellId);
  if (!spell) return null;
  const options = castSlotOptions(character, spell.level);
  const plan = planCast(character, spell.level);
  const blocked = plan.kind === 'none' ? plan.reason : undefined;

  const finish = (out: CastOutcome) => {
    onChange(out.character);
    latest.current = out.character;
    const offer = out.track;
    if (!offer) {
      onNotify?.(out.message);
      return;
    }
    onNotify?.(out.message, {
      label: `Track ${offer.rounds} rounds`,
      onAction: () => onChange(trackSpellEffect(latest.current, offer, generateUUID())),
    });
  };

  const cast = (chosen?: SlotCastPlan) => {
    setPicking(false);
    const out = castSpell(character, spellId, chosen);
    if (out) {
      const used: CastPlan = chosen ?? plan;
      setCastLevel(used.kind === 'slot' ? used.level : spell.level);
      finish(out);
    }
  };

  const castRitual = () => {
    setPicking(false);
    const out = castSpellAsRitual(character, spellId);
    if (out) finish(out);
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
      {canCastAsRitual(character, spellId) && (
        <button
          type="button"
          className={styles.castBtn}
          aria-label={`Cast ${spell.name} as a Ritual`}
          title="Ritual: takes 10 minutes longer, uses no spell slot, and can't be cast at a higher level."
          onClick={castRitual}
        >
          Cast as Ritual
        </button>
      )}
      {blocked && (
        <span className={styles.note} role="note">
          {blocked}
        </span>
      )}
      {castLevel !== null && hasSpellDamage(spellId) && (
        <SpellDamageRoll character={character} spellId={spellId} slotLevel={castLevel} />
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
