import { useState } from 'react';
import { BookMarked } from 'lucide-react';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { SectionHeader } from '../../shared/SectionHeader';
import { SpellName } from '../../shared/SpellName';
import { alreadyGrantedText } from '../../../logic/proficiency-granted';
import { retrainingEnabled } from '../../../logic/retraining';
import { applySavantSpell, savantOptions } from '../../../logic/savant-spells';
import { savantMaxLevel, savantSchool, savantSpellIds, savantSpellsOwed } from '../../../logic/savant-core';
import fields from '../../shared/FeatSpellPickFields.module.css';
import styles from './PactTomeCard.module.css';

export interface SavantSpellsCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The free spells of a Wizard Savant (Abjurer, Diviner, Evoker, Illusionist; PHB 2024 "Abjuration Savant" and its three
 * siblings): two spells of the school of level 2 or lower at the subclass, then one more each time a new level of
 * spell slots is reached, all added to the spellbook for free. They do not count toward the spellbook allowance and
 * can be prepared like any spellbook spell. Renders nothing without a Savant subclass. Carries `fix-savant-spells`.
 * All rules live in logic/savant-core.ts and logic/savant-spells.ts.
 */
export function SavantSpellsCard({ character, onChange }: SavantSpellsCardProps) {
  const [message, setMessage] = useState('');
  const school = savantSchool(character);
  if (school === undefined) return null;
  const need = savantSpellsOwed(character);
  const chosen = savantSpellIds(character);
  const retraining = retrainingEnabled(character);
  const choose = (index: number, spellId: string) => {
    if (!spellId) return;
    const next = applySavantSpell(character, index, spellId);
    if (next === character) {
      setMessage('That spell cannot be chosen right now.');
      return;
    }
    onChange(next);
    setMessage('');
  };
  const slots = Array.from({ length: need }, (_, i) => i);
  return (
    <Card anchor="savant-spells">
      <SectionHeader icon={BookMarked} title={`${titleCase(school)} Savant spells`} />
      <p className={styles.cap}>
        Free {titleCase(school)} spells in your spellbook (
        <CalculatedValue
          label="Savant spells"
          breakdown={{ total: chosen.length, components: [{ label: `Chosen of ${need} earned`, value: chosen.length }] }}
        >
          {chosen.length}
        </CalculatedValue>{' '}
        of {need} chosen). They do not count toward your spellbook allowance.
      </p>
      {slots.map((i) => {
        const current = chosen[i];
        const locked = current !== undefined && !retraining;
        const maxLevel = savantMaxLevel(i);
        const id = `savant-pick-${i}`;
        return (
          <div className={fields.fields} key={i}>
            <label className={fields.heading} htmlFor={id}>
              Savant spell {i + 1} (level {maxLevel} or lower)
            </label>
            <select
              id={id}
              className={fields.select}
              value={current ?? ''}
              disabled={locked || (current === undefined && i > chosen.length)}
              onChange={(e) => choose(i, e.target.value)}
            >
              <option value="">Choose a {titleCase(school)} spell</option>
              {savantOptions(character, i).map(({ spell, blockedBy }) => (
                <option key={spell.id} value={spell.id} disabled={blockedBy !== undefined && spell.id !== current}>
                  {spell.name} (level {spell.level})
                  {blockedBy !== undefined && spell.id !== current ? ` (${alreadyGrantedText(blockedBy)})` : ''}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      {chosen.length > 0 && (
        <ul className={styles.cap} aria-label="Savant spells in your spellbook">
          {chosen.map((id) => (
            <li key={id}>
              <SpellName id={id} /> <span>(Savant spell, free)</span>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p className={fields.hint} role="status">
          {message}
        </p>
      )}
      <p className={styles.cite}>
        PHB 2024 {titleCase(school)} Savant: choose two Wizard spells of the school, each level 2 or lower, and add them to
        your spellbook for free; whenever you gain access to a new level of spell slots in this class, add one more of a
        level you have slots for.{!retraining ? ' A chosen spell stays unless the retraining house rule is on.' : ''}
      </p>
    </Card>
  );
}
