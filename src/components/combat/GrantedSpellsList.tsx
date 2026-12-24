import { useEffect, useRef, useState } from 'react';
import type { Character } from '../../types/character';
import { ABILITY_NAMES } from '../../types/character';
import { getSpell, type SpellId } from '../../data/spells';
import { formatSigned } from '../../logic/breakdown';
import {
  grantedAttackBreakdown,
  grantedSaveDcBreakdown,
  type GrantedSpellSource,
} from '../../logic/granted-spells';
import { castSpellWithoutSlot, canCastAsRitual, trackSpellEffect } from '../../logic/cast-spell';
import { characterResources } from '../../logic/resources';
import { castSlotOptions } from '../../logic/spell-slot-spend';
import { hasSpellDamage } from '../../logic/spell-damage-roll';
import { generateUUID } from '../../logic/uuid';
import { CalculatedValue } from '../shared/CalculatedValue';
import { CastSpellControl } from '../shared/CastSpellControl';
import { SpellDamageRoll } from '../shared/SpellDamageRoll';
import { SpellName } from '../shared/SpellName';
import castStyles from '../shared/CastSpellControl.module.css';
import styles from './SpellcastingQuickCard.module.css';

export interface GrantedSpellsListProps {
  character: Character;
  /** Sources with the spells to list already filtered (no spell the class lists already show). */
  sources: GrantedSpellSource[];
  onChange: (next: Character) => void;
  onNotify?: (message: string, action?: { label: string; onAction: () => void }) => void;
}

/** One granted spell: Cast (slot, or a free cast tracked by `species.<spellId>` / the feat's pool) and Roll damage. */
function GrantedSpellRow({
  character,
  source,
  spellId,
  onChange,
  onNotify,
}: {
  character: Character;
  source: GrantedSpellSource;
  spellId: SpellId;
  onChange: (next: Character) => void;
  onNotify?: GrantedSpellsListProps['onNotify'];
}) {
  // The roll after a free cast: the spell's own level (a free cast uses no higher slot).
  const [freeCastLevel, setFreeCastLevel] = useState<number | null>(null);
  const latest = useRef(character);
  useEffect(() => {
    latest.current = character;
  }, [character]);
  const spell = getSpell(spellId);
  if (!spell) return null;
  const free = source.freeCasts.find((f) => f.spellId === spellId);
  const state = free?.resource ? characterResources(character).find((r) => r.id === free.resource) : undefined;
  // A character with no slot and no ritual way to cast the spell only sees the free cast, not a disabled Cast.
  const slotCastPossible =
    spell.level === 0 || castSlotOptions(character, spell.level).length > 0 || canCastAsRitual(character, spellId);
  const showSlotCast = slotCastPossible || !state;

  const castFree = () => {
    if (!free?.resource) return;
    const out = castSpellWithoutSlot(character, spellId, free.resource);
    if (!out) return;
    onChange(out.character);
    latest.current = out.character;
    setFreeCastLevel(spell.level);
    const offer = out.track;
    if (offer) {
      onNotify?.(out.message, {
        label: `Track ${offer.rounds} rounds`,
        onAction: () => onChange(trackSpellEffect(latest.current, offer, generateUUID())),
      });
    } else onNotify?.(out.message);
  };

  return (
    <li className={styles.spell}>
      <span className={styles.spellName}>
        <SpellName id={spellId} />
      </span>
      <span className={styles.spellMeta}>
        {spell.castingTime.split(',')[0]}
        {spell.concentration && <span className={styles.tag}>Conc.</span>}
        {state && (
          <span className={styles.tag}>
            {state.remaining} of {state.max} free {state.max === 1 ? 'cast' : 'casts'}
          </span>
        )}
        {state && free?.resource && (
          <button
            type="button"
            className={castStyles.castBtn}
            disabled={state.remaining <= 0}
            aria-label={`Cast ${spell.name} without a spell slot`}
            onClick={castFree}
          >
            Cast free
          </button>
        )}
        {showSlotCast && <CastSpellControl character={character} spellId={spellId} onChange={onChange} onNotify={onNotify} />}
        {freeCastLevel !== null && hasSpellDamage(spellId) && (
          <SpellDamageRoll character={character} spellId={spellId} slotLevel={freeCastLevel} />
        )}
      </span>
    </li>
  );
}

/**
 * "Granted spells" on Combat: spells from a species, a feat or the like (a Tiefling's legacy
 * spells, Magic Initiate, an Elf's lineage), listed by source. Each source shows its save DC and
 * spell attack bonus with a breakdown (PHB 2024 ch.7 "Spellcasting": DC = 8 + Proficiency Bonus +
 * spellcasting ability modifier; attack = Proficiency Bonus + that modifier). The ability is the one
 * chosen with the species or feat. It works for a character with no class spellcasting.
 */
export function GrantedSpellsList({ character, sources, onChange, onNotify }: GrantedSpellsListProps) {
  return (
    <>
      {sources.map((source) => {
        const dc = grantedSaveDcBreakdown(character, source);
        const attack = grantedAttackBreakdown(character, source);
        return (
          <section key={source.id} className={styles.lists} aria-label={`${source.label} spells to cast`}>
            <h4 className={styles.className}>{source.label}</h4>
            {source.ability && dc && attack ? (
              <div className={styles.stats}>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>Save DC</span>
                  <CalculatedValue label={`${source.label} Spell Save DC`} breakdown={dc}>
                    {dc.total}
                  </CalculatedValue>
                </span>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>Spell attack</span>
                  <CalculatedValue label={`${source.label} Spell Attack Bonus`} breakdown={attack}>
                    {formatSigned(attack.total)}
                  </CalculatedValue>
                </span>
                <span className={styles.note}>Uses {ABILITY_NAMES[source.ability]}.</span>
              </div>
            ) : (
              <p className={styles.note} role="note">
                Pick Intelligence, Wisdom or Charisma on the <a href="#spells">Spells page</a> to see the save DC and spell attack.
              </p>
            )}
            {source.cantrips.length > 0 && (
              <>
                <h5 className={styles.listHeading}>Cantrips</h5>
                <ul className={styles.spellList} aria-label={`${source.label} cantrips`}>
                  {source.cantrips.map((id) => (
                    <GrantedSpellRow key={id} character={character} source={source} spellId={id} onChange={onChange} onNotify={onNotify} />
                  ))}
                </ul>
              </>
            )}
            {source.spells.length > 0 && (
              <>
                <h5 className={styles.listHeading}>Spells</h5>
                <ul className={styles.spellList} aria-label={`${source.label} leveled spells`}>
                  {source.spells.map((id) => (
                    <GrantedSpellRow key={id} character={character} source={source} spellId={id} onChange={onChange} onNotify={onNotify} />
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
