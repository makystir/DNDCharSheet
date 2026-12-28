import { extraCantripLabel, extraCantrips } from '../../logic/class-choice-effects';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Sparkles, BookOpen } from 'lucide-react';
import type {
  Character,
  ClassEntry,
  ClassSpellcasting,
  SpellcastingState,
} from '../../types/character';
import { formatSigned } from '../../logic/breakdown';
import { primaryClass, allClasses, resolveClass } from '../../logic/classes';
import {
  alwaysPreparedSpells,
  anySpellcaster,
  casterKind,
  cantripListClassIds,
  cantripsKnown,
  cantripsKnownBreakdown,
  maxSpellLevel,
  pactMagicSlots,
  preparedCount,
  preparedCountBreakdown,
  requiredCantrips,
  spellAttackBreakdown,
  spellcastingAbility,
  spellcastingFocusOptions,
  spellListClassIds,
  spellSaveDcBreakdown,
  spellSlotMaxBreakdown,
  spellSlots,
  spellcastingClasses,
  perClassSpellcasting,
  effectiveSpellSlots,
  pactMagicSlotsForClass,
  combinedCasterLevel,
  highestCastableSpellLevel,
  canCastPreparedSpell,
  entryIsSpellcaster,
  classAlwaysPreparedSpells,
  classRequiredCantrips,
  classCantripsKnown,
  classCantripsKnownBreakdown,
  classPreparedCount,
  classPreparedCountBreakdown,
  classMaxPreparedLevel,
  classSpellListClassIds,
  classCantripListClassIds,
  classUsesSpellbook,
  illegalSpellSelections,
  isSpellLegalForEntry,
  removeIllegalSpellSelections,
} from '../../logic/spellcasting';
import { wizardSpellbookSize } from '../../logic/starting-choices';
import type { IllegalSpellSelection } from '../../logic/spellcasting';
import { proficienciesAlreadyGranted } from '../../logic/proficiency-granted';
import { MysticArcanumCard } from './spells/MysticArcanumCard';
import { getClass } from '../../data/classes';
import { SPELLCASTING_DESCRIPTORS } from '../../data/spell-progression';
import { getSpell, spellsForClass } from '../../data/spells';
import type { CatalogSpell, SpellId } from '../../data/spells';
import { ABILITY_NAMES } from '../../types/character';
import { setConcentrating as setConcentratingLogic } from '../../logic/concentration';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { SpellSlotTracker } from '../shared/SpellSlotTracker';
import { setPactExpended, setSlotsExpended } from '../../logic/spell-slot-spend';
import { Card } from '../shared/Card';
import { CollapsibleSection } from '../shared/CollapsibleSection';
import { EmptyState } from '../shared/EmptyState';
import { SpellPickList } from '../shared/SpellPickList';
import { SpellFilterBar } from '../shared/SpellFilterBar';
import { EMPTY_SPELL_FILTER, matchesSpellFilter, type SpellFilterState } from '../shared/spellFilter';
import { SpellName, SpellNameList } from '../shared/SpellName';
import { SpellText } from '../shared/SpellText';
import { SummonSpiritPanel } from '../shared/SummonSpiritPanel';
import { SPELL_SOURCE_NOTE } from '../../logic/spell-source';
import { KnownSpellsCard } from './spells/KnownSpellsCard';
import { GrantedSpellsCard } from './spells/GrantedSpellsCard';
import { PactTomeCard } from './spells/PactTomeCard';
import { SavantSpellsCard } from './spells/SavantSpellsCard';
import { MagicalDiscoveriesCard } from './spells/MagicalDiscoveriesCard';
import { wizardBookIds } from '../../logic/savant-core';
import { SCHOOL_LABELS } from '../shared/spellSchoolLabels';
import { SubTabBar } from '../shared/SubTabBar';
import { useTabOrder } from '../../hooks/useTabOrder';
import { loadLastSubTab, saveLastSubTab } from '../../logic/sub-tab-store';
import styles from './SpellsPage.module.css';

export interface SpellsPageProps {
  character: Character;
  onChange: (next: Character) => void;
  /** The sub-tab from the URL hash (or null); the page owns final resolution. */
  subTab?: string | null;
  /** Called when the user selects a sub-tab, to sync the hash. */
  onSubTabChange?: (tab: string) => void;
  /** Optional app-level Toast sink (Concentration changes, Stage A5b). */
  onNotify?: (message: string) => void;
}

type SpellSubTab = 'summary' | 'prepared' | 'browse';

// Stable identity (module scope) so it stays out of effect dependency arrays.
const VALID_SUBTABS: SpellSubTab[] = ['summary', 'prepared', 'browse'];

// The Slots tab was folded into Summary; an old link or saved last-used tab maps there.
const LEGACY_SUBTABS: Record<string, SpellSubTab> = { slots: 'summary' };

const DEFAULT_SUBTABS: { id: SpellSubTab; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'prepared', label: 'Prepared' },
  { id: 'browse', label: 'Add spells' },
];


const CASTER_KIND_LABELS = {
  full: 'Full caster',
  half: 'Half caster',
  third: 'Third caster',
  pact: 'Pact Magic',
} as const;

/**
 * Warns when the sheet holds spell picks that are not on the class's spell list
 * (an import, an older save, or a class/subclass change can leave them). They are
 * ignored in the counts and can be removed in one click.
 */
function IllegalSpellsNotice({
  selections,
  onRemove,
}: {
  selections: readonly IllegalSpellSelection[];
  onRemove: () => void;
}) {
  const ids = [...new Set(selections.map((s) => s.id))];
  return (
    <Card anchor="illegal-spells">
      <p className={styles.capLabel} role="alert" data-testid="illegal-spells-notice">
        {selections.length} selected {selections.length === 1 ? 'spell is' : 'spells are'} not on your
        class&apos;s spell list and {selections.length === 1 ? "doesn't" : "don't"} count toward your picks:{' '}
        <SpellNameList ids={ids} />.{' '}
        <button type="button" className={styles.removeBtn} onClick={onRemove}>
          Remove {selections.length === 1 ? 'it' : 'them'}
        </button>
      </p>
    </Card>
  );
}
/** "V, S, M (a tiny ball of bat guano and sulfur)" as printed. */
function componentText(spell: CatalogSpell): string {
  const c: { verbal: boolean; somatic: boolean; material?: string } = spell.components;
  const parts = [c.verbal ? 'V' : '', c.somatic ? 'S' : '', c.material ? `M (${c.material})` : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'None';
}

function spellLevelLabel(level: number): string {
  return level === 0 ? 'Cantrips' : `Level ${level}`;
}

/** Everything browseSpellState needs from the Spells page (single-class only). */
interface BrowseContext {
  /** Whether the spell may be chosen as that kind for the primary class (isSpellLegalForEntry). */
  isLegal: (kind: 'cantrip' | 'spellbook', id: SpellId) => boolean;
  spellbook: readonly SpellId[];
  usesSpellbook: boolean;
  chosenCantrips: readonly SpellId[];
  requiredCantrips: readonly SpellId[];
  cantripCap: number;
  alwaysPrepared: readonly SpellId[];
  chosenPrepared: readonly SpellId[];
  preparedCap: number;
  topSpellLevel: number;
}

/**
 * The prepared / known state of a spell for a Browse row and, when the Prepare
 * toggle is unavailable, the reason why (so the control never just goes dead).
 * The toggle itself calls the page's toggleCantrip / togglePrepared, so the same
 * caps and legality checks apply (PHB 2024 class "Spellcasting" tables and the
 * Wizard "Spellbook" gate).
 */
function browseSpellState(ctx: BrowseContext, s: CatalogSpell) {
  if (s.level === 0) {
    const known = ctx.chosenCantrips.includes(s.id);
    const locked = ctx.requiredCantrips.includes(s.id);
    let reason: string | null = null;
    if (!known && !ctx.isLegal('cantrip', s.id)) reason = 'Not on your cantrip list.';
    else if (!known && ctx.chosenCantrips.length >= ctx.cantripCap)
      reason = `Cantrips known ${ctx.chosenCantrips.length} of ${ctx.cantripCap}. Remove one to learn another.`;
    return { badge: known ? (locked ? 'Known (required)' : 'Known') : null, on: known, locked, reason, noun: 'cantrip' as const };
  }
  const always = ctx.alwaysPrepared.includes(s.id);
  const prepared = always || ctx.chosenPrepared.includes(s.id);
  const inBook = ctx.usesSpellbook && ctx.spellbook.includes(s.id);
  let reason: string | null = null;
  if (!prepared) {
    // 'spellbook' legality = on the class list and of a castable level, without the
    // spellbook gate (that gate gets its own message below).
    if (s.level > ctx.topSpellLevel)
      reason = `You have no level ${s.level} spell slots yet (highest is level ${ctx.topSpellLevel}).`;
    else if (!ctx.isLegal('spellbook', s.id)) reason = 'Not on your class spell list.';
    else if (ctx.usesSpellbook && !inBook) reason = 'Not in your spellbook. Scribe it on the Prepared tab first.';
    else if (ctx.chosenPrepared.length >= ctx.preparedCap)
      reason = `Prepared spells ${ctx.chosenPrepared.length} of ${ctx.preparedCap}. Unprepare one to prepare another.`;
  }
  const badge = always ? 'Always prepared' : prepared ? 'Prepared' : inBook ? 'In spellbook' : null;
  return { badge, on: prepared, locked: always, reason, noun: 'spell' as const };
}
/**
 * A breakdown for a "chosen N of cap" selection count, so the displayed count
 * carries a tooltip (calculated-totals steering). The single component is the
 * chosen total; the cap is named in the label for context (chosen ≤ cap).
 */
function selectionBreakdown(label: string, chosen: number, cap: number) {
  return {
    total: chosen,
    components: [{ label: `${label} of ${cap} allowed`, value: chosen }],
  };
}

/** A breakdown for a plain count total, so it carries an explanatory tooltip. */
/**
 * Spellbook size next to the free allowance. PHB 2024 Wizard "Spellbook": the book
 * starts with six level 1 spells and gains two Wizard spells with each Wizard
 * level after 1, so 6 + 2 x (level - 1) are free. The rules set no hard maximum
 * (spells can be copied in play), so going over only shows a note and never blocks.
 */
function SpellbookAllowance({ level, count }: { level: number; count: number }) {
  const free = wizardSpellbookSize(level);
  const over = count - free;
  const breakdown = {
    total: free,
    components: [
      { label: 'Starting spells (level 1)', value: 6 },
      { label: `Level-up spells (2 x ${Math.max(0, level - 1)} levels after 1)`, value: free - 6 },
    ],
  };
  return (
    <>
      <p className={styles.capLabel}>
        Spellbook:{' '}
        <CalculatedValue
          label="Spellbook size"
          breakdown={countBreakdown('Spells in the book', count)}
        >
          {count}
        </CalculatedValue>{' '}
        spells.{' '}
        <CalculatedValue label="Free spellbook spells" breakdown={breakdown}>
          {free}
        </CalculatedValue>{' '}
        are free this level.
      </p>
      {over > 0 && (
        <p className={styles.capLabel} role="note" data-testid="spellbook-over-allowance">
          {over === 1 ? '1 spell is' : `${over} spells are`} beyond your free allowance. Extra
          spells have to be copied into the book from scrolls or other spellbooks, so check with
          your DM. You can still keep them here.
        </p>
      )}
    </>
  );
}
/**
 * A counter chip ("Prepared 4 / 6", "Cantrips 2 / 3") instead of a sentence (simplicity pass 2 item 13).
 * The first number is how many are chosen, the second the limit; both keep their CalculatedValue
 * breakdowns. The label opens a tooltip with the rule in words, so the explanation is one tap away.
 */
function CounterChip({
  testId,
  label,
  tip,
  chosen,
  limit,
}: {
  testId: string;
  label: string;
  tip: string;
  chosen: ReactNode;
  limit: ReactNode;
}) {
  return (
    <p className={styles.counterRow} data-testid={testId}>
      <span className={styles.counterChip}>
        <ContentTooltip content={{ title: label, sections: [{ label: 'How it counts', text: tip }] }}>
          {label}
        </ContentTooltip>
        <span className={styles.counterNumbers}>
          {chosen}
          <span aria-hidden="true"> / </span>
          <span className={styles.visuallyHidden}> of </span>
          {limit}
        </span>
      </span>
    </p>
  );
}
function countBreakdown(label: string, count: number) {
  return { total: count, components: [{ label, value: count }] };
}

/**
 * The highest spell level (1-9) with a non-zero MAX slot count in a slot vector
 * (1-indexed, index 0 unused), or 0 when empty. Used to size the combined
 * Spell slots tracker by max capacity, not by unexpended availability.
 */
function highestSlotLevel(slots: readonly number[]): number {
  let max = 0;
  for (let level = 1; level < slots.length; level++) {
    if ((slots[level] ?? 0) > 0) max = level;
  }
  return max;
}

/** Merge the catalog spells of a set of class lists (deduped, level-sorted). */
function mergeSpellLists(ids: string[]): CatalogSpell[] {
  const seen = new Set<SpellId>();
  const merged: CatalogSpell[] = [];
  for (const id of ids) {
    for (const s of spellsForClass(id)) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        merged.push(s);
      }
    }
  }
  merged.sort((a, b) => (a.level - b.level) || a.name.localeCompare(b.name));
  return merged;
}

/**
 * The Spells tab: a spellcaster's Summary (DC/attack + read-only ability/kind/
 * focus), Slots tracker (including the separate Warlock Pact Magic row),
 * Prepared/cantrip management with the prepared-count cap, and a filterable
 * Browse of the class's spell list. Modelled on CharacterPage.tsx; reuses the
 * shared primitives and the generic sub-tab machinery.
 *
 * This page only ever renders for a spellcaster (App gates it behind
 * isSpellcaster + a route guard), so the derived resolvers here always return a
 * value for the active character.
 */
export function SpellsPage({
  character,
  onChange,
  subTab,
  onSubTabChange,
  onNotify,
}: SpellsPageProps) {
  const {
    orderedTabs,
    isEditMode,
    toggleEditMode,
    moveLeft,
    moveRight,
    resetOrder,
    isDefaultOrder,
    saveError,
  } = useTabOrder({ pageKey: 'spells', defaultTabs: DEFAULT_SUBTABS });

  // Map a legacy id (the retired Slots tab) to its new home before validating.
  const normalizeSubTab = (value: string | null | undefined): string | null | undefined =>
    value != null && value in LEGACY_SUBTABS ? LEGACY_SUBTABS[value] : value;
  const isValidSubTab = (value: string | null | undefined): value is SpellSubTab =>
    value != null && VALID_SUBTABS.includes(value as SpellSubTab);

  const resolveInitialTab = (): SpellSubTab => {
    const fromHash = normalizeSubTab(subTab);
    if (isValidSubTab(fromHash)) return fromHash;
    const lastUsed = normalizeSubTab(loadLastSubTab('spells'));
    if (isValidSubTab(lastUsed)) return lastUsed;
    const firstOrdered = orderedTabs[0]?.id;
    if (isValidSubTab(firstOrdered)) return firstOrdered;
    return 'summary';
  };

  const [activeSubTab, setActiveSubTabInternal] = useState<SpellSubTab>(resolveInitialTab);

  // Mirror a valid external hash sub-tab into local state (deep link / paste).
  useEffect(() => {
    const next = normalizeSubTab(subTab);
    if (next && isValidSubTab(next)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveSubTabInternal(next);
    }
    // Only the external hash prop retriggers this; isValidSubTab reads only
    // module-scoped VALID_SUBTABS, so subTab is the sole dependency.
  }, [subTab]);

  const setActiveSubTab = (tab: SpellSubTab) => {
    setActiveSubTabInternal(tab);
    saveLastSubTab('spells', tab);
    onSubTabChange?.(tab);
  };

  const cls = resolveClass(character);
  const ability = spellcastingAbility(character);
  const kind = casterKind(character);
  const focusOptions = spellcastingFocusOptions(character);
  const dcBreakdown = spellSaveDcBreakdown(character);
  const attackBreakdown = spellAttackBreakdown(character);
  const slots = spellSlots(character);
  const pact = pactMagicSlots(character);
  const descriptor = cls
    ? SPELLCASTING_DESCRIPTORS[cls.id as keyof typeof SPELLCASTING_DESCRIPTORS]
    : undefined;
  const usesSpellbook = descriptor?.usesSpellbook ?? false;

  const cantripCap = cantripsKnown(character);
  const preparedCap = preparedCount(character);
  const cantripCapBreakdown = cantripsKnownBreakdown(character);
  const preparedCapBreakdown = preparedCountBreakdown(character);
  const topSpellLevel = maxSpellLevel(character);

  // Multiclass display (Stage M5). A character with 2+ classes shows one DC /
  // attack block per ACTIVE caster class (perClassSpellcasting, M3) and tracks
  // the COMBINED Spellcasting pool (effectiveSpellSlots) alongside the separate
  // Pact Magic pool (pactMagicSlotsForClass). For a single-class caster these
  // extra blocks are not rendered and the page is byte-identical to before
  // (the primary-class resolvers above still drive the whole single-class view).
  const isMulticlass = allClasses(character).length >= 2;
  const casterSummaries = isMulticlass ? perClassSpellcasting(character) : [];
  const combinedSlots = isMulticlass ? effectiveSpellSlots(character) : undefined;
  const combinedPact = isMulticlass ? pactMagicSlotsForClass(character) : undefined;
  const hasCombinedPool = isMulticlass && spellcastingClasses(character).length >= 1;
  // The combined caster level (PHB 2024 "Multiclassing: Spellcasting", L2156):
  // names the source in each combined slot-level breakdown.
  const combinedCasterLvl = isMulticlass ? combinedCasterLevel(character) : 0;
  // The combined Spell slots tracker is sized by the MAX top level of the
  // combined pool (the highest spell level with a non-zero MAX slot count),
  // NOT by unexpended availability — spending or recovering slots must not add
  // or remove tracker rows (mirrors the single-class maxSpellLevel bound).
  const combinedTopLevel = combinedSlots ? highestSlotLevel(combinedSlots) : 0;
  // Cross-pool casting applies only when BOTH pools exist (PHB 2024 L2168). The
  // highest castable level then considers UNEXPENDED slots across both pools
  // (highestCastableSpellLevel), surfaced as an informational line.
  const hasBothPools = isMulticlass && hasCombinedPool && !!combinedPact && combinedPact.slots > 0;
  const crossPoolHighest = hasBothPools ? highestCastableSpellLevel(character) : 0;

  const sc: SpellcastingState = character.spellcasting ?? {};
  // Per-class selections (cantrips/prepared/spellbook) live under byClass[classId]
  // (PHB 2024 "Multiclassing"). The SINGLE-CLASS Prepared tab below reads the
  // PRIMARY class's bucket and routes edits back under it (byte-identical to the
  // pre-M5 flow); a MULTICLASS character uses PreparedClassSection instead, one
  // per caster class, each scoped to byClass[entry.id].
  const primaryEntry = primaryClass(character);
  const primaryId = primaryEntry?.id;
  const perClass: ClassSpellcasting = (primaryId ? sc.byClass?.[primaryId] : undefined) ?? {};

  // Leveled spells a class/subclass feature makes ALWAYS prepared (Ranger's
  // Hunter's Mark, Paladin's Divine Smite/Find Steed, Druid's Speak with
  // Animals, Warlock's Contact Other Plane, Bard's Words of Creation). PHB 2024
  // excludes these from the Prepared spells cap, so they are rendered locked and
  // never counted against the discretionary cap (reviewer finding).
  const alwaysPrepared = useMemo(() => alwaysPreparedSpells(character), [character]);
  // The player's discretionary prepared spells: stored prepared minus any that
  // are always-prepared (so a feature spell previously picked by hand no longer
  // eats a slot of the cap).
  // Selections that are not legal for the class (see illegalSpellSelections) are
  // ignored here so they cannot silently eat the cap; the notice above offers to
  // remove them.
  const illegalSelections = useMemo(() => illegalSpellSelections(character), [character]);
  const illegalKeys = new Set(
    illegalSelections.filter((i) => i.classId === primaryId).map((i) => `${i.kind}:${i.id}`),
  );
  const chosenPrepared = (perClass.prepared ?? []).filter(
    (id) => !alwaysPrepared.includes(id) && !illegalKeys.has(`prepared:${id}`),
  );

  // Cantrips the character must know and cannot replace (Arcane Trickster's
  // Mage Hand, PHB 2024 pp.132-133). They are always treated as chosen: locked in
  // the picker (cannot be unchecked) and counted against the cantrip cap, even
  // before the user makes any selection — without forcing a write on mount.
  const required = useMemo(() => requiredCantrips(character), [character]);
  const storedCantrips = (perClass.cantrips ?? []).filter((id) => !illegalKeys.has(`cantrip:${id}`));
  const missingCantrips = required.filter((id) => !storedCantrips.includes(id));
  const chosenCantrips = missingCantrips.length > 0 ? [...missingCantrips, ...storedCantrips] : storedCantrips;

  // The leveled spell list(s) the character prepares/browses from: the Wizard
  // list for EK/AT, and the Bard/Cleric/Druid/Wizard union for a level-10+ Bard
  // (Magical Secrets). Cantrips use the NARROWER cantrip list below — Magical
  // Secrets widens prepared spells only, not cantrips (PHB 2024 "Bard").
  const listKey = spellListClassIds(character).join(',');
  const classSpells = useMemo(
    () => mergeSpellLists(listKey ? listKey.split(',') : []),
    // listKey captures the list-id union as a stable primitive dependency.
    [listKey],
  );

  // The cantrip pool is the primary class list only (never widened by Magical
  // Secrets), so a level-10 Bard cannot select non-Bard cantrips (review
  // finding: Magical Secrets incorrectly expanded Bard cantrips).
  const cantripListKey = cantripListClassIds(character).join(',');
  const cantripListSpells = useMemo(
    () => mergeSpellLists(cantripListKey ? cantripListKey.split(',') : []),
    // cantripListKey is a stable primitive capturing the cantrip-list union.
    [cantripListKey],
  );

  // ── State mutation helpers ────────────────────────────────────────────────
  // A patch may carry per-class keys (cantrips/prepared/spellbook) and/or pooled
  // keys (slotsExpended/pactSlotsExpended/mysticArcana*). Per-class keys are
  // written UNDER byClass[primaryId]; pooled keys stay top-level. Keeps single-
  // class behaviour identical to the pre-M1 flat shape (PHB 2024 "Multiclassing").
  const patchSpellcasting = (
    patch: Partial<ClassSpellcasting> & Omit<Partial<SpellcastingState>, 'byClass'>,
  ) => {
    const { cantrips, prepared, spellbook, ...pooled } = patch;
    const next: SpellcastingState = { ...sc, ...pooled };
    const hasPerClass = 'cantrips' in patch || 'prepared' in patch || 'spellbook' in patch;
    if (hasPerClass && primaryId) {
      const nextPerClass: ClassSpellcasting = { ...perClass };
      if ('cantrips' in patch) nextPerClass.cantrips = cantrips;
      if ('prepared' in patch) nextPerClass.prepared = prepared;
      if ('spellbook' in patch) nextPerClass.spellbook = spellbook;
      next.byClass = { ...sc.byClass, [primaryId]: nextPerClass };
    }
    onChange({ ...character, spellcasting: next });
  };

  const toggleCantrip = (id: SpellId, checked: boolean) => {
    if (checked) {
      if (!primaryEntry || !isSpellLegalForEntry(character, primaryEntry, 'cantrip', id)) return; // only the class cantrip list
      if (chosenCantrips.includes(id)) return;
      // Cap at the known-cantrips count (PHB 2024 "Cantrips" column).
      if (chosenCantrips.length >= cantripCap) return;
      patchSpellcasting({ cantrips: [...chosenCantrips, id] });
    } else {
      // Required cantrips (Arcane Trickster's Mage Hand) cannot be unchecked.
      if (required.includes(id)) return;
      patchSpellcasting({ cantrips: chosenCantrips.filter((c) => c !== id) });
    }
  };

  const togglePrepared = (id: SpellId, checked: boolean) => {
    // Always-prepared feature spells are locked: they can't be added or removed
    // and never occupy the cap (PHB 2024 per-class spellcasting text).
    if (alwaysPrepared.includes(id)) return;
    if (checked) {
      if (!primaryEntry || !isSpellLegalForEntry(character, primaryEntry, 'prepared', id)) return; // only the class spell list
      if (chosenPrepared.includes(id)) return;
      // Cap at the prepared-count (PHB 2024 "Prepared spells" column).
      if (chosenPrepared.length >= preparedCap) return;
      patchSpellcasting({ prepared: [...chosenPrepared, id] });
    } else {
      patchSpellcasting({ prepared: chosenPrepared.filter((p) => p !== id) });
    }
  };

  // Stage A5b: the "Concentrating" toggle on a prepared concentration spell.
  // Starting one ends any other (PHB 2024 "Concentration"), announced by Toast;
  // the rule lives in logic/concentration.ts.
  const setConcentrating = (id: SpellId, on: boolean) => {
    const out = setConcentratingLogic(character, id, on);
    onChange(out.character);
    onNotify?.(out.message);
  };

  const toggleSpellbook = (id: SpellId, checked: boolean) => {
    const book = perClass.spellbook ?? [];
    if (checked) {
      if (!primaryEntry || !isSpellLegalForEntry(character, primaryEntry, 'spellbook', id)) return; // only the class spell list
      if (book.includes(id)) return;
      patchSpellcasting({ spellbook: [...book, id] });
    } else {
      // Removing a spell from the spellbook also unprepares it: a Wizard
      // prepares only from the spellbook (PHB 2024 "Wizard: Spellcasting"), so a
      // prepared spell that leaves the book can no longer be prepared (review
      // finding: reconcile prepared when a spell leaves the book).
      patchSpellcasting({
        spellbook: book.filter((b) => b !== id),
        prepared: chosenPrepared.filter((p) => p !== id),
      });
    }
  };

  // ── Browse filter state ───────────────────────────────────────────────────
  // Free-text search (name, effect text, material) plus level/school/ritual/
  // concentration filters, shared with the Prepared lists via SpellFilterBar.
  const [browseFilter, setBrowseFilter] = useState<SpellFilterState>(EMPTY_SPELL_FILTER);
  const browseQuery = browseFilter.query;
  const searchTerm = browseQuery.trim().toLowerCase();

  const browseSpells = useMemo(
    () => classSpells.filter((s) => matchesSpellFilter(s, browseFilter)),
    [classSpells, browseFilter],
  );

  const browseByLevel = useMemo(() => {
    const map = new Map<number, CatalogSpell[]>();
    for (const s of browseSpells) {
      const bucket = map.get(s.level);
      if (bucket) bucket.push(s);
      else map.set(s.level, [s]);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [browseSpells]);

  // The leveled spells available to the spellbook picker (Wizard): any Wizard
  // spell of a castable level.
  const spellbookCandidates = useMemo(
    () => classSpells.filter((s) => s.level >= 1 && s.level <= topSpellLevel),
    [classSpells, topSpellLevel],
  );

  // The leveled spells the character can PREPARE. A Wizard prepares only from
  // the spells scribed in its spellbook (PHB 2024 "Wizard: Spellcasting");
  // every other prepared caster prepares from its whole class list (review
  // finding: Wizard preparation must not bypass the spellbook).
  const preparableBook = useMemo(
    () => wizardBookIds(character, 'wizard', perClass.spellbook ?? []),
    [character, perClass.spellbook],
  );
  const preparableSpells = useMemo(() => {
    if (!usesSpellbook) return spellbookCandidates;
    const book = new Set(preparableBook);
    return spellbookCandidates.filter((s) => book.has(s.id));
  }, [usesSpellbook, spellbookCandidates, preparableBook]);

  // The leveled spells shown in the prepared picker: the preparable pool plus
  // any always-prepared feature spells not already in it (so locked entries
  // always render, even if the preparable pool would otherwise omit them).
  const preparedPickSpells = useMemo(() => {
    const present = new Set(preparableSpells.map((s) => s.id));
    const extra = alwaysPrepared
      .filter((id) => !present.has(id))
      .map((id) => getSpell(id))
      .filter((s): s is CatalogSpell => s !== undefined);
    if (extra.length === 0) return preparableSpells;
    return [...preparableSpells, ...extra].sort(
      (a, b) => (a.level - b.level) || a.name.localeCompare(b.name),
    );
  }, [preparableSpells, alwaysPrepared]);
  const cantripSpells = useMemo(
    () => cantripListSpells.filter((s) => s.level === 0),
    [cantripListSpells],
  );

  // Browse rows: prepared / known state and the Prepare toggle (see browseSpellState).
  // Single-class only: a multiclass character prepares per class on the Prepared tab.
  const browseCtx: BrowseContext | null =
    isMulticlass || primaryId === undefined
      ? null
      : {
          // primaryId is defined exactly when primaryEntry is (primaryId = primaryEntry?.id).
          isLegal: (kind, id) => isSpellLegalForEntry(character, primaryEntry!, kind, id),
          spellbook: preparableBook,
          usesSpellbook,
          chosenCantrips,
          requiredCantrips: required,
          cantripCap,
          alwaysPrepared,
          chosenPrepared,
          preparedCap,
          topSpellLevel,
        };

  // A character with no class spellcasting reaches this page only for species or feat spells
  // (Magic Initiate, Elf lineage, ...): show just those (PHB 2024 pp.186-201).
  if (!anySpellcaster(character)) {
    return (
      <div className={styles.page}>
        <GrantedSpellsCard character={character} onChange={onChange} onNotify={onNotify} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <SubTabBar
        tabs={orderedTabs}
        activeTab={activeSubTab}
        onTabChange={(t) => setActiveSubTab(t as SpellSubTab)}
        editMode={{
          isActive: isEditMode,
          onToggle: toggleEditMode,
          onMoveLeft: moveLeft,
          onMoveRight: moveRight,
          onReset: resetOrder,
          isDefaultOrder,
          saveError,
        }}
      />

      {illegalSelections.length > 0 && (
        <IllegalSpellsNotice
          selections={illegalSelections}
          onRemove={() => onChange(removeIllegalSpellSelections(character))}
        />
      )}
      {activeSubTab === 'summary' && (
        <Card>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Spell Save DC</span>
              <span className={styles.summaryValue}>
                {dcBreakdown ? (
                  <CalculatedValue label="Spell Save DC" breakdown={dcBreakdown}>
                    {dcBreakdown.total}
                  </CalculatedValue>
                ) : (
                  '—'
                )}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Spell Attack Bonus</span>
              <span className={styles.summaryValue}>
                {attackBreakdown ? (
                  <CalculatedValue label="Spell Attack Bonus" breakdown={attackBreakdown}>
                    {formatSigned(attackBreakdown.total)}
                  </CalculatedValue>
                ) : (
                  '—'
                )}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Spellcasting Ability</span>
              <span className={styles.summaryText}>
                {ability ? ABILITY_NAMES[ability] : '—'}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Caster Type</span>
              <span className={styles.summaryText}>
                {kind ? CASTER_KIND_LABELS[kind] : '—'}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Spellcasting Focus</span>
              <span className={styles.summaryText}>
                {focusOptions.length > 0 ? focusOptions.join(' or ') : '—'}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Cantrips known</span>
              <span className={styles.summaryText}>
                {cantripCapBreakdown ? (
                  <CalculatedValue label="Cantrips known" breakdown={cantripCapBreakdown}>
                    {cantripCap}
                  </CalculatedValue>
                ) : (
                  cantripCap
                )}
              </span>
            </div>

            <div className={styles.summaryStat}>
              <span className={styles.fieldLabel}>Prepared spells</span>
              <span className={styles.summaryText}>
                {preparedCapBreakdown ? (
                  <CalculatedValue label="Prepared spells" breakdown={preparedCapBreakdown}>
                    {preparedCap}
                  </CalculatedValue>
                ) : (
                  preparedCap
                )}
              </span>
            </div>
          </div>
          <p className={styles.focusNote}>
            Your spellcasting focus is shown for reference from your class
            data. It is not tracked as an item in your inventory.
          </p>
        </Card>
      )}

      {/* Multiclass (Stage M5): one Spell Save DC / Spell Attack block per
          ACTIVE caster class (PHB 2024 "Multiclassing: Spellcasting"). Each DC /
          attack is a CalculatedValue breakdown naming that class's ability + PB.
          Only rendered for a 2+ class caster; single-class is unchanged. */}
      {activeSubTab === 'summary' && isMulticlass && casterSummaries.length > 0 && (
        <Card>
          <CollapsibleSection
            title="Spellcasting by class"
            storageKey="dnd-collapse-spellcasting-by-class"
          >
            <p className={styles.capLabel}>
              Each class casts with its own ability; a prepared spell uses that
              class&rsquo;s Save DC and Spell Attack (PHB 2024 &ldquo;Multiclassing&rdquo;).
            </p>
            {casterSummaries.map((s) => (
              <div key={s.classId} className={styles.summaryGrid}>
                <div className={styles.summaryStat}>
                  <span className={styles.fieldLabel}>{s.className} — Save DC</span>
                  <span className={styles.summaryValue}>
                    <CalculatedValue label={`${s.className} Spell Save DC`} breakdown={s.saveDc}>
                      {s.saveDc.total}
                    </CalculatedValue>
                  </span>
                </div>
                <div className={styles.summaryStat}>
                  <span className={styles.fieldLabel}>{s.className} — Attack</span>
                  <span className={styles.summaryValue}>
                    <CalculatedValue label={`${s.className} Spell Attack Bonus`} breakdown={s.attack}>
                      {formatSigned(s.attack.total)}
                    </CalculatedValue>
                  </span>
                </div>
                <div className={styles.summaryStat}>
                  <span className={styles.fieldLabel}>{s.className} — Ability</span>
                  <span className={styles.summaryText}>{ABILITY_NAMES[s.ability]}</span>
                </div>
              </div>
            ))}
          </CollapsibleSection>
        </Card>
      )}

      {activeSubTab === 'summary' && isMulticlass && (
        <Card>
          <CollapsibleSection title="Spell slots" storageKey="dnd-collapse-spell-slots-v2" defaultExpanded={false}>
            {/* Multiclass (Stage M5): the COMBINED Spellcasting pool (one shared
                pool across all Spellcasting classes, indexed by the combined
                caster level — PHB 2024 "Multiclassing: Spellcasting") plus the
                SEPARATE Pact Magic pool. A combined caster may have both. The
                combined pool's breakdown names the combined caster level. */}
            {hasBothPools && (
              // CROSS-POOL (PHB 2024 L2168): with both a Spellcasting pool and a
              // Pact Magic pool, either pool's slots can cast your prepared
              // spells, so the highest level you can currently cast is the max
              // available (unexpended) slot level ACROSS both pools.
              <p className={styles.capLabel}>
                Highest castable spell level (either pool, cross-pool):{' '}
                <strong>{crossPoolHighest > 0 ? crossPoolHighest : '—'}</strong>. Pact Magic
                and Spellcasting slots are interchangeable for casting prepared
                spells (PHB 2024 &ldquo;Multiclassing: Pact Magic&rdquo;).
              </p>
            )}
            {hasCombinedPool && combinedSlots && combinedTopLevel > 0 ? (
              Array.from({ length: combinedTopLevel }, (_, idx) => idx + 1).map((lvl) => {
                const max = combinedSlots[lvl] ?? 0;
                if (max <= 0) return null;
                return (
                  <SpellSlotTracker
                    key={lvl}
                    label={`Level ${lvl}`}
                    maxBreakdown={{
                      total: max,
                      components: [
                        {
                          label: `Combined caster level ${combinedCasterLvl}, level-${lvl} slots`,
                          value: max,
                        },
                      ],
                    }}
                    max={max}
                    expended={sc.slotsExpended?.[lvl] ?? 0}
                    onSet={(n) => onChange(setSlotsExpended(character, lvl, n))}
                    layout="stepper"
                    note="Recovers on a Long Rest"
                  />
                );
              })
            ) : null}
            {combinedPact && combinedPact.slots > 0 && (
              <SpellSlotTracker
                label={`Pact Magic (level ${combinedPact.slotLevel})`}
                maxBreakdown={{
                  total: combinedPact.slots,
                  components: [
                    { label: 'Warlock Pact Magic', value: combinedPact.slots },
                  ],
                }}
                max={combinedPact.slots}
                expended={sc.pactSlotsExpended ?? 0}
                onSet={(n) => onChange(setPactExpended(character, n))}
                layout="stepper"
                note="Recovers on a Short or Long Rest"
              />
            )}
            {!combinedPact && !(hasCombinedPool && combinedSlots && combinedTopLevel > 0) && (
              <EmptyState
                icon={Sparkles}
                heading="No spell slots at your level"
              />
            )}
          </CollapsibleSection>
        </Card>
      )}

      {activeSubTab === 'summary' && !isMulticlass && (
        <Card>
          <CollapsibleSection title="Spell slots" storageKey="dnd-collapse-spell-slots-v2" defaultExpanded={false}>
            {pact ? (
              <SpellSlotTracker
                label={`Pact Magic (level ${pact.slotLevel})`}
                maxBreakdown={{
                  total: pact.slots,
                  components: [
                    {
                      label: `${cls?.name ?? 'Warlock'} level ${character.level} Pact Magic`,
                      value: pact.slots,
                    },
                  ],
                }}
                max={pact.slots}
                expended={sc.pactSlotsExpended ?? 0}
                onSet={(n) => onChange(setPactExpended(character, n))}
                layout="stepper"
                note="Recovers on a Short or Long Rest"
              />
            ) : slots && topSpellLevel > 0 ? (
              Array.from({ length: topSpellLevel }, (_, idx) => idx + 1).map((lvl) => {
                const max = slots[lvl] ?? 0;
                if (max <= 0) return null;
                const bd = spellSlotMaxBreakdown(character, lvl);
                return (
                  <SpellSlotTracker
                    key={lvl}
                    label={`Level ${lvl}`}
                    maxBreakdown={bd ?? { total: max, components: [{ label: 'Max', value: max }] }}
                    max={max}
                    expended={sc.slotsExpended?.[lvl] ?? 0}
                    onSet={(n) => onChange(setSlotsExpended(character, lvl, n))}
                    layout="stepper"
                    note="Recovers on a Long Rest"
                  />
                );
              })
            ) : (
              <EmptyState
                icon={Sparkles}
                heading="No spell slots at your level"
              />
            )}
          </CollapsibleSection>
        </Card>
      )}

      {activeSubTab === 'summary' && <MysticArcanumCard character={character} onChange={onChange} />}

      {/* Everything the character has: known cantrips and prepared spells. */}
      {activeSubTab === 'summary' && (
        <GrantedSpellsCard character={character} onChange={onChange} onNotify={onNotify} />
      )}
      {activeSubTab === 'summary' && (
        <KnownSpellsCard
                character={character}
                onEdit={() => setActiveSubTab('prepared')}
                onChange={onChange}
                onNotify={onNotify}
              />
      )}

      {/* Multiclass (Stage M5): one Prepared / Cantrips / Spellbook section per
          ACTIVE caster class, each scoped to THAT class's own list, caps, and
          selections under byClass[classId] (PHB 2024 "Multiclassing:
          Spellcasting", L2119 — each class prepares as a single-classed member
          of itself). Single-class uses the inline path below (byte-identical). */}
      {activeSubTab === 'prepared' && isMulticlass && (
        <>
          {allClasses(character)
            .filter(entryIsSpellcaster)
            .map((entry) => (
              <PreparedClassSection
                key={entry.id}
                character={character}
                entry={entry}
                onChange={onChange}
                onNotify={onNotify}
              />
            ))}
        </>
      )}

      {activeSubTab === 'prepared' && !isMulticlass && (
        <>
          {cantripCap > 0 && (
            <Card anchor={`spell-picks-${primaryId}-cantrips`}>
              <CollapsibleSection title="Cantrips" storageKey="dnd-collapse-cantrips">
                <CounterChip
                  testId="cantrips-counter"
                  label="Cantrips"
                  tip="Cantrips you know, out of the number your class lets you know. You can change them when you gain a level."
                  chosen={
                    <CalculatedValue
                      label="Cantrips chosen"
                      breakdown={selectionBreakdown('Cantrips chosen', chosenCantrips.length, cantripCap)}
                    >
                      {chosenCantrips.length}
                    </CalculatedValue>
                  }
                  limit={
                    cantripCapBreakdown ? (
                      <CalculatedValue label="Cantrips known" breakdown={cantripCapBreakdown}>
                        {cantripCap}
                      </CalculatedValue>
                    ) : (
                      cantripCap
                    )
                  }
                />
                <SpellPickList
                  filterable
                  filterLabel="cantrips"
                  collapseUnselected={{
                    label: 'cantrips you can learn',
                    sessionKey: `${character.id}:${primaryId}:cantrips`,
                    chosen: chosenCantrips.length,
                    cap: cantripCap,
                  }}
                  spells={cantripSpells}
                  selectedIds={chosenCantrips}
                  atCap={chosenCantrips.length >= cantripCap}
                  lockedIds={required}
                  unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${primaryId}`])}
                  onToggle={toggleCantrip}
                />
              </CollapsibleSection>
            </Card>
          )}

          <Card anchor={`spell-picks-${primaryId}-prepared`}>
            <CollapsibleSection title="Prepared spells" storageKey="dnd-collapse-prepared">
              <CounterChip
                testId="prepared-counter"
                label="Prepared"
                tip="Spells you have prepared, out of the number your class lets you prepare. Spells that a class feature always prepares are listed below and do not count."
                chosen={
                  <CalculatedValue
                    label="Prepared chosen"
                    breakdown={selectionBreakdown('Prepared chosen', chosenPrepared.length, preparedCap)}
                  >
                    {chosenPrepared.length}
                  </CalculatedValue>
                }
                limit={
                  preparedCapBreakdown ? (
                    <CalculatedValue label="Prepared spells" breakdown={preparedCapBreakdown}>
                      {preparedCap}
                    </CalculatedValue>
                  ) : (
                    preparedCap
                  )
                }
              />
              {alwaysPrepared.length > 0 && (
                <p className={styles.quietLine}>
                  Always prepared: <SpellNameList ids={alwaysPrepared} />
                </p>
              )}
              {preparableSpells.length > 0 || alwaysPrepared.length > 0 ? (
                <SpellPickList
                  filterable
                  filterLabel="prepared"
                  collapseUnselected={{
                    label: 'spells you can prepare',
                    sessionKey: `${character.id}:${primaryId}:prepared`,
                    chosen: chosenPrepared.length,
                    cap: preparedCap,
                  }}
                  spells={preparedPickSpells}
                  selectedIds={[...chosenPrepared, ...alwaysPrepared]}
                  atCap={chosenPrepared.length >= preparedCap}
                  onToggle={togglePrepared}
                  unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${primaryId}`])}
                  lockedIds={alwaysPrepared}
                  lockedLabel="always prepared"
                  showLevel
                  concentratingId={character.concentration?.spellId}
                  onToggleConcentration={setConcentrating}
                />
              ) : (
                <EmptyState
                  icon={Sparkles}
                  heading="No leveled spells yet"
                  description={
                    usesSpellbook
                      ? 'Scribe spells into your spellbook below, then prepare from them.'
                      : 'Gain a spell slot to prepare leveled spells.'
                  }
                />
              )}
            </CollapsibleSection>
          </Card>

          {usesSpellbook && (
            <Card anchor={`spell-picks-${primaryId}-spellbook`}>
              <CollapsibleSection title="Spellbook" storageKey="dnd-collapse-spellbook">
                <SpellbookAllowance level={primaryEntry?.level ?? 1} count={(perClass.spellbook ?? []).length} />
                <SpellPickList
                  filterable
                  filterLabel="spellbook"
                  collapseUnselected={{
                    label: 'spells you can copy into your book',
                    sessionKey: `${character.id}:${primaryId}:spellbook`,
                    chosen: (perClass.spellbook ?? []).length,
                    cap: wizardSpellbookSize(primaryEntry?.level ?? 1),
                  }}
                  spells={spellbookCandidates}
                  selectedIds={perClass.spellbook ?? []}
                  atCap={false}
                  unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${primaryId}`])}
                  onToggle={toggleSpellbook}
                  showLevel
                />
              </CollapsibleSection>
            </Card>
          )}
        </>
      )}

      {activeSubTab === 'prepared' && <PactTomeCard character={character} onChange={onChange} />}
      {activeSubTab === 'prepared' && <SavantSpellsCard character={character} onChange={onChange} />}
      {activeSubTab === 'prepared' && <MagicalDiscoveriesCard character={character} onChange={onChange} />}

      {activeSubTab === 'browse' && (
        <Card>
          <SpellFilterBar value={browseFilter} onChange={setBrowseFilter} />
          {isMulticlass && (
            <p className={styles.sourceNote} data-testid="browse-multiclass-hint">
              Prepare spells for each class on the Prepared tab.
            </p>
          )}

          {browseByLevel.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              heading="No spells match"
              description={
                searchTerm
                  ? `No spell on your class list mentions "${browseQuery.trim()}". Try another word or clear the filters.`
                  : 'Adjust the filters to see spells from your class list.'
              }
            />
          ) : (
            <>
              <p className={styles.sourceNote}>{SPELL_SOURCE_NOTE}</p>
              {browseByLevel.map(([lvl, spells]) => (
                <CollapsibleSection
                  key={lvl}
                  title={spellLevelLabel(lvl)}
                  titleSuffix={`(${spells.length})`}
                  // Collapsed by default (a new key, so earlier saved "open" states don't apply);
                  // forced open while searching so matches are never hidden.
                  storageKey={`dnd-collapse-browse-v2-${lvl}`}
                  defaultExpanded={false}
                  forceExpanded={searchTerm.length > 0}
                >
                  <ul className={styles.browseList} aria-label={`${spellLevelLabel(lvl)} spells`}>
                    {spells.map((s) => {
                      const st = browseCtx ? browseSpellState(browseCtx, s) : null;
                      return (
                      <li key={s.id} className={styles.browseRow} data-testid={`browse-spell-${s.id}`}>
                        <span className={styles.browseHead}>
                          <span className={styles.browseName}>
                            <SpellName id={s.id} />
                          </span>
                          {st?.badge && (
                            <span className={styles.stateBadge} data-testid={`browse-badge-${s.id}`}>
                              {st.badge}
                            </span>
                          )}
                          {st && !st.locked && (
                            <button
                              type="button"
                              className={styles.prepareBtn}
                              disabled={st.reason !== null}
                              aria-describedby={st.reason ? `browse-reason-${s.id}` : undefined}
                              aria-label={`${st.on ? (st.noun === 'cantrip' ? 'Remove cantrip' : 'Unprepare') : st.noun === 'cantrip' ? 'Learn cantrip' : 'Prepare'} ${s.name}`}
                              onClick={() => (st.noun === 'cantrip' ? toggleCantrip(s.id, !st.on) : togglePrepared(s.id, !st.on))}
                            >
                              {st.on ? (st.noun === 'cantrip' ? 'Remove' : 'Unprepare') : st.noun === 'cantrip' ? 'Learn' : 'Prepare'}
                            </button>
                          )}
                        </span>
                        {st?.reason && (
                          <span id={`browse-reason-${s.id}`} className={styles.browseReason}>
                            {st.reason}
                          </span>
                        )}
                        <span className={styles.browseMeta}>
                          {SCHOOL_LABELS[s.school]} · {s.castingTime} · {s.range}
                          {s.concentration ? ' · Concentration' : ''}
                          {s.ritual ? ' · Ritual' : ''}
                        </span>
                        <span className={styles.browseMeta}>
                          Components: {componentText(s)} · Duration: {s.duration}
                        </span>
                        <SpellText text={s.effect} />
                        <SummonSpiritPanel spellId={s.id} spellAttack={attackBreakdown} spellSaveDc={dcBreakdown} />
                      </li>
                      );
                    })}
                  </ul>
                </CollapsibleSection>
              ))}
            </>
          )}
        </Card>
      )}
    </div>
  );
}

// ── Local sub-components ─────────────────────────────────────────────────────

interface PreparedClassSectionProps {
  character: Character;
  /** The single caster class this section manages (its own list, caps, bucket). */
  entry: ClassEntry;
  onChange: (next: Character) => void;
  onNotify?: (message: string) => void;
}

/**
 * The Prepared / Cantrips / Spellbook pickers for ONE caster class in a
 * multiclass character. Every input (spell list, cantrip + prepared caps,
 * always-prepared / required spells, spellbook gating) resolves against THAT
 * class at its OWN class level (PHB 2024 "Multiclassing: Spellcasting", L2119 —
 * each class prepares as a single-classed member of itself), and all edits are
 * written under byClass[entry.id]. Mirrors the single-class Prepared tab, which
 * remains the code path for a single-class character (byte-identical).
 *
 * Castability (PHB 2024 L2168 cross-pool): each prepared leveled spell is marked
 * castable-now when some UNEXPENDED slot of level >= the spell's level exists in
 * EITHER pool (canCastPreparedSpell) — a pact slot may cast a prepared
 * Spellcasting spell and vice versa when both pools exist.
 */
function PreparedClassSection({
  character,
  entry,
  onChange,
  onNotify,
}: PreparedClassSectionProps) {
  const className = getClass(entry.id)?.name ?? entry.id;
  const sc: SpellcastingState = character.spellcasting ?? {};
  const perClass: ClassSpellcasting = sc.byClass?.[entry.id] ?? {};

  const orderCantrips = extraCantrips(character, entry.id);
  const cantripCap = classCantripsKnown(entry, orderCantrips);
  const preparedCap = classPreparedCount(entry);
  const cantripCapBreakdown = classCantripsKnownBreakdown(entry, {
    label: extraCantripLabel(character, entry.id) ?? 'Class feature choice',
    value: orderCantrips,
  });
  const preparedCapBreakdown = classPreparedCountBreakdown(entry);
  const topSpellLevel = classMaxPreparedLevel(entry);
  const usesSpellbook = classUsesSpellbook(entry);

  const alwaysPrepared = useMemo(() => classAlwaysPreparedSpells(entry, character), [entry, character]);
  const required = useMemo(() => classRequiredCantrips(entry), [entry]);

  // Selections that are not legal for the class (see illegalSpellSelections) are
  // ignored here so they cannot silently eat the cap; the notice above offers to
  // remove them.
  const illegalSelections = useMemo(() => illegalSpellSelections(character), [character]);
  const illegalKeys = useMemo(
    () => new Set(illegalSelections.filter((i) => i.classId === entry.id).map((i) => `${i.kind}:${i.id}`)),
    [illegalSelections, entry.id],
  );
  const chosenPrepared = useMemo(
    () =>
      (perClass.prepared ?? []).filter(
        (id) => !alwaysPrepared.includes(id) && !illegalKeys.has(`prepared:${id}`),
      ),
    [perClass.prepared, alwaysPrepared, illegalKeys],
  );
  const chosenCantrips = useMemo(() => {
    const stored = (perClass.cantrips ?? []).filter((id) => !illegalKeys.has(`cantrip:${id}`));
    const missing = required.filter((id) => !stored.includes(id));
    return missing.length > 0 ? [...missing, ...stored] : stored;
  }, [perClass.cantrips, required, illegalKeys]);

  const listKey = classSpellListClassIds(entry).join(',');
  const classSpells = useMemo(
    () => mergeSpellLists(listKey ? listKey.split(',') : []),
    [listKey],
  );
  const cantripListKey = classCantripListClassIds(entry).join(',');
  const cantripListSpells = useMemo(
    () => mergeSpellLists(cantripListKey ? cantripListKey.split(',') : []),
    [cantripListKey],
  );
  const cantripSpells = useMemo(
    () => cantripListSpells.filter((s) => s.level === 0),
    [cantripListSpells],
  );

  const spellbookCandidates = useMemo(
    () => classSpells.filter((s) => s.level >= 1 && s.level <= topSpellLevel),
    [classSpells, topSpellLevel],
  );
  const preparableBook = useMemo(
    () => wizardBookIds(character, entry.id, perClass.spellbook ?? []),
    [character, entry.id, perClass.spellbook],
  );
  const preparableSpells = useMemo(() => {
    if (!usesSpellbook) return spellbookCandidates;
    const book = new Set(preparableBook);
    return spellbookCandidates.filter((s) => book.has(s.id));
  }, [usesSpellbook, spellbookCandidates, preparableBook]);
  const preparedPickSpells = useMemo(() => {
    const present = new Set(preparableSpells.map((s) => s.id));
    const extra = alwaysPrepared
      .filter((id) => !present.has(id))
      .map((id) => getSpell(id))
      .filter((s): s is CatalogSpell => s !== undefined);
    if (extra.length === 0) return preparableSpells;
    return [...preparableSpells, ...extra].sort(
      (a, b) => (a.level - b.level) || a.name.localeCompare(b.name),
    );
  }, [preparableSpells, alwaysPrepared]);

  // ── State mutation (writes under byClass[entry.id]) ───────────────────────
  const patchPerClass = (patch: Partial<ClassSpellcasting>) => {
    const nextPerClass: ClassSpellcasting = { ...perClass, ...patch };
    const next: SpellcastingState = {
      ...sc,
      byClass: { ...sc.byClass, [entry.id]: nextPerClass },
    };
    onChange({ ...character, spellcasting: next });
  };

  const toggleCantrip = (id: SpellId, checked: boolean) => {
    if (checked) {
      if (!isSpellLegalForEntry(character, entry, 'cantrip', id)) return; // only this class's cantrip list
      if (chosenCantrips.includes(id)) return;
      if (chosenCantrips.length >= cantripCap) return;
      patchPerClass({ cantrips: [...chosenCantrips, id] });
    } else {
      if (required.includes(id)) return;
      patchPerClass({ cantrips: chosenCantrips.filter((c) => c !== id) });
    }
  };

  const togglePrepared = (id: SpellId, checked: boolean) => {
    if (alwaysPrepared.includes(id)) return;
    if (checked) {
      if (!isSpellLegalForEntry(character, entry, 'prepared', id)) return; // only this class's spell list
      if (chosenPrepared.includes(id)) return;
      if (chosenPrepared.length >= preparedCap) return;
      patchPerClass({ prepared: [...chosenPrepared, id] });
    } else {
      patchPerClass({ prepared: chosenPrepared.filter((p) => p !== id) });
    }
  };

  const toggleSpellbook = (id: SpellId, checked: boolean) => {
    const book = perClass.spellbook ?? [];
    if (checked) {
      if (!isSpellLegalForEntry(character, entry, 'spellbook', id)) return; // only this class's spell list
      if (book.includes(id)) return;
      patchPerClass({ spellbook: [...book, id] });
    } else {
      patchPerClass({
        spellbook: book.filter((b) => b !== id),
        prepared: chosenPrepared.filter((p) => p !== id),
      });
    }
  };

  const setConcentrating = (id: SpellId, on: boolean) => {
    const out = setConcentratingLogic(character, id, on);
    onChange(out.character);
    onNotify?.(out.message);
  };

  // Castability per prepared spell (cross-pool, PHB 2024 L2168): true when some
  // unexpended slot of level >= the spell's level exists in either pool.
  const castableIds = useMemo(() => {
    const ids = new Set<SpellId>();
    for (const s of preparedPickSpells) {
      if (canCastPreparedSpell(character, s.level)) ids.add(s.id);
    }
    return ids;
  }, [preparedPickSpells, character]);

  return (
    <>
      {cantripCap > 0 && (
        <Card anchor={`spell-picks-${entry.id}-cantrips`}>
          <CollapsibleSection
            title={`${className} — Cantrips`}
            storageKey={`dnd-collapse-cantrips-${entry.id}`}
          >
            <p className={styles.capLabel}>
              Known cantrips — choose{' '}
              {cantripCapBreakdown ? (
                <CalculatedValue label={`${className} Cantrips known`} breakdown={cantripCapBreakdown}>
                  {cantripCap}
                </CalculatedValue>
              ) : (
                cantripCap
              )}{' '}
              (
              <CalculatedValue
                label="Cantrips chosen"
                breakdown={selectionBreakdown('Cantrips chosen', chosenCantrips.length, cantripCap)}
              >
                {chosenCantrips.length}
              </CalculatedValue>{' '}
              chosen)
            </p>
            <SpellPickList
              filterable
              filterLabel={`${className} cantrips`}
              collapseUnselected={{
                label: `${className} cantrips you can learn`,
                sessionKey: `${character.id}:${entry.id}:cantrips`,
                chosen: chosenCantrips.length,
                cap: cantripCap,
              }}
              spells={cantripSpells}
              selectedIds={chosenCantrips}
              atCap={chosenCantrips.length >= cantripCap}
              lockedIds={required}
              unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${entry.id}`])}
              onToggle={toggleCantrip}
            />
          </CollapsibleSection>
        </Card>
      )}

      <Card anchor={`spell-picks-${entry.id}-prepared`}>
        <CollapsibleSection
          title={`${className} — Prepared spells`}
          storageKey={`dnd-collapse-prepared-${entry.id}`}
        >
          <p className={styles.capLabel}>
            Prepared:{' '}
            <CalculatedValue
              label="Prepared chosen"
              breakdown={selectionBreakdown('Prepared chosen', chosenPrepared.length, preparedCap)}
            >
              {chosenPrepared.length}
            </CalculatedValue>{' '}
            of{' '}
            {preparedCapBreakdown ? (
              <CalculatedValue label={`${className} Prepared spells`} breakdown={preparedCapBreakdown}>
                {preparedCap}
              </CalculatedValue>
            ) : (
              preparedCap
            )}
          </p>
          {alwaysPrepared.length > 0 && (
            <p className={styles.capLabel}>
              Always prepared (from class features, not counted against the cap):{' '}
              <SpellNameList ids={alwaysPrepared} />.
            </p>
          )}
          {preparableSpells.length > 0 || alwaysPrepared.length > 0 ? (
            <SpellPickList
              filterable
              filterLabel={`${className} prepared`}
              collapseUnselected={{
                label: `${className} spells you can prepare`,
                sessionKey: `${character.id}:${entry.id}:prepared`,
                chosen: chosenPrepared.length,
                cap: preparedCap,
              }}
              spells={preparedPickSpells}
              selectedIds={[...chosenPrepared, ...alwaysPrepared]}
              atCap={chosenPrepared.length >= preparedCap}
              onToggle={togglePrepared}
              unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${entry.id}`])}
              lockedIds={alwaysPrepared}
              lockedLabel="always prepared"
              showLevel
              castableIds={castableIds}
              concentratingId={character.concentration?.spellId}
              onToggleConcentration={setConcentrating}
            />
          ) : (
            <EmptyState
              icon={Sparkles}
              heading="No leveled spells yet"
              description={
                usesSpellbook
                  ? 'Scribe spells into your spellbook below, then prepare from them.'
                  : 'Gain a spell slot to prepare leveled spells.'
              }
            />
          )}
        </CollapsibleSection>
      </Card>

      {usesSpellbook && (
        <Card anchor={`spell-picks-${entry.id}-spellbook`}>
          <CollapsibleSection
            title={`${className} — Spellbook`}
            storageKey={`dnd-collapse-spellbook-${entry.id}`}
          >
            <SpellbookAllowance level={entry.level} count={(perClass.spellbook ?? []).length} />
            <SpellPickList
              filterable
              filterLabel={`${className} spellbook`}
              collapseUnselected={{
                label: `${className} spells you can copy into your book`,
                sessionKey: `${character.id}:${entry.id}:spellbook`,
                chosen: (perClass.spellbook ?? []).length,
                cap: wizardSpellbookSize(entry.level),
              }}
              spells={spellbookCandidates}
              selectedIds={perClass.spellbook ?? []}
              atCap={false}
              unavailableIds={proficienciesAlreadyGranted(character, 'spell', [`class-spells:${entry.id}`])}
              onToggle={toggleSpellbook}
              showLevel
            />
          </CollapsibleSection>
        </Card>
      )}
    </>
  );
}
