import { Sparkles } from 'lucide-react';
import type { Character } from '../../types/character';
import { getSpell, type SpellId } from '../../data/spells';
import { formatSigned } from '../../logic/breakdown';
import {
  anySpellcaster,
  perClassSpellcasting,
} from '../../logic/spellcasting';
import { setConcentrating } from '../../logic/concentration';
import { knownSpellsByClass } from '../../logic/known-spells';
import { combatGrantedSources } from '../../logic/granted-spells';
import { pactSlots, planCast, setPactExpended, setSlotsExpended, slotLevels } from '../../logic/spell-slot-spend';
import { isPinned, togglePinnedSpell } from '../../logic/pins';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { CastSpellControl } from '../shared/CastSpellControl';
import { SpellSlotTracker } from '../shared/SpellSlotTracker';
import { PinButton } from '../shared/PinButton';
import { SpellName } from '../shared/SpellName';
import { GrantedSpellsList } from './GrantedSpellsList';
import styles from './SpellcastingQuickCard.module.css';

export interface SpellcastingQuickCardProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Optional app-level Toast sink (Concentration changes). */
  onNotify?: (message: string) => void;
}

/**
 * Spellcasting at a glance for the Combat page: save DC and spell attack per
 * casting class, spell slots you tap to spend or recover, and the cantrips and
 * prepared spells with their casting time and Concentration / Ritual tags (each
 * name opens its spell tooltip). The full lists are edited on the Spells page.
 * A character with no class spellcasting (a Tiefling Fighter) gets the card with only the granted
 * spells from a species or feat; it renders nothing when there are none either.
 */
export function SpellcastingQuickCard({ character, onChange, onNotify }: SpellcastingQuickCardProps) {
  const isCaster = anySpellcaster(character);
  const casters = perClassSpellcasting(character);
  const levels = slotLevels(character);
  const pact = pactSlots(character);
  const known = knownSpellsByClass(character);
  // Pinned spells that are on the sheet are listed first and left out of their class lists (UX report P18).
  const everyKnown = new Set(known.flatMap((k) => [...k.cantrips, ...k.prepared]));
  const pinnedIds = (character.pinnedSpells ?? []).filter((id) => everyKnown.has(id as SpellId));
  const grantedSources = combatGrantedSources(character, everyKnown);
  const notPinned = (ids: readonly string[]) => ids.filter((id) => !pinnedIds.includes(id));

  // Same Concentration logic as the Spells > Prepared toggle (logic/concentration.ts).
  const toggleConcentration = (id: string, on: boolean) => {
    const out = setConcentrating(character, id as SpellId, on);
    onChange(out.character);
    onNotify?.(out.message);
  };

  const spellRow = (id: string) => {
    const spell = getSpell(id);
    if (!spell) return null;
    const concentratingHere = character.concentration?.spellId === id;
    const pinned = isPinned(character.pinnedSpells, id);
    // Audit I-11: Track concentration is for a spell cast another way (a scroll, an item), where Cast is not available
    // here. It shows when no slot can cast the spell, or to stop tracking. The Spells page keeps the toggle for every spell.
    const showTrack = spell.concentration && (concentratingHere || planCast(character, spell.level).kind === 'none');
    return (
      <li key={id} className={styles.spell}>
        <span className={styles.spellName}>
          <SpellName id={id} />
        </span>
        <span className={styles.spellMeta}>
          {spell.castingTime.split(',')[0]}
          {spell.concentration && <span className={styles.tag}>Conc.</span>}
          {spell.ritual && <span className={styles.tag}>Ritual</span>}
          <CastSpellControl character={character} spellId={id} onChange={onChange} onNotify={onNotify} />
          <PinButton name={spell.name} pinned={pinned} onToggle={() => onChange(togglePinnedSpell(character, id))} />
          {showTrack && (
            <button
              type="button"
              className={styles.concBtn}
              aria-pressed={concentratingHere}
              aria-label={concentratingHere ? `Stop tracking concentration on ${spell.name}` : `Track concentration on ${spell.name} (cast another way)`}
              onClick={() => toggleConcentration(id, !concentratingHere)}
            >
              {concentratingHere ? 'Stop tracking' : 'Track concentration'}
            </button>
          )}
        </span>
      </li>
    );
  };

  if (!isCaster && grantedSources.length === 0) return null;

  return (
    <Card>
      <SectionHeader icon={Sparkles} title="Spellcasting" />
      {casters.length > 0 && <div className={styles.stats}>
        {casters.map((c) => (
          <div key={c.classId} className={styles.statGroup}>
            {casters.length > 1 && <span className={styles.className}>{c.className}</span>}
            <span className={styles.stat}>
              <span className={styles.statLabel}>Save DC</span>
              <CalculatedValue label={`${c.className} Spell Save DC`} breakdown={c.saveDc}>
                {c.saveDc.total}
              </CalculatedValue>
            </span>
            <span className={styles.stat}>
              <span className={styles.statLabel}>Spell attack</span>
              <CalculatedValue label={`${c.className} Spell Attack Bonus`} breakdown={c.attack}>
                {formatSigned(c.attack.total)}
              </CalculatedValue>
            </span>
          </div>
        ))}
      </div>}

      {(levels.length > 0 || pact) && (
        <div className={styles.slots} aria-label="Spell slots" role="group">
          {levels.map((s) => (
            <SpellSlotTracker
              key={s.level}
              label={`Level ${s.level}`}
              max={s.max}
              expended={s.expended}
              layout="pips"
              onSet={(n) => onChange(setSlotsExpended(character, s.level, n))}
            />
          ))}
          {pact && (
            <SpellSlotTracker
              label={`Pact Magic (level ${pact.slotLevel})`}
              max={pact.max}
              expended={pact.expended}
              layout="pips"
              onSet={(n) => onChange(setPactExpended(character, n))}
            />
          )}
          <p className={styles.note}>
            Spell slots come back on a Long Rest{pact ? '; Pact Magic slots on a Short or Long Rest' : ''}.
          </p>
        </div>
      )}

      {pinnedIds.length > 0 && (
        <section className={styles.lists} aria-label="Pinned spells">
          <h5 className={styles.listHeading}>Pinned</h5>
          <ul className={styles.spellList}>{pinnedIds.map(spellRow)}</ul>
        </section>
      )}
      {known.map((k) => {
        const cantrips = notPinned(k.cantrips);
        const prepared = notPinned(k.prepared);
        return (
        <section key={k.classId} className={styles.lists} aria-label={`${k.className} spells to cast`}>
          {known.length > 1 && <h4 className={styles.className}>{k.className}</h4>}
          {cantrips.length > 0 && (
            <>
              <h5 className={styles.listHeading}>Cantrips</h5>
              <ul className={styles.spellList}>{cantrips.map(spellRow)}</ul>
            </>
          )}
          {prepared.length > 0 && (
            <>
              <h5 className={styles.listHeading}>Prepared</h5>
              {[...new Set(prepared.map((id) => getSpell(id)?.level ?? 0))].map((level) => (
                <div key={level} className={styles.levelGroup}>
                  <span className={styles.levelBadge}>Level {level}</span>
                  <ul className={styles.spellList} aria-label={`${k.className} level ${level} spells`}>
                    {prepared.filter((id) => (getSpell(id)?.level ?? 0) === level).map(spellRow)}
                  </ul>
                </div>
              ))}
            </>
          )}
          {k.cantrips.length === 0 && k.prepared.length === 0 && (
            <p className={styles.note}>
              No spells chosen yet. Pick them on the <a href="#spells/prepared">Spells page</a>.
            </p>
          )}
        </section>
        );
      })}
      {grantedSources.length > 0 && (
        <section className={styles.lists} aria-label="Granted spells">
          <h5 className={styles.listHeading}>Granted spells</h5>
          <GrantedSpellsList character={character} sources={grantedSources} onChange={onChange} onNotify={onNotify} />
        </section>
      )}
      {isCaster && (
      <p className={styles.note}>
        Cast spends a slot and starts Concentration for you. For a spell you cast another way, switch Concentration on from the Spells page.
      </p>
      )}
      <p className={styles.note}>
        <a href="#spells">Open the Spells page</a> to change your spells.
      </p>
    </Card>
  );
}
