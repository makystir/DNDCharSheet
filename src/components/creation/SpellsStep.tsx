import { useMemo } from 'react';
import type { SpellId } from '../../data/spells';
import { getSpell } from '../../data/spells';
import { getClass } from '../../data/classes';
import {
  PACT_TOME_CANTRIPS,
  PACT_TOME_RITUALS,
  pactTomeCantripPool,
  pactTomeRitualPool,
  type WizardSpellPicks,
} from '../../logic/pact-tome';
import { startingChoicesFor } from '../../logic/starting-choices';
import { startingSpellPools } from '../../logic/starting-spells';
import { recommendedSpellsFor } from '../../data/recommended-spells';
import { SpellPickList } from '../shared/SpellPickList';
import { SpellNameList } from '../shared/SpellName';
import { CalculatedValue } from '../shared/CalculatedValue';
import type { Breakdown } from '../../logic/breakdown';
import styles from './CreationWizard.module.css';

export interface SpellsStepProps {
  classId: string;
  /** The picks so far, in the shape stored at character.spellcasting.byClass[classId]. */
  value: WizardSpellPicks;
  onChange: (next: WizardSpellPicks) => void;
  /** Extra cantrips from a Class Features pick (Divine Order Thaumaturge, Primal Order Magician). */
  extraCantrips?: number;
  /** The pick that grants them, for the breakdown. */
  extraCantripSource?: string;
  /** Warlock with the Pact of the Tome: also pick the Book of Shadows spells (PHB 2024 p.156). */
  withPactTome?: boolean;
  /** Spells an invocation always prepares (Pact of the Chain: Find Familiar), shown locked and not counted. */
  extraAlways?: SpellId[];
  /** Spells another source already grants (spell id to the source in words), for the class pickers' disabled rows. */
  unavailableClass?: Readonly<Record<string, string>>;
  /** The same for the Book of Shadows pickers (it also counts the class picks). */
  unavailableTome?: Readonly<Record<string, string>>;
}

/**
 * Wizard "Spells" step (casters only). Level-1 picks per startingChoicesFor:
 * cantrips, then for a Wizard a six-spell spellbook (PHB 2024 Wizard
 * "Spellbook", L7404-7408) and four prepared FROM it (L7412), or for every
 * other caster N prepared level 1 spells from the class list. 2024 has no
 * separate "memorize" step: every caster prepares its list. Nothing here blocks
 * Next: a short group is reminded about on the Overview.
 *
 * Always-prepared feature spells are shown locked and never count against the
 * prepared cap (same handling as the Spells page).
 */
export function SpellsStep({ classId, value, onChange, extraCantrips = 0, extraCantripSource, withPactTome = false, extraAlways = [], unavailableClass = {}, unavailableTome = {} }: SpellsStepProps) {
  const choices = startingChoicesFor(classId)?.spells ?? null;
  const pools = useMemo(() => startingSpellPools(classId), [classId]);
  const className = getClass(classId)?.name ?? 'class';
  if (!choices || !pools) return <p className={styles.hint}>This class has no level 1 spells.</p>;
  // The class table's cantrips plus any from the Class Features step (Thaumaturge / Magician).
  const cantripCap = choices.cantrips + extraCantrips;
  const cantripBreakdown: Breakdown = {
    total: cantripCap,
    components: [
      { label: `${className} level 1 cantrips`, value: choices.cantrips },
      { label: extraCantripSource ?? 'Extra cantrips', value: extraCantrips },
    ],
  };

  const usesBook = choices.spellbook !== null;
  // PHB 2024 class descriptions recommend starting spells; they are tagged, never required.
  const recommended = recommendedSpellsFor(classId);
  const tomeCantrips = value.pactTome?.cantrips ?? [];
  const tomeRituals = value.pactTome?.rituals ?? [];
  const required = pools.required;
  const always = [...pools.alwaysPrepared, ...extraAlways.filter((id) => !pools.alwaysPrepared.includes(id))];
  const storedCantrips = value.cantrips ?? [];
  const cantrips = [...required.filter((id) => !storedCantrips.includes(id)), ...storedCantrips];
  const book = value.spellbook ?? [];
  const prepared = (value.prepared ?? []).filter((id) => !always.includes(id));

  const toggleCantrip = (id: SpellId, checked: boolean) => {
    if (checked) {
      if (!pools.cantrips.some((s) => s.id === id)) return; // only the class cantrip list
      if (cantrips.includes(id) || cantrips.length >= cantripCap) return;
      onChange({ ...value, cantrips: [...cantrips, id] });
    } else {
      if (required.includes(id)) return;
      onChange({ ...value, cantrips: cantrips.filter((c) => c !== id) });
    }
  };

  const toggleBook = (id: SpellId, checked: boolean) => {
    const cap = choices.spellbook ?? 0;
    if (checked) {
      if (!pools.leveled.some((s) => s.id === id)) return; // only the class spell list
      if (book.includes(id) || book.length >= cap) return;
      onChange({ ...value, spellbook: [...book, id] });
    } else {
      // A spell that leaves the spellbook can no longer be prepared.
      onChange({
        ...value,
        spellbook: book.filter((b) => b !== id),
        prepared: prepared.filter((p) => p !== id),
      });
    }
  };

  const togglePrepared = (id: SpellId, checked: boolean) => {
    if (always.includes(id)) return;
    if (checked) {
      // Only the class spell list; a spellbook caster prepares only from its book.
      if (!pools.leveled.some((s) => s.id === id) || (usesBook && !book.includes(id))) return;
      if (prepared.includes(id) || prepared.length >= choices.prepared) return;
      onChange({ ...value, prepared: [...prepared, id] });
    } else {
      onChange({ ...value, prepared: prepared.filter((p) => p !== id) });
    }
  };

  // Pact of the Tome (PHB 2024 p.156): any class's cantrips and level 1 Ritual spells, none the
  // Warlock already has prepared. The pools drop spells already chosen above.
  // The class picks block the Book (the reason names them); every other source comes from unavailableTome.
  const classHeld: Record<string, string> = {};
  for (const id of [...cantrips, ...prepared, ...always]) classHeld[id] = `your ${className} spells`;
  const tomeBlocked: Record<string, string> = { ...classHeld, ...unavailableTome };
  const tomeCantripPool = pactTomeCantripPool();
  const tomeRitualPool = pactTomeRitualPool();
  const toggleTome = (kind: 'cantrips' | 'rituals', cap: number) => (id: SpellId, checked: boolean) => {
    const current = value.pactTome?.[kind] ?? [];
    if (checked) {
      if (current.includes(id) || current.length >= cap) return;
      onChange({ ...value, pactTome: { ...value.pactTome, [kind]: [...current, id] } });
    } else {
      onChange({ ...value, pactTome: { ...value.pactTome, [kind]: current.filter((c) => c !== id) } });
    }
  };

  // A Wizard prepares only from its spellbook; others from the whole level 1 list
  // (plus any always-prepared feature spells, shown locked).
  const bookIds = new Set(book);
  const preparable = usesBook ? pools.leveled.filter((s) => bookIds.has(s.id)) : pools.leveled;
  const preparedList = [...preparable];
  for (const id of always) {
    const spell = getSpell(id);
    if (spell && !preparedList.some((s) => s.id === id)) preparedList.push(spell);
  }
  preparedList.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const counter = (testId: string, have: number, need: number, blocksFinish = false) => (
    <>
      <p className={styles.hint} role="status" data-testid={testId}>
        {have} of {need} chosen
      </p>
      {have < need && (
        <p className={styles.hint} role="note">
          {blocksFinish ? 'Required: you cannot finish until you choose these.' : 'You can finish this later: the Overview will remind you.'}
        </p>
      )}
    </>
  );

  return (
    <>
      <p className={styles.hint}>
        Casters prepare a list of spells.{' '}
        {usesBook ? 'You prepare from your spellbook. ' : ''}
        You can change your prepared spells after a Long Rest on the Spells page.
        {recommended ? ` The Player's Handbook recommends some spells for a new ${className}: they are tagged Recommended.` : ''}
      </p>

      {choices.cantrips > 0 && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>
            {className} cantrips: choose{' '}
            {extraCantrips > 0 ? (
              <CalculatedValue label={`${className} cantrips to choose`} breakdown={cantripBreakdown}>
                {cantripCap}
              </CalculatedValue>
            ) : (
              cantripCap
            )}
          </legend>
          {extraCantrips > 0 && extraCantripSource && (
            <p className={styles.hint}>Includes {extraCantrips} extra from {extraCantripSource}.</p>
          )}
          {counter('spells-cantrips-counter', cantrips.length, cantripCap)}
          <SpellPickList
            spells={pools.cantrips}
            selectedIds={cantrips}
            atCap={cantrips.length >= cantripCap}
            lockedIds={required}
            unavailableIds={unavailableClass}
            onToggle={toggleCantrip}
            showDetails
            recommendedIds={recommended?.cantrips}
            recommendedSource={recommended?.source}
          />
        </fieldset>
      )}

      {usesBook && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>Spellbook: choose {choices.spellbook}</legend>
          {counter('spells-spellbook-counter', book.length, choices.spellbook ?? 0)}
          <SpellPickList
            spells={pools.leveled}
            selectedIds={book}
            atCap={book.length >= (choices.spellbook ?? 0)}
            unavailableIds={unavailableClass}
            onToggle={toggleBook}
            showDetails
            recommendedIds={recommended?.level1}
            recommendedSource={recommended?.source}
          />
        </fieldset>
      )}

      {choices.prepared > 0 && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>
            Prepared spells: choose {choices.prepared}
            {usesBook ? ' from your spellbook' : ''}
          </legend>
          {counter('spells-prepared-counter', prepared.length, choices.prepared)}
          {always.length > 0 && (
            <p className={styles.hint}>
              Always prepared (from class features, not counted):{' '}
              <SpellNameList ids={always} />.
            </p>
          )}
          {usesBook && book.length === 0 ? (
            <p className={styles.hint}>Choose your spellbook spells first, then prepare from them.</p>
          ) : (
            <SpellPickList
              spells={preparedList}
              selectedIds={[...prepared, ...always]}
              atCap={prepared.length >= choices.prepared}
              lockedIds={always}
              lockedLabel="always prepared"
              unavailableIds={unavailableClass}
              onToggle={togglePrepared}
              showDetails
              // A Wizard's recommended spells are for the spellbook, tagged there.
              recommendedIds={usesBook ? undefined : recommended?.level1}
              recommendedSource={recommended?.source}
            />
          )}
        </fieldset>
      )}

      {withPactTome && (
        <>
          <fieldset className={styles.fieldset}>
            <legend className={styles.fieldLabel}>Book of Shadows cantrips: choose {PACT_TOME_CANTRIPS}</legend>
            <p className={styles.hint}>
              Your Pact of the Tome: three cantrips from any class&apos;s list. While the book is on your person they are
              prepared and work as Warlock spells.
            </p>
            {counter('spells-tome-cantrips-counter', tomeCantrips.length, PACT_TOME_CANTRIPS, true)}
            <SpellPickList
              spells={tomeCantripPool}
              selectedIds={tomeCantrips}
              atCap={tomeCantrips.length >= PACT_TOME_CANTRIPS}
              unavailableIds={tomeBlocked}
              onToggle={toggleTome('cantrips', PACT_TOME_CANTRIPS)}
              showDetails
              filterable
              filterLabel=" (Book of Shadows cantrips)"
            />
          </fieldset>
          <fieldset className={styles.fieldset}>
            <legend className={styles.fieldLabel}>Book of Shadows rituals: choose {PACT_TOME_RITUALS}</legend>
            <p className={styles.hint}>
              Two level 1 spells with the Ritual tag from any class&apos;s list, other than spells you already have
              prepared.
            </p>
            {counter('spells-tome-rituals-counter', tomeRituals.length, PACT_TOME_RITUALS, true)}
            <SpellPickList
              spells={tomeRitualPool}
              selectedIds={tomeRituals}
              atCap={tomeRituals.length >= PACT_TOME_RITUALS}
              unavailableIds={tomeBlocked}
              onToggle={toggleTome('rituals', PACT_TOME_RITUALS)}
              showDetails
              filterLabel=" (Book of Shadows rituals)"
            />
          </fieldset>
        </>
      )}
    </>
  );
}
