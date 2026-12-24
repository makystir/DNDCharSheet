/**
 * Class feature rolls and save DCs for the Combat page "On your turn" card (attack-entries audit, group G6).
 *
 * Features used as an action or a Bonus Action that roll dice or force a saving throw, but are not weapon
 * attacks, so they are not Attacks rows (decision A2). Each row shows the dice by level as a breakdown
 * ("Base die, Level 7, Level 13, Level 18"), the save DC as the book words it, and the resource it costs.
 * Nothing here spends a resource or changes hit points: the caller shows the cost with a spend button.
 *
 * Every rule below was read from Docs/PlayersHandbook.md (PHB 2024); the line is in each definition.
 * Where the book's text is damaged or silent, see .agents/tasks/attack-entries-audit/ambiguities.md (G6).
 */
import type { Ability, Character, ClassEntry } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import type { DamageType } from '../data/damage-types';
import { abilityModifier, proficiencyBonus } from './abilities';
import type { Breakdown, BreakdownComponent } from './breakdown';
import { classFeaturesByLevelTagged, entrySubclass, resolveClasses } from './classes';
import { martialArtsDieSize } from './attack-effects';
import { rollDice } from './dice';
import { effectiveAbilityScores } from './feats';
import type { RNG } from './random';
import { characterResources } from './resources';
import type { ResourceState } from './resources';
import { classSpellAttackBreakdown, classSpellSaveDcBreakdown } from './spellcasting';

// ─── Types ───────────────────────────────────────────────────────────────────

/** One dice roll of a feature: its damage, or its healing. */
export interface FeatureRollOption {
  /** 'damage' or 'healing'. */
  key: 'damage' | 'healing';
  /** Button and result label, e.g. 'Damage'. */
  label: string;
  sides: number;
  /** How many dice, by level. Components sum to the count. */
  count: Breakdown;
  /** The fixed amount added to the dice (an ability modifier, a class level). Components sum to the total. */
  flat: Breakdown;
  /** Damage types to choose from (one entry when fixed). Absent for healing. */
  types?: DamageType[];
  /** True when a successful save halves the amount (round down, PHB 2024 "Rounding"). */
  halfOnSave: boolean;
}

export interface FeatureRollSave {
  /** 'Constitution'. */
  ability: string;
  dc: Breakdown;
  /** What a failed save does, in a few words. */
  onFail: string;
}

export interface FeatureRollCost {
  resourceId: string;
  amount: number;
  /** 'Channel Divinity', 'Wild Shape', 'Focus Points'. */
  name: string;
  /** The tracker, when the character has it. */
  resource?: ResourceState;
}

export interface FeatureRollEntry {
  id: string;
  name: string;
  /** 'Cleric' or 'Cleric: Light Domain'. */
  origin: string;
  activation: 'action' | 'bonus-action';
  /** Book and line the rule was read from. */
  cite: string;
  rolls: FeatureRollOption[];
  save?: FeatureRollSave;
  /** Spell attack bonus, for a feature that makes a spell attack (Starry Form: Archer). */
  attack?: Breakdown;
  cost?: FeatureRollCost;
  /** Rules text the app shows and does not apply. */
  note?: string;
}

export interface ClassSaveDc {
  id: string;
  /** 'Monk Focus DC'. */
  name: string;
  /** What uses it, in a few words. */
  uses: string;
  dc: Breakdown;
  cite: string;
  note?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

interface Reached {
  entry: ClassEntry;
  classId: string;
  className: string;
  subclassId?: string;
  subclassName?: string;
}

const key = (classId: string, subclassId: string | undefined, name: string) => `${classId}|${subclassId ?? ''}|${name}`;

function reachedFeatures(character: Character): Set<string> {
  const out = new Set<string>();
  for (const group of classFeaturesByLevelTagged(character).values()) {
    for (const t of group) out.add(key(t.classId, t.subclassId, t.feature.name));
  }
  return out;
}

function classEntries(character: Character): Reached[] {
  return resolveClasses(character).map(({ entry, data }) => {
    const sub = entrySubclass(entry);
    return { entry, classId: data.id, className: data.name, subclassId: sub?.id, subclassName: sub?.name };
  });
}

function modOf(character: Character, ability: Ability): number {
  return abilityModifier(effectiveAbilityScores(character)[ability]);
}


/** One die at the base level plus one more at each listed class level, e.g. 'Cleric level 7'. */
function diceByLevel(className: string, classLevel: number, extraAt: number[], base = 1): Breakdown {
  const components: BreakdownComponent[] = [{ label: 'Base die', value: base }];
  for (const l of extraAt) components.push({ label: `${className} level ${l}`, value: classLevel >= l ? 1 : 0 });
  return { total: components.reduce((s, c) => s + c.value, 0), components };
}

/** A number of dice equal to an ability modifier, at least one (PHB: "minimum of 1d8" / "minimum of one die"). */
function diceByModifier(ability: Ability, mod: number): Breakdown {
  const components: BreakdownComponent[] = [{ label: `${ABILITY_NAMES[ability]} mod`, value: mod }];
  if (mod < 1) components.push({ label: 'Minimum 1 die', value: 1 - mod });
  return { total: Math.max(1, mod), components };
}

function flatFrom(...components: BreakdownComponent[]): Breakdown {
  return { total: components.reduce((s, c) => s + c.value, 0), components };
}

const NO_FLAT: Breakdown = { total: 0, components: [] };

function dcFrom(character: Character, ability: Ability, label: string): Breakdown {
  const pb = proficiencyBonus(character.level);
  const mod = modOf(character, ability);
  return {
    total: 8 + mod + pb,
    components: [
      { label: 'Base', value: 8 },
      { label: label, value: mod },
      { label: 'Proficiency', value: pb },
    ],
  };
}

function costFor(character: Character, resourceId: string, amount: number, name: string): FeatureRollCost {
  return { resourceId, amount, name, resource: characterResources(character).find((r) => r.id === resourceId) };
}

// ─── Definitions ─────────────────────────────────────────────────────────────

interface Ctx {
  character: Character;
  reached: Set<string>;
  r: Reached;
  level: number;
}

interface Def {
  id: string;
  name: string;
  classId: string;
  subclassId?: string;
  /** The class or subclass feature that gives it (a row shows only when the character has this). */
  feature: string;
  activation: 'action' | 'bonus-action';
  cite: string;
  build: (ctx: Ctx) => Omit<FeatureRollEntry, 'id' | 'name' | 'origin' | 'activation' | 'cite'> | undefined;
}

const spellDc = (ctx: Ctx): Breakdown | undefined => classSpellSaveDcBreakdown(ctx.character, ctx.r.entry);

const DEFS: Def[] = [
  {
    // PHB 2024 Cleric "Channel Divinity" (L3240-3246): Divine Spark, Magic action; 1d8 + Wis (an extra d8 at 7, 13, 18).
    id: 'divine-spark',
    name: 'Divine Spark',
    classId: 'cleric',
    feature: 'Channel Divinity',
    activation: 'action',
    cite: 'PHB 2024 Cleric: Channel Divinity, Divine Spark',
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [
          {
            key: 'damage',
            label: 'Damage',
            sides: 8,
            count: diceByLevel('Cleric', c.level, [7, 13, 18]),
            flat: flatFrom({ label: 'Wisdom mod', value: modOf(c.character, 'wis') }),
            types: ['Necrotic', 'Radiant'],
            halfOnSave: true,
          },
          {
            key: 'healing',
            label: 'Healing',
            sides: 8,
            count: diceByLevel('Cleric', c.level, [7, 13, 18]),
            flat: flatFrom({ label: 'Wisdom mod', value: modOf(c.character, 'wis') }),
            halfOnSave: false,
          },
        ],
        ...(dc ? { save: { ability: 'Constitution', dc, onFail: 'Necrotic or Radiant damage (your choice); half on a success' } } : {}),
        cost: costFor(c.character, 'cleric.channel-divinity', 1, 'Channel Divinity'),
        note: 'Choose to restore Hit Points to the creature or to force the save. The save DC is your spell save DC.',
      };
    },
  },
  {
    // PHB 2024 Cleric "Channel Divinity: Turn Undead" (L3248) and "Sear Undead" (L3258).
    id: 'turn-undead',
    name: 'Turn Undead',
    classId: 'cleric',
    feature: 'Channel Divinity',
    activation: 'action',
    cite: 'PHB 2024 Cleric: Turn Undead, Sear Undead',
    build: (c) => {
      const dc = spellDc(c);
      const sear = c.reached.has(key('cleric', undefined, 'Sear Undead'));
      return {
        rolls: sear
          ? [
              {
                key: 'damage',
                label: 'Sear Undead damage',
                sides: 8,
                count: diceByModifier('wis', modOf(c.character, 'wis')),
                flat: NO_FLAT,
                types: ['Radiant'],
                halfOnSave: false,
              },
            ]
          : [],
        ...(dc ? { save: { ability: 'Wisdom', dc, onFail: 'Frightened and Incapacitated for 1 minute' } } : {}),
        cost: costFor(c.character, 'cleric.channel-divinity', 1, 'Channel Divinity'),
        ...(sear ? { note: 'Sear Undead: each Undead that fails takes Radiant damage equal to the total. It does not end the effect.' } : {}),
      };
    },
  },
  {
    // PHB 2024 Light Domain "Radiance of the Dawn" (L3469): 2d10 + Cleric level Radiant, Con save, half on success.
    id: 'radiance-of-the-dawn',
    name: 'Radiance of the Dawn',
    classId: 'cleric',
    subclassId: 'light',
    feature: 'Radiance of the Dawn',
    activation: 'action',
    cite: 'PHB 2024 Cleric, Light Domain: Radiance of the Dawn',
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [
          {
            key: 'damage',
            label: 'Damage',
            sides: 10,
            count: { total: 2, components: [{ label: 'Base dice', value: 2 }] },
            flat: flatFrom({ label: 'Cleric level', value: c.level }),
            types: ['Radiant'],
            halfOnSave: true,
          },
        ],
        ...(dc ? { save: { ability: 'Constitution', dc, onFail: 'Radiant damage; half on a success' } } : {}),
        cost: costFor(c.character, 'cleric.channel-divinity', 1, 'Channel Divinity'),
        note: 'A 30-foot Emanation. The save DC is your spell save DC (Channel Divinity).',
      };
    },
  },
  {
    // PHB 2024 Land Druid "Land's Aid" (L3898-3900): 2d6 Necrotic (3d6 at 10, 4d6 at 14), one creature regains 2d6 (same scaling).
    id: 'lands-aid',
    name: "Land's Aid",
    classId: 'druid',
    subclassId: 'land',
    feature: "Land's Aid",
    activation: 'action',
    cite: "PHB 2024 Druid, Circle of the Land: Land's Aid",
    build: (c) => {
      const dc = spellDc(c);
      const count = () => diceByLevel('Druid', c.level, [10, 14], 2);
      return {
        rolls: [
          { key: 'damage', label: 'Damage', sides: 6, count: count(), flat: NO_FLAT, types: ['Necrotic'], halfOnSave: true },
          { key: 'healing', label: 'Healing', sides: 6, count: count(), flat: NO_FLAT, halfOnSave: false },
        ],
        ...(dc ? { save: { ability: 'Constitution', dc, onFail: 'Necrotic damage; half on a success' } } : {}),
        cost: costFor(c.character, 'druid.wild-shape', 1, 'Wild Shape'),
        note: 'A 10-foot-radius Sphere within 60 feet. One creature of your choice regains the healing amount.',
      };
    },
  },
  {
    // PHB 2024 Sea Druid "Wrath of the Sea" (L4001): Cold damage, a number of d6s equal to Wis mod (min 1 die), Con save, no damage on a success.
    id: 'wrath-of-the-sea',
    name: 'Wrath of the Sea',
    classId: 'druid',
    subclassId: 'sea',
    feature: 'Wrath of the Sea',
    activation: 'bonus-action',
    cite: 'PHB 2024 Druid, Circle of the Sea: Wrath of the Sea',
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [
          {
            key: 'damage',
            label: 'Damage',
            sides: 6,
            count: diceByModifier('wis', modOf(c.character, 'wis')),
            flat: NO_FLAT,
            types: ['Cold'],
            halfOnSave: false,
          },
        ],
        ...(dc ? { save: { ability: 'Constitution', dc, onFail: 'Cold damage, and pushed up to 15 feet if Large or smaller' } } : {}),
        note: 'Manifesting the Emanation costs a use of Wild Shape; the Bonus Action on later turns costs nothing. The die size is read as d6 (see the ambiguity note).',
      };
    },
  },
  {
    // PHB 2024 Stars Druid "Starry Form: Archer" (L4058, L4074): ranged spell attack, 1d8 + Wis Radiant, 2d8 at Druid level 10.
    id: 'starry-archer',
    name: 'Starry Form: Archer',
    classId: 'druid',
    subclassId: 'stars',
    feature: 'Starry Form',
    activation: 'bonus-action',
    cite: 'PHB 2024 Druid, Circle of the Stars: Starry Form, Archer, Twinkling Constellations',
    build: (c) => {
      const attack = classSpellAttackBreakdown(c.character, c.r.entry);
      return {
        rolls: [
          {
            key: 'damage',
            label: 'Damage on a hit',
            sides: 8,
            count: diceByLevel('Druid', c.level, [10]),
            flat: flatFrom({ label: 'Wisdom mod', value: modOf(c.character, 'wis') }),
            types: ['Radiant'],
            halfOnSave: false,
          },
        ],
        ...(attack ? { attack } : {}),
        note: 'Ranged spell attack against one creature within 60 feet, when you activate the form and as a Bonus Action on later turns. Applies while the Archer constellation is chosen.',
      };
    },
  },
  {
    // PHB 2024 Warrior of the Elements "Elemental Burst" (L4763-4765): 2 Focus Points, three rolls of the Martial Arts die, Dex save.
    id: 'elemental-burst',
    name: 'Elemental Burst',
    classId: 'monk',
    subclassId: 'elements',
    feature: 'Elemental Burst',
    activation: 'action',
    cite: 'PHB 2024 Monk, Warrior of the Elements: Elemental Burst, Focus DC',
    build: (c) => ({
      rolls: [
        {
          key: 'damage',
          label: 'Damage',
          sides: martialArtsDieSize(c.level),
          count: { total: 3, components: [{ label: 'Three rolls of your Martial Arts die', value: 3 }] },
          flat: NO_FLAT,
          types: ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'],
          halfOnSave: true,
        },
      ],
      save: { ability: 'Dexterity', dc: dcFrom(c.character, 'wis', 'Wisdom mod'), onFail: 'Damage of the chosen type; half on a success' },
      cost: costFor(c.character, 'monk.focus-points', 2, 'Focus Points'),
      note: 'A 20-foot-radius Sphere centered on a point within 120 feet.',
    }),
  },
  {
    // PHB 2024 Aberrant Mind "Warping Implosion" (L6583-6585): 3d10 Force, Str save against the spell save DC, half on success.
    id: 'warping-implosion',
    name: 'Warping Implosion',
    classId: 'sorcerer',
    subclassId: 'aberrant',
    feature: 'Warping Implosion',
    activation: 'action',
    cite: 'PHB 2024 Sorcerer, Aberrant Sorcery: Warping Implosion',
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [
          {
            key: 'damage',
            label: 'Damage',
            sides: 10,
            count: { total: 3, components: [{ label: 'Base dice', value: 3 }] },
            flat: NO_FLAT,
            types: ['Force'],
            halfOnSave: true,
          },
        ],
        ...(dc ? { save: { ability: 'Strength', dc, onFail: 'Force damage and pulled toward the space you left; half damage only on a success' } } : {}),
        note: 'Usable once per Long Rest, or again by spending 5 Sorcery Points (no action). The app does not track this use.',
      };
    },
  },
  {
    // PHB 2024 Berserker "Intimidating Presence" (L2571): Bonus Action, Wis save, DC 8 + Str mod + Proficiency Bonus.
    id: 'intimidating-presence',
    name: 'Intimidating Presence',
    classId: 'barbarian',
    subclassId: 'berserker',
    feature: 'Intimidating Presence',
    activation: 'bonus-action',
    cite: 'PHB 2024 Barbarian, Path of the Berserker: Intimidating Presence',
    build: (c) => ({
      rolls: [],
      save: { ability: 'Wisdom', dc: dcFrom(c.character, 'str', 'Strength mod'), onFail: 'Frightened for 1 minute; repeats the save each turn' },
      note: 'A 30-foot Emanation.',
    }),
  },
  {
    // PHB 2024 Paladin "Channel Divinity" (L4924): a Channel Divinity save uses the spell save DC. Abjure Foes (L4954-4964).
    id: 'abjure-foes',
    name: 'Abjure Foes',
    classId: 'paladin',
    feature: 'Abjure Foes',
    activation: 'action',
    cite: 'PHB 2024 Paladin: Channel Divinity, Abjure Foes',
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [],
        ...(dc ? { save: { ability: 'Wisdom', dc, onFail: 'Frightened for 1 minute or until it takes damage' } } : {}),
        cost: costFor(c.character, 'paladin.channel-divinity', 1, 'Channel Divinity'),
      };
    },
  },
  {
    // PHB 2024 Oath of the Ancients "Nature's Wrath" (L5223): Channel Divinity save, spell save DC (L4924).
    id: 'natures-wrath',
    name: "Nature's Wrath",
    classId: 'paladin',
    subclassId: 'ancients',
    feature: "Nature's Wrath",
    activation: 'action',
    cite: "PHB 2024 Paladin, Oath of the Ancients: Nature's Wrath, Channel Divinity",
    build: (c) => {
      const dc = spellDc(c);
      return {
        rolls: [],
        ...(dc ? { save: { ability: 'Strength', dc, onFail: 'Restrained for 1 minute; repeats the save each turn' } } : {}),
        cost: costFor(c.character, 'paladin.channel-divinity', 1, 'Channel Divinity'),
      };
    },
  },
];

/** The feature rolls the character can use, in a stable order. Empty when it has none of these features. */
export function featureRollsFor(character: Character): FeatureRollEntry[] {
  const reached = reachedFeatures(character);
  const out: FeatureRollEntry[] = [];
  for (const r of classEntries(character)) {
    for (const def of DEFS) {
      if (def.classId !== r.classId) continue;
      if (!reached.has(key(def.classId, def.subclassId, def.feature))) continue;
      const built = def.build({ character, reached, r, level: r.entry.level });
      if (!built) continue;
      out.push({
        id: def.id,
        name: def.name,
        origin: r.subclassName ? `${r.className}: ${r.subclassName}` : r.className,
        activation: def.activation,
        cite: def.cite,
        ...built,
      });
    }
  }
  return out;
}

// ─── Rolling ─────────────────────────────────────────────────────────────────

/** The dice text, e.g. '2d8 + 3'. */
export function rollOptionText(opt: FeatureRollOption): string {
  const flat = opt.flat.total;
  return `${opt.count.total}d${opt.sides}${flat > 0 ? ` + ${flat}` : flat < 0 ? ` - ${-flat}` : ''}`;
}

export interface FeatureRollResult {
  rolls: number[];
  diceTotal: number;
  total: number;
  /** The total after a successful save (round down), when the option halves. */
  half?: Breakdown;
  breakdown: Breakdown;
  /** One line for the roll history. */
  detail: string;
}

/** Build the result from the dice total (the app's rolled faces, or a total typed from physical dice). */
export function resolveFeatureRoll(opt: FeatureRollOption, type: string | undefined, diceTotal: number, rolls: number[] = []): FeatureRollResult {
  const total = diceTotal + opt.flat.total;
  const faces = rolls.length > 0 ? `rolled ${rolls.join(' + ')}` : `dice total ${diceTotal}`;
  const components: BreakdownComponent[] = [
    { label: `${opt.count.total}d${opt.sides} (${faces})`, value: diceTotal },
    ...opt.flat.components,
  ];
  const half = Math.floor(total / 2);
  const detail = `${rollOptionText(opt)}${type ? ` ${type}` : ''}: ${rolls.length > 0 ? rolls.join(' + ') : diceTotal}${opt.flat.total ? ` ${opt.flat.total > 0 ? '+' : '-'} ${Math.abs(opt.flat.total)}` : ''} = ${total}`;
  return {
    rolls,
    diceTotal,
    total,
    ...(opt.halfOnSave
      ? { half: { total: half, components: [{ label: 'Full amount', value: total }, { label: 'Halved on a success (round down)', value: half - total }] } }
      : {}),
    breakdown: { total, components },
    detail,
  };
}

/** Roll the option's dice with the injected RNG. */
export function rollFeatureOption(opt: FeatureRollOption, type: string | undefined, rng: RNG): FeatureRollResult {
  const r = rollDice(`${opt.count.total}d${opt.sides}`, rng);
  return resolveFeatureRoll(opt, type, r.total, r.rolls);
}

// ─── Class save DCs ──────────────────────────────────────────────────────────

/** The save DCs of class features that force saves, for the ones the character has. */
export function classSaveDcs(character: Character): ClassSaveDc[] {
  const reached = reachedFeatures(character);
  const out: ClassSaveDc[] = [];
  const has = (classId: string, subclassId: string | undefined, name: string) => reached.has(key(classId, subclassId, name));
  if (has('monk', undefined, "Monk's Focus")) {
    // PHB 2024 Monk "Monk's Focus" (L4573).
    out.push({
      id: 'monk-focus',
      name: 'Monk Focus DC',
      uses: 'Stunning Strike and other Focus Point saves',
      dc: dcFrom(character, 'wis', 'Wisdom mod'),
      cite: "PHB 2024 Monk: Monk's Focus, Stunning Strike",
    });
  }
  if (has('fighter', 'battleMaster', 'Combat Superiority')) {
    // PHB 2024 Battle Master "Combat Superiority" (L4243): Strength or Dexterity modifier (your choice).
    const str = modOf(character, 'str');
    const dex = modOf(character, 'dex');
    const ability: Ability = dex > str ? 'dex' : 'str';
    out.push({
      id: 'maneuver',
      name: 'Maneuver save DC',
      uses: 'Maneuvers that force a save',
      dc: dcFrom(character, ability, `${ABILITY_NAMES[ability]} mod (higher of Strength and Dexterity)`),
      cite: 'PHB 2024 Fighter, Battle Master: Combat Superiority',
      note: `The book lets you choose Strength or Dexterity. Strength ${str}, Dexterity ${dex}; the higher one is shown.`,
    });
  }
  if (has('rogue', undefined, 'Cunning Strike')) {
    // PHB 2024 Rogue "Cunning Strike" (L5949).
    out.push({
      id: 'cunning-strike',
      name: 'Cunning Strike DC',
      uses: 'Cunning Strike effects that force a save',
      dc: dcFrom(character, 'dex', 'Dexterity mod'),
      cite: 'PHB 2024 Rogue: Cunning Strike',
    });
  }
  if (has('barbarian', 'berserker', 'Intimidating Presence')) {
    // PHB 2024 Berserker "Intimidating Presence" (L2571).
    out.push({
      id: 'intimidating-presence',
      name: 'Intimidating Presence DC',
      uses: 'Intimidating Presence',
      dc: dcFrom(character, 'str', 'Strength mod'),
      cite: 'PHB 2024 Barbarian, Path of the Berserker: Intimidating Presence',
    });
  }
  if (has('fighter', 'psiWarrior', 'Telekinetic Adept')) {
    // PHB 2024 Psi Warrior "Telekinetic Thrust" (L4453): DC 8 + Int mod + Proficiency Bonus.
    out.push({
      id: 'psi-warrior',
      name: 'Psi Warrior DC',
      uses: 'Telekinetic Thrust',
      dc: dcFrom(character, 'int', 'Intelligence mod'),
      cite: 'PHB 2024 Fighter, Psi Warrior: Telekinetic Thrust',
    });
  }
  return out;
}
