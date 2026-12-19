import { describe, it, expect } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import type { Character, ClassEntry, FeatSelection } from '../../types/character';
import { CLASS_LIST } from '../../data/classes';
import type { ClassFeature } from '../../data/classes';
import { FEAT_CATALOG } from '../../data/feats';
import type { FeatData } from '../../data/feats';
import { SPECIES_LIST } from '../../data/species';
import { BACKGROUND_LIST } from '../../data/backgrounds';
import { CLASS_CHOICE_GRANTS, MULTICLASS_INSTRUMENT_KEY, choiceOptionIds, invocationEligibility, stepsOwed } from '../class-choices';
import { INVOCATION_CATALOG } from '../../data/invocations';
import { characterCompleteness } from '../completeness';
import type { CompletenessItem } from '../completeness';
import { originFeatHasPicks } from '../origin-feats';
import { anchorProblem } from './completeness-anchor-targets';

/**
 * G-13 (assistant nudge audit): the data-driven guard. It reads the DATA files (feats, class
 * features, class choice grants, species, backgrounds) and fails when a choice-bearing key has
 * no completeness item, so a picker added without an item cannot pass the suite unnoticed.
 *
 * - Every choice key found in the data must be named in a registry below. A new key fails the
 *   "registered" test until someone maps it to an item id prefix, or marks it 'per-use' (a
 *   choice made each use or rest, with no stored pick, so nothing can be owed).
 * - Each mapped key is then checked against `characterCompleteness` on the smallest character
 *   that holds the feature with none of its picks.
 * - `KNOWN_GAPS` lists the key prefixes still missing an item, each with the audit gap id that fixes
 *   it. The test requires that set to be EXACT: a gap that is fixed must be removed from the
 *   list (the list can only shrink), and a new gap cannot be added silently.
 * - Every anchor of every item built here must resolve to a `fix-<anchor>` element
 *   (completeness-anchor-targets.ts).
 */

/** Key prefixes whose items are not modelled yet, with the audit gap that closes them (report.md section 6). */
const KNOWN_GAPS: Record<string, string> = {
};

const PER_USE = 'per-use';

/** Feat `mechanics.choices[].key` -> the completeness item id prefix that owes it. */
const FEAT_CHOICE_ITEMS: Record<string, string> = {
  cantrip: 'feat-spells:',
  'level-1-spell': 'feat-spells:',
  'spellcasting-ability': 'feat-spells:',
  'ritual-spell-level-1': 'feat-spells:',
  'damage-type': 'elemental-adept:',
  'weapon-mastery-kind': 'weapon-master:',
  'resistance-type': 'boon-resistance:',
  'skill-proficiency-or-expertise': 'feat-picks:',
};

/** Class and subclass feature `choices[].key` -> the item id (or prefix) that owes it, or 'per-use'. */
const CLASS_FEATURE_CHOICE_ITEMS: Record<string, string> = {
  maneuvers: 'choice:fighter.maneuvers',
  beast: 'choice:ranger.primalCompanion',
  'glamour-skill': 'choice:ranger.glamourSkill',
  'hunters-prey': 'choice:ranger.huntersPrey',
  'defensive-tactics': 'choice:ranger.defensiveTactics',
  'elemental-affinity': 'choice:sorcerer.elementalAffinity',
  'aspect-of-the-wilds': 'choice:barbarian.aspectOfTheWilds',
  'land-type': 'choice:druid.landType',
  'abjuration-savant-spells': 'savant-spells',
  'divination-savant-spells': 'savant-spells',
  'evocation-savant-spells': 'savant-spells',
  'illusion-savant-spells': 'savant-spells',
  // Chosen per use or per rest, never stored (assistant-nudge-audit report.md section 1).
  'revelation-in-flesh': PER_USE,
  'third-eye': PER_USE,
  'rage-of-the-wilds': PER_USE,
  'power-of-the-wilds': PER_USE,
  constellation: PER_USE,
  omen: PER_USE,
};

/**
 * Every property of a stored feat pick. A new property added to `FeatSelection.choices` fails the
 * type check here until it is named, which is the cue to add its completeness item.
 */
const STORED_FEAT_PICKS: Record<keyof NonNullable<FeatSelection['choices']>, string> = {
  skills: 'feat-picks:',
  expertise: 'feat-picks:',
  tools: 'feat-picks:',
  notes: PER_USE,
  spells: 'feat-spells:',
  weaponMastery: 'weapon-master:',
  weaponMasteryRestAt: PER_USE,
  damageType: 'elemental-adept:',
  resistanceTypes: 'boon-resistance:',
  resistanceRestAt: PER_USE,
};

const ALL_ANCHORS = new Set<string>();

function owed(character: Character): CompletenessItem[] {
  const items = characterCompleteness(character);
  for (const item of items) if (item.fix.anchor) ALL_ANCHORS.add(item.fix.anchor);
  return items;
}

/** A character with a species and a background so the foundations are present and only the feature under test is open. */
function base(classes: ClassEntry[], over: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Registry'),
    level: classes.reduce((sum, c) => sum + c.level, 0),
    classes,
    species: { id: 'dwarf' },
    backgroundSelection: { id: 'acolyte', abilities: [{ ability: 'int', amount: 2 }, { ability: 'wis', amount: 1 }], equipmentChoice: 'B' },
    ...over,
  } as Character;
}

const hasPrefix = (items: CompletenessItem[], prefix: string): boolean =>
  items.some((i) => i.id === prefix || (prefix.endsWith(':') && i.id.startsWith(prefix)));

/**
 * A prefix with no known gap must have no failing key. A prefix listed in KNOWN_GAPS must still fail:
 * when the gap is fixed this test asks for the entry to be removed, so the list can only shrink.
 */
function expectGaps(prefix: string, failing: string[]): void {
  const gap = KNOWN_GAPS[prefix];
  if (gap === undefined) {
    expect(failing.sort(), `${prefix}* keys with no completeness item`).toEqual([]);
  } else {
    expect(failing.length, `${gap} is fixed for ${prefix}*: remove it from KNOWN_GAPS`).toBeGreaterThan(0);
  }
}

const featPicksNeeded = (feat: FeatData): boolean => {
  const g = feat.mechanics.grants;
  const kind = feat.abilityIncrease?.kind;
  return (
    kind === 'asi' ||
    kind === 'choose-one' ||
    kind === 'epic-boon' ||
    g.skills > 0 ||
    g.tools > 0 ||
    g.skillsOrTools > 0 ||
    g.expertise > 0 ||
    feat.mechanics.choices.length > 0
  );
};

describe('completeness registry: feats', () => {
  const feats = Object.values(FEAT_CATALOG) as FeatData[];

  it('every feat choice key in the data is registered', () => {
    const keys = new Set(feats.flatMap((f) => f.mechanics.choices.map((c) => c.key)));
    expect([...keys].filter((k) => !(k in FEAT_CHOICE_ITEMS))).toEqual([]);
  });

  it('every stored feat pick is registered (type level, see STORED_FEAT_PICKS)', () => {
    expect(Object.keys(STORED_FEAT_PICKS).length).toBeGreaterThan(5);
  });

  it('a slot feat taken with none of its picks owes them', () => {
    const failing: string[] = [];
    for (const feat of feats.filter(featPicksNeeded)) {
      const slotLevel = feat.category === 'epic-boon' ? 19 : 4;
      const character = base([{ id: 'fighter', level: Math.max(slotLevel, 19) }], {
        advancement: { feats: [{ featId: feat.id, level: slotLevel }] },
      });
      const items = owed(character);
      const prefixes = new Set(feat.mechanics.choices.map((c) => FEAT_CHOICE_ITEMS[c.key]));
      const g = feat.mechanics.grants;
      const kind = feat.abilityIncrease?.kind;
      if (kind === 'asi' || kind === 'choose-one' || kind === 'epic-boon' || g.skills > 0 || g.tools > 0 || g.skillsOrTools > 0 || g.expertise > 0) {
        prefixes.add('feat-picks:');
      }
      // Each prefix the feat needs must have an item that names this feat (or its slot level).
      const missing = [...prefixes].filter(
        (p) => !items.some((i) => i.id.startsWith(p) && (p === 'weapon-master:' || p === 'elemental-adept:' || p === 'boon-resistance:' || i.id.includes(feat.id))),
      );
      if (missing.length > 0) failing.push(`feat:${feat.id}`);
    }
    expectGaps('feat:', failing);
  });
});

describe('completeness registry: class features', () => {
  const rows: { classId: string; subclassId?: string; feature: ClassFeature }[] = [];
  for (const cls of CLASS_LIST) {
    for (const feature of (cls as unknown as { features: ClassFeature[] }).features) if (feature.choices) rows.push({ classId: cls.id, feature });
    for (const sub of (cls as unknown as { subclasses: { id: string; features: ClassFeature[] }[] }).subclasses) {
      for (const feature of sub.features) if (feature.choices) rows.push({ classId: cls.id, subclassId: sub.id, feature });
    }
  }

  it('every class feature choice key in the data is registered', () => {
    const keys = new Set(rows.flatMap((r) => r.feature.choices!.map((c) => c.key)));
    expect(keys.size).toBeGreaterThan(10);
    expect([...keys].filter((k) => !(k in CLASS_FEATURE_CHOICE_ITEMS))).toEqual([]);
  });

  it('a feature held with none of its picks owes them (unless chosen per use)', () => {
    const failing: string[] = [];
    for (const row of rows) {
      const entry = { id: row.classId, level: 20, ...(row.subclassId ? { subclassId: row.subclassId } : {}) } as ClassEntry;
      const items = owed(base([entry]));
      for (const choice of row.feature.choices!) {
        const mapped = CLASS_FEATURE_CHOICE_ITEMS[choice.key];
        if (mapped === PER_USE) continue;
        if (!hasPrefix(items, mapped)) failing.push(`class-feature:${choice.key}`);
      }
    }
    expectGaps('class-feature:', [...new Set(failing)]);
  });

  it('every class choice grant owes its pick at its top level', () => {
    const failing: string[] = [];
    for (const grant of CLASS_CHOICE_GRANTS) {
      if (grant.key === MULTICLASS_INSTRUMENT_KEY) continue;
      const entry = { id: grant.classId, level: 20, ...(grant.subclassId ? { subclassId: grant.subclassId } : {}) } as ClassEntry;
      if (!hasPrefix(owed(base([entry])), `choice:${grant.key}`)) failing.push(`grant:${grant.key}`);
    }
    expectGaps('grant:', failing);
  });
});

describe('completeness registry: origin', () => {
  it('every species sub-choice owes its pick', () => {
    const failing: string[] = [];
    for (const species of SPECIES_LIST) {
      for (const spec of species.choices ?? []) {
        const character = base([{ id: 'fighter', level: 1 }], { species: { id: species.id } as Character['species'] });
        if (!hasPrefix(owed(character), `species-${spec.field}`)) failing.push(`species:${species.id}.${spec.field}`);
      }
    }
    expectGaps('species:', failing);
  });

  it('every background owes its tool, feat picks and ability increases when none are made', () => {
    const failing: string[] = [];
    for (const bg of BACKGROUND_LIST) {
      const character = base([{ id: 'fighter', level: 1 }], {
        backgroundSelection: { id: bg.id, abilities: [], equipmentChoice: 'B' } as Character['backgroundSelection'],
      });
      const items = owed(character);
      if (bg.tool.category && !hasPrefix(items, 'background-tool')) failing.push(`background:${bg.id}.tool`);
      if (originFeatHasPicks(bg.originFeatId) && !hasPrefix(items, 'background-feat-picks')) failing.push(`background:${bg.id}.feat-picks`);
      if (!hasPrefix(items, 'background-abilities')) failing.push(`background:${bg.id}.abilities`);
    }
    expectGaps('background:', failing);
  });

  it('a sheet with no class, species or background owes all three foundations', () => {
    const items = owed({ ...createCharacter('Blank'), classes: [], species: undefined, backgroundSelection: undefined } as Character);
    const failing = ['class', 'species', 'background'].filter((k) => !hasPrefix(items, `foundation:${k}`)).map((k) => `foundation:${k}`);
    expectGaps('foundation:', failing);
  });
});

describe('completeness registry: over-allocation (G-04)', () => {
  it('every class choice grant with a fixed option list reports one pick too many, never removing it', () => {
    const failing: string[] = [];
    for (const grant of CLASS_CHOICE_GRANTS) {
      const options = choiceOptionIds(grant.key);
      if (grant.key === MULTICLASS_INSTRUMENT_KEY || options === undefined) continue;
      const entry = { id: grant.classId, level: 20, ...(grant.subclassId ? { subclassId: grant.subclassId } : {}) } as ClassEntry;
      const owedCount = stepsOwed(grant.steps, 20);
      const picks: string[] = [];
      const held = base([entry]);
      for (const id of options) {
        if (picks.length > owedCount) break;
        if (grant.key === 'warlock.invocations' && (INVOCATION_CATALOG[id]?.repeatable || !invocationEligibility(held, id, picks).ok)) continue;
        picks.push(id);
      }
      const character = { ...held, classChoices: { [grant.key]: picks } } as Character;
      const item = owed(character).find((i) => i.id === `over:choice:${grant.key}`);
      if (!item) failing.push(`over:${grant.key}`);
      else expect(character.classChoices?.[grant.key]).toEqual(picks);
    }
    expect(failing).toEqual([]);
  });
});

describe('completeness registry: anchors', () => {
  it('every anchor the cases above emitted has a fix-<anchor> element', () => {
    expect(ALL_ANCHORS.size).toBeGreaterThan(5);
    const problems = [...ALL_ANCHORS].map(anchorProblem).filter((p): p is string => p !== undefined);
    expect(problems).toEqual([]);
  });
});
