import { Sparkles } from 'lucide-react';
import type { Character } from '../../../types/character';
import { ABILITY_NAMES } from '../../../types/character';
import { getSpell } from '../../../data/spells';
import type { SpellId } from '../../../data/spells';
import {
  grantedAttackBreakdown,
  grantedSaveDcBreakdown,
  grantedSpellSources,
  type GrantedSpellSource,
} from '../../../logic/granted-spells';
import { castSpellWithoutSlot, trackSpellEffect } from '../../../logic/cast-spell';
import { characterResources } from '../../../logic/resources';
import { formatSigned } from '../../../logic/breakdown';
import { generateUUID } from '../../../logic/uuid';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { SpellName } from '../../shared/SpellName';
import { CastSpellControl } from '../../shared/CastSpellControl';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { featNeedsCantrips, featNeedsLevel1 } from '../../../logic/feat-spell-rules';
import { FeatSpellPicksCard } from './FeatSpellPicksCard';
import { HighElfCantripSwap } from './HighElfCantripSwap';
import styles from './KnownSpellsCard.module.css';

export interface GrantedSpellsCardProps {
  character: Character;
  onChange?: (next: Character) => void;
  onNotify?: (message: string, action?: { label: string; onAction: () => void }) => void;
}

function SourceBlock({
  source,
  character,
  onChange,
  onNotify,
}: {
  source: GrantedSpellSource;
  character: Character;
  onChange?: (next: Character) => void;
  onNotify?: GrantedSpellsCardProps['onNotify'];
}) {
  const dc = grantedSaveDcBreakdown(character, source);
  const attack = grantedAttackBreakdown(character, source);
  const resources = characterResources(character);
  const castFree = (spellId: SpellId, resourceId: string) => {
    if (!onChange) return;
    const out = castSpellWithoutSlot(character, spellId, resourceId);
    if (!out) return;
    onChange(out.character);
    const offer = out.track;
    if (offer) {
      onNotify?.(out.message, {
        label: `Track ${offer.rounds} rounds`,
        onAction: () => onChange(trackSpellEffect(out.character, offer, generateUUID())),
      });
    } else onNotify?.(out.message);
  };
  const row = (id: SpellId) => {
    const spell = getSpell(id);
    const free = source.freeCasts.find((f) => f.spellId === id);
    const state = free?.resource ? resources.find((r) => r.id === free.resource) : undefined;
    return (
      <li key={id} className={styles.item}>
        <SpellName id={id} />
        {source.alwaysPrepared && (spell?.level ?? 0) > 0 && <span className={styles.tag}>Always prepared</span>}
        {spell?.concentration && <span className={styles.tag}>Concentration</span>}
        {state && (
          <span className={styles.tag}>
            {state.remaining} of {state.max} free {state.max === 1 ? 'cast' : 'casts'} per Long Rest
          </span>
        )}
        {onChange && (
          <span className={styles.actions}>
            {state && free?.resource && (
              <button
                type="button"
                className={styles.editBtn}
                disabled={state.remaining <= 0}
                aria-label={`Cast ${spell?.name ?? id} without a spell slot`}
                onClick={() => castFree(id, free.resource!)}
              >
                Cast free
              </button>
            )}
            <CastSpellControl character={character} spellId={id} onChange={onChange} onNotify={onNotify} />
          </span>
        )}
      </li>
    );
  };
  return (
    <section className={styles.classBlock} aria-label={`${source.label} spells`}>
      <h4 className={styles.className}>{source.label}</h4>
      {source.ability ? (
        <p className={styles.empty}>
          Spellcasting ability: {ABILITY_NAMES[source.ability]}. Spell save DC{' '}
          {dc && (
            <CalculatedValue label={`${source.label} spell save DC`} breakdown={dc}>
              {dc.total}
            </CalculatedValue>
          )}
          , spell attack{' '}
          {attack && (
            <CalculatedValue label={`${source.label} spell attack`} breakdown={attack}>
              {formatSigned(attack.total)}
            </CalculatedValue>
          )}
          .
        </p>
      ) : (
        <p className={styles.empty} role="note">
          No spellcasting ability chosen yet (Intelligence, Wisdom or Charisma), so no save DC or spell attack is shown.
        </p>
      )}
      {(source.origin !== 'feat' || source.cantrips.length > 0 || featNeedsCantrips(source.originId)) && (
        <>
          <h5 className={styles.groupHeading}>Cantrips ({source.cantrips.length})</h5>
          {source.cantrips.length === 0 ? (
            <p className={styles.empty}>No cantrips chosen yet.</p>
          ) : (
            <ul className={styles.list} aria-label={`${source.label} cantrips`}>
              {source.cantrips.map(row)}
            </ul>
          )}
        </>
      )}
      {(source.spells.length > 0 || (source.origin === 'feat' && featNeedsLevel1(source.originId))) && (
        <>
          <h5 className={styles.groupHeading}>Spells ({source.spells.length})</h5>
          {source.spells.length === 0 ? (
            <p className={styles.empty}>No level 1 spell chosen yet.</p>
          ) : (
            <ul className={styles.list} aria-label={`${source.label} prepared spells`}>
              {source.spells.map(row)}
            </ul>
          )}
        </>
      )}
      {source.upcoming.length > 0 && (
        <p className={styles.empty}>
          Later:{' '}
          {source.upcoming.map((u, i) => (
            <span key={u.spellId}>
              {i > 0 && ', '}
              <SpellName id={u.spellId} /> at character level {u.minLevel}
            </span>
          ))}
          .
        </p>
      )}
    </section>
  );
}

/**
 * Spells from a species trait or the Magic Initiate feat, outside any class (PHB 2024
 * pp.186-197, p.201). Each source shows its own spellcasting ability, save DC and spell
 * attack (with breakdown tooltips), its cantrips and always-prepared spells, the free
 * casts left until a Long Rest, and the lineage spells still to come. Renders nothing
 * when the character has no such source.
 */
export function GrantedSpellsCard({ character, onChange, onNotify }: GrantedSpellsCardProps) {
  const sources = grantedSpellSources(character);
  const species = sources.filter((s) => s.origin === 'species');
  const feats = sources.filter((s) => s.origin === 'feat');
  if (sources.length === 0) return null;
  return (
    <>
      {onChange && <FeatSpellPicksCard character={character} onChange={onChange} />}
      {species.length > 0 && (
        <Card>
          <SectionHeader icon={Sparkles} title="Species spells" />
          {species.map((s) => (
            <SourceBlock key={s.id} source={s} character={character} onChange={onChange} onNotify={onNotify} />
          ))}
          {onChange && <HighElfCantripSwap character={character} onChange={onChange} />}
        </Card>
      )}
      {feats.length > 0 && (
        <Card>
          <SectionHeader icon={Sparkles} title="Feat spells" />
          {feats.map((s) => (
            <SourceBlock key={s.id} source={s} character={character} onChange={onChange} onNotify={onNotify} />
          ))}
        </Card>
      )}
    </>
  );
}
