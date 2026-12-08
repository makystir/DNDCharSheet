import { useState } from 'react';
import { BookMarked } from 'lucide-react';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { SectionHeader } from '../../shared/SectionHeader';
import { SpellName } from '../../shared/SpellName';
import { alreadyGrantedText } from '../../../logic/proficiency-granted';
import { applyDiscoveriesSpell, discoveriesCanReplace, discoveriesOptions } from '../../../logic/magical-discoveries';
import { DISCOVERIES_COUNT, bardMaxSlotLevel, discoveriesSpellIds, loreBardLevel } from '../../../logic/lore-core';
import fields from '../../shared/FeatSpellPickFields.module.css';
import styles from './PactTomeCard.module.css';

export interface MagicalDiscoveriesCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * College of Lore Magical Discoveries (PHB 2024 "College of Lore: Magical Discoveries", printed pp.66-67): two spells
 * from the Cleric, Druid or Wizard lists, each a cantrip or a level the Bard has slots for. "You always have the chosen
 * spells prepared, and whenever you gain a Bard level, you can replace one of the spells with another spell that meets
 * these requirements." They are always prepared and outside the prepared cap. Renders nothing without College of Lore
 * at Bard 6+. Carries `fix-magical-discoveries`. All rules live in logic/lore-core.ts and logic/magical-discoveries.ts.
 */
export function MagicalDiscoveriesCard({ character, onChange }: MagicalDiscoveriesCardProps) {
  const [message, setMessage] = useState('');
  const bardLevel = loreBardLevel(character);
  if (bardLevel === undefined) return null;
  const chosen = discoveriesSpellIds(character);
  const canReplace = discoveriesCanReplace(character);
  const choose = (slot: number, spellId: string) => {
    if (!spellId) return;
    const next = applyDiscoveriesSpell(character, slot, spellId);
    if (next === character) {
      setMessage('That spell cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage('');
  };
  return (
    <Card anchor="magical-discoveries">
      <SectionHeader icon={BookMarked} title="Magical Discoveries" />
      <p className={styles.cap}>
        Spells from the Cleric, Druid or Wizard lists, always prepared (
        <CalculatedValue
          label="Magical Discoveries spells"
          breakdown={{ total: chosen.length, components: [{ label: `Chosen of ${DISCOVERIES_COUNT}`, value: chosen.length }] }}
        >
          {chosen.length}
        </CalculatedValue>{' '}
        of {DISCOVERIES_COUNT} chosen). Cantrips or spells up to level {bardMaxSlotLevel(bardLevel)}. They do not count against your prepared spells.
      </p>
      {Array.from({ length: DISCOVERIES_COUNT }, (_, slot) => {
        const current = chosen[slot];
        const id = `discoveries-pick-${slot}`;
        return (
          <div className={fields.fields} key={slot}>
            <label className={fields.heading} htmlFor={id}>
              Magical Discoveries spell {slot + 1}
            </label>
            <select
              id={id}
              className={fields.select}
              value={current ?? ''}
              disabled={(current !== undefined && !canReplace) || (current === undefined && slot > chosen.length)}
              onChange={(e) => choose(slot, e.target.value)}
            >
              <option value="">Choose a spell</option>
              {discoveriesOptions(character, slot).map(({ spell, blockedBy }) => (
                <option key={spell.id} value={spell.id} disabled={blockedBy !== undefined && spell.id !== current}>
                  {spell.name} ({spell.level === 0 ? 'cantrip' : `level ${spell.level}`})
                  {blockedBy !== undefined && spell.id !== current ? ` (${alreadyGrantedText(blockedBy)})` : ''}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      {chosen.length > 0 && (
        <ul className={styles.cap} aria-label="Magical Discoveries spells">
          {chosen.map((id) => (
            <li key={id}>
              <SpellName id={id} /> <span>(always prepared)</span>
            </li>
          ))}
        </ul>
      )}
      {chosen.length === DISCOVERIES_COUNT && !canReplace && (
        <p className={fields.hint} data-testid="discoveries-locked">
          You can replace one of these spells when you gain a Bard level.
        </p>
      )}
      {message && (
        <p className={fields.hint} role="status">
          {message}
        </p>
      )}
    </Card>
  );
}