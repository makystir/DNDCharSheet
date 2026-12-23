import { BookMarked } from 'lucide-react';
import type { SpellId } from '../../../data/spells';
import type { Character } from '../../../types/character';
import { Card } from '../../shared/Card';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { SectionHeader } from '../../shared/SectionHeader';
import { SpellPickList } from '../../shared/SpellPickList';
import { proficienciesAlreadyGranted } from '../../../logic/proficiency-granted';
import {
  PACT_TOME_CANTRIPS,
  PACT_TOME_RITUALS,
  hasPactOfTheTome,
  pactTomeCantripPool,
  pactTomePicks,
  pactTomeRitualPool,
} from '../../../logic/pact-tome';
import styles from './PactTomeCard.module.css';

interface PactTomeCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

function chosenBreakdown(label: string, chosen: number, cap: number) {
  return { total: chosen, components: [{ label: `${label} of ${cap} allowed`, value: chosen }] };
}

/**
 * The Book of Shadows picks of a Warlock with the Pact of the Tome invocation: three
 * cantrips and two level 1 spells with the Ritual tag, from any class's spell list and not
 * spells the Warlock already has prepared (PHB 2024 "Eldritch Invocations: Pact of the
 * Tome", p.156). Renders nothing without the invocation. The picks are stored in
 * `spellcasting.pactTome`, the same place the wizard writes them. Carries `fix-pact-of-the-tome`.
 */
export function PactTomeCard({ character, onChange }: PactTomeCardProps) {
  if (!hasPactOfTheTome(character)) return null;
  const picks = pactTomePicks(character);
  // Spells another source grants (the Warlock's own spells, species, Magic Initiate) are listed but disabled, with the reason.
  const unavailable = proficienciesAlreadyGranted(character, 'spell', ['pact-tome']);
  const cantripPool = pactTomeCantripPool();
  const ritualPool = pactTomeRitualPool();

  const write = (next: { cantrips: SpellId[]; rituals: SpellId[] }) =>
    onChange({ ...character, spellcasting: { ...(character.spellcasting ?? {}), pactTome: next } });
  const toggle = (kind: 'cantrips' | 'rituals', cap: number) => (id: SpellId, checked: boolean) => {
    const current = picks[kind];
    if (checked) {
      if (current.includes(id) || current.length >= cap) return;
      write({ ...picks, [kind]: [...current, id] });
    } else {
      write({ ...picks, [kind]: current.filter((c) => c !== id) });
    }
  };

  return (
    <Card anchor="pact-of-the-tome">
      <SectionHeader icon={BookMarked} title="Pact of the Tome: Book of Shadows" />
      <p className={styles.cap}>
        Cantrips from any class&apos;s list, choose {PACT_TOME_CANTRIPS} (
        <CalculatedValue label="Book of Shadows cantrips" breakdown={chosenBreakdown('Cantrips chosen', picks.cantrips.length, PACT_TOME_CANTRIPS)}>
          {picks.cantrips.length}
        </CalculatedValue>{' '}
        chosen)
      </p>
      <SpellPickList
        filterable
        filterLabel="Book of Shadows cantrips"
        spells={cantripPool}
        selectedIds={picks.cantrips}
        atCap={picks.cantrips.length >= PACT_TOME_CANTRIPS}
        unavailableIds={unavailable}
        collapseUnselected={{
          label: 'cantrips you can add',
          sessionKey: `${character.id}:pact-tome:cantrips`,
          chosen: picks.cantrips.length,
          cap: PACT_TOME_CANTRIPS,
        }}
        onToggle={toggle('cantrips', PACT_TOME_CANTRIPS)}
      />
      <p className={styles.cap}>
        Level 1 spells with the Ritual tag from any class&apos;s list, choose {PACT_TOME_RITUALS} (
        <CalculatedValue label="Book of Shadows rituals" breakdown={chosenBreakdown('Rituals chosen', picks.rituals.length, PACT_TOME_RITUALS)}>
          {picks.rituals.length}
        </CalculatedValue>{' '}
        chosen)
      </p>
      <SpellPickList
        filterable
        filterLabel="Book of Shadows rituals"
        spells={ritualPool}
        selectedIds={picks.rituals}
        atCap={picks.rituals.length >= PACT_TOME_RITUALS}
        unavailableIds={unavailable}
        collapseUnselected={{
          label: 'rituals you can add',
          sessionKey: `${character.id}:pact-tome:rituals`,
          chosen: picks.rituals.length,
          cap: PACT_TOME_RITUALS,
        }}
        onToggle={toggle('rituals', PACT_TOME_RITUALS)}
      />
      <p className={styles.cite}>
        PHB 2024 &quot;Pact of the Tome&quot; (p.156): they cannot be spells you already have prepared, and while the book is on
        your person you have them prepared and they function as Warlock spells for you.
      </p>
    </Card>
  );
}
