/**
 * Summon spell stat block resolver (D&D 5.5e / 2024).
 *
 * PHB 2024 Chapter 7, the Summon spells and the Giant Insect spell: "Using a
 * Higher-Level Spell Slot. Use the spell slot's level for the spell's level in
 * the stat block." Armor Class, Hit Points, damage and the number of attacks
 * all depend on that spell level; attack bonuses equal the caster's spell
 * attack modifier and save DCs equal the caster's spell save DC.
 *
 * `src/data/summon-spirits.ts` holds the printed formulas; this module turns
 * them into numbers, each with a breakdown for the calculated-totals tooltips.
 */
import { getSummonSpiritBlock, summonSpiritForSpell } from '../data/summon-spirits';
import type {
  SummonAbilityKey,
  SummonAttackEntry,
  SummonEntry,
  SummonSpiritBlock,
  SummonSpiritId,
  SummonTextEntry,
  VariantScoped,
} from '../data/summon-spirits';
import { getSpell } from '../data/spells';
import type { Breakdown } from './breakdown';
import { formatSigned } from './breakdown';
import type { Ability } from '../types/character';
import { ABILITY_NAMES } from '../types/character';
import type { StatBlockModel, StatFeature, StatValue } from './stat-block-model';

export const SUMMON_MAX_SPELL_LEVEL = 9;

export interface ResolvedSummonAbility {
  key: SummonAbilityKey;
  score: number;
  /** Ability modifier: floor((score - 10) / 2) (PHB 2024 "Ability Scores"). */
  modifier: number;
  /** These blocks print the save equal to the modifier (no Proficiency Bonus). */
  save: number;
}

export interface ResolvedSummonText {
  type: 'text';
  section: SummonTextEntry['section'];
  label: string;
  text: string;
  /** Multiattack only: attacks per Attack action (half the spell level, rounded down). */
  attacks?: Breakdown;
  /** The caster's spell save DC, when the text uses it and the caller supplied it. */
  saveDc?: Breakdown;
}

export interface ResolvedSummonAttack {
  type: 'attack';
  label: string;
  kindLabel: string;
  reach: string;
  dice: string;
  damageType: string;
  extra?: string;
  rider?: string;
  /** The caster's spell attack modifier, when the caller supplies it. */
  toHit?: Breakdown;
  /** Flat damage added to the dice: the printed number plus the spell level. */
  flatDamage: Breakdown;
}

export type ResolvedSummonEntry = ResolvedSummonText | ResolvedSummonAttack;

export interface ResolvedSummonSpirit {
  block: SummonSpiritBlock;
  variantId: string;
  variantLabel: string;
  spellLevel: number;
  armorClass: Breakdown;
  hitPoints: Breakdown;
  speed: string;
  abilities: ResolvedSummonAbility[];
  resistances: string;
  immunities: string;
  senses: string;
  languages: string;
  entries: ResolvedSummonEntry[];
  saveDc?: Breakdown;
}

export interface ResolveSummonInput {
  blockId: SummonSpiritId;
  variantId: string;
  /** The level of the spell slot used (the spell's level in the stat block). */
  spellLevel: number;
  /** The caster's spell attack modifier with its breakdown, if known. */
  spellAttack?: Breakdown;
  /** The caster's spell save DC with its breakdown, if known. */
  spellSaveDc?: Breakdown;
}

/** The lowest spell level the spell can be cast at (its own level). */
export function summonBaseLevel(block: SummonSpiritBlock): number {
  const spellId = block.spellIds[0];
  const spell = spellId ? getSpell(spellId) : undefined;
  if (!spell) throw new RangeError(`Spell ${spellId ?? '(none)'} for ${block.id} is not in the catalog`);
  return spell.level;
}

/** Spell levels the slot can have: the spell's own level up to 9. */
export function summonSpellLevels(block: SummonSpiritBlock): number[] {
  const base = summonBaseLevel(block);
  return Array.from({ length: SUMMON_MAX_SPELL_LEVEL - base + 1 }, (_, i) => base + i);
}

/** True when the item applies to the chosen variant. */
export function appliesToVariant(item: VariantScoped, variantId: string): boolean {
  return !item.only || item.only.includes(variantId);
}

/** "Slaad", "Land and Water", "Air, Fire, and Water" as the book words the "(... Only)" tag. */
export function onlyLabel(block: SummonSpiritBlock, only: readonly string[]): string {
  const labels = only.map((id) => block.variants.find((v) => v.id === id)?.label ?? id);
  if (labels.length <= 2) return labels.join(' and ');
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

function modifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

function pickByVariant<T>(value: T | Readonly<Record<string, T>>, variantId: string): T {
  if (typeof value === 'object' && value !== null) {
    const v = (value as Readonly<Record<string, T>>)[variantId];
    if (v === undefined) throw new RangeError(`No value for variant ${variantId}`);
    return v;
  }
  return value;
}

function joinList(items: readonly string[]): string {
  return items.length === 0 ? 'None' : items.join(', ');
}

export function resolveSummonSpirit(input: ResolveSummonInput): ResolvedSummonSpirit {
  const block = getSummonSpiritBlock(input.blockId);
  const variant = block.variants.find((v) => v.id === input.variantId);
  if (!variant) throw new RangeError(`Unknown ${block.name} choice: ${input.variantId}`);
  const base = summonBaseLevel(block);
  const level = input.spellLevel;
  if (!Number.isInteger(level) || level < base || level > SUMMON_MAX_SPELL_LEVEL) {
    throw new RangeError(`${block.name}: spell level must be ${base} to ${SUMMON_MAX_SPELL_LEVEL}, got ${level}`);
  }
  const v = input.variantId;

  // AC: printed base + the spell's level (+ the variant bonus, Celestial Defender).
  const acBonus = block.ac.variantBonus?.[v] ?? 0;
  const acComponents = [
    { label: 'Base', value: block.ac.base },
    { label: "Spell's level", value: level },
  ];
  if (block.ac.variantBonus) acComponents.push({ label: `${variant.label} bonus`, value: acBonus });
  const armorClass: Breakdown = {
    total: block.ac.base + level + acBonus,
    components: acComponents,
    note: `Printed: ${block.ac.printed}.`,
  };

  // HP: printed base + per-level amount for each spell level above the spell's own level.
  const hpBase = pickByVariant(block.hp.base, v);
  const steps = level - block.hp.aboveLevel;
  const hitPoints: Breakdown = {
    total: hpBase + block.hp.perLevel * steps,
    components: [
      { label: 'Base', value: hpBase },
      {
        label: `${block.hp.perLevel} x ${steps} spell level${steps === 1 ? '' : 's'} ${block.hp.aboveLevel > 0 ? `above ${block.hp.aboveLevel}` : 'in total'}`,
        value: block.hp.perLevel * steps,
      },
    ],
    note: `Printed: ${block.hp.printed}.`,
  };

  const speed = block.speeds
    .filter((s) => appliesToVariant(s, v))
    .map((s) => (s.mode === 'walk' ? `${s.feet} ft.` : `${s.mode[0]!.toUpperCase()}${s.mode.slice(1)} ${s.feet} ft.${s.hover ? ' (hover)' : ''}`))
    .join('; ');

  const abilities = (Object.keys(block.scores) as SummonAbilityKey[]).map((key) => ({
    key,
    score: block.scores[key],
    modifier: modifier(block.scores[key]),
    save: modifier(block.scores[key]),
  }));

  const damageTypeOf = (e: SummonAttackEntry): string => pickByVariant(e.damageType, v);

  const entries: ResolvedSummonEntry[] = block.entries
    .filter((e) => appliesToVariant(e, v))
    .map((e: SummonEntry): ResolvedSummonEntry => {
      const label = e.only && !(e.type === 'text' && e.hideOnlyLabel) ? `${e.name} (${onlyLabel(block, e.only)} Only)` : e.name;
      if (e.type === 'text') {
        const out: ResolvedSummonText = {
          type: 'text',
          section: e.section,
          label,
          text: e.text.replaceAll('{TYPE}', variant.label).replaceAll('{L}', String(level)).replaceAll('{DCN}', input.spellSaveDc ? ` (${input.spellSaveDc.total})` : '').replaceAll('{DC}', input.spellSaveDc ? String(input.spellSaveDc.total) : 'your spell save DC'),
        };
        if ((e.text.includes('{DC}') || e.text.includes('{DCN}')) && input.spellSaveDc) out.saveDc = input.spellSaveDc;
        if (e.multiattack) {
          const attacks = Math.floor(level / 2);
          out.attacks = {
            total: attacks,
            components: [{ label: `Spell level ${level} / 2, rounded down`, value: attacks }],
            note: 'Half this spell\'s level, rounded down.',
          };
        }
        return out;
      }
      return {
        type: 'attack',
        label,
        kindLabel: e.kindLabel,
        reach: e.reach,
        dice: e.dice,
        damageType: damageTypeOf(e),
        extra: e.extra,
        rider: e.rider,
        toHit: input.spellAttack,
        flatDamage: {
          total: e.flat + level,
          components: [
            { label: 'Printed bonus', value: e.flat },
            { label: "Spell's level", value: level },
          ],
          note: `Added to ${e.dice}.`,
        },
      };
    });

  const resist = block.resistances.filter((r) => appliesToVariant(r, v)).map((r) => r.text);
  const immuneDamage = block.immunities.damage.filter((r) => appliesToVariant(r, v)).map((r) => r.text);
  const immunities = [immuneDamage.join(', '), block.immunities.conditions.join(', ')].filter(Boolean).join('; ');

  return {
    block,
    variantId: v,
    variantLabel: variant.label,
    spellLevel: level,
    armorClass,
    hitPoints,
    speed,
    abilities,
    resistances: joinList(resist),
    immunities: immunities || 'None',
    senses: block.senses,
    languages: block.languages,
    entries,
    saveDc: input.spellSaveDc,
  };
}

/** Resolve by spell id (for example 'summon-fey'); undefined when the spell has no block here. */
export function resolveSummonForSpell(
  spellId: string,
  variantId: string,
  spellLevel: number,
  caster?: { spellAttack?: Breakdown; spellSaveDc?: Breakdown },
): ResolvedSummonSpirit | undefined {
  const block = summonSpiritForSpell(spellId);
  if (!block) return undefined;
  return resolveSummonSpirit({ blockId: block.id, variantId, spellLevel, spellAttack: caster?.spellAttack, spellSaveDc: caster?.spellSaveDc });
}

const SECTION_KEY = {
  traits: 'traits',
  actions: 'actions',
  'bonus-actions': 'bonusActions',
  reactions: 'reactions',
} as const;

function attackDescription(a: ResolvedSummonAttack): string {
  const flat = a.flatDamage.components.map((c) => c.value);
  const extra = a.extra ? ` plus ${a.extra} damage` : '';
  const rider = a.rider ? (a.rider.startsWith('and ') ? `, ${a.rider}` : `. ${a.rider}`) : '';
  return `${a.kindLabel}: Bonus equals your spell attack modifier, ${a.reach} Hit: ${a.dice} + ${flat[0]} + the spell's level ${a.damageType} damage${extra}${rider}`;
}

/**
 * The display model for the shared StatBlockView: every derived number (AC, HP,
 * attack bonus, damage, number of attacks, save DC) carries its breakdown.
 */
export function summonStatBlockModel(r: ResolvedSummonSpirit): StatBlockModel {
  const abilityKeys = Object.keys(ABILITY_NAMES) as Ability[];
  const modValue = (score: number, name: string): StatValue => {
    const mod = modifier(score);
    return {
      text: formatSigned(mod),
      breakdown: { total: mod, components: [{ label: `Score ${score}: (${score} - 10) / 2, rounded down`, value: mod }] },
      breakdownLabel: `${name} modifier`,
    };
  };
  const abilities = abilityKeys.map((key) => {
    const a = r.abilities.find((x) => x.key === key)!;
    const name = ABILITY_NAMES[key];
    return {
      key,
      name,
      score: String(a.score),
      mod: modValue(a.score, name),
      // The printed SAVE column equals the modifier: these spirits add no Proficiency Bonus.
      save: {
        text: formatSigned(a.save),
        breakdown: {
          total: a.save,
          components: [
            { label: 'Ability modifier', value: a.modifier },
            { label: 'Proficiency Bonus (not added to this block\'s saves)', value: 0 },
          ],
        },
        breakdownLabel: `${name} saving throw`,
      },
    };
  });

  const sections: Record<'traits' | 'actions' | 'bonusActions' | 'reactions', StatFeature[]> = {
    traits: [],
    actions: [],
    bonusActions: [],
    reactions: [],
  };
  for (const e of r.entries) {
    if (e.type === 'text') {
      const derived: StatFeature['derived'] = [];
      if (e.attacks) derived.push({ label: 'Attacks', value: { text: String(e.attacks.total), breakdown: e.attacks, breakdownLabel: 'Number of attacks' } });
      if (e.saveDc) derived.push({ label: 'Save DC', value: { text: String(e.saveDc.total), breakdown: e.saveDc, breakdownLabel: 'Spell save DC' } });
      sections[SECTION_KEY[e.section]].push({ name: e.label, description: e.text, derived });
    } else {
      const derived: StatFeature['derived'] = [];
      if (e.toHit) {
        derived.push({
          label: 'Attack bonus',
          value: { text: formatSigned(e.toHit.total), breakdown: e.toHit, breakdownLabel: 'Spell attack modifier' },
        });
      }
      derived.push({
        label: 'Damage',
        prefix: `${e.dice} + `,
        value: { text: String(e.flatDamage.total), breakdown: e.flatDamage, breakdownLabel: `${e.label} damage bonus` },
        suffix: ` ${e.damageType}${e.extra ? ` plus ${e.extra}` : ''}`,
      });
      sections.actions.push({ name: e.label, description: attackDescription(e), derived });
    }
  }

  const lines = [
    { label: 'Resistances', value: { text: r.resistances } },
    { label: 'Immunities', value: { text: r.immunities } },
    { label: 'Senses', value: { text: r.senses } },
    { label: 'Languages', value: { text: r.languages } },
    { label: 'CR', value: { text: 'None (XP 0; PB equals your Proficiency Bonus)' } },
  ].filter((l) => l.value.text !== 'None' || l.label === 'CR');

  return {
    name: r.block.name,
    subtitle: `${r.block.size} ${r.block.creatureType}, ${r.block.alignment}`,
    ac: { text: String(r.armorClass.total), breakdown: r.armorClass, breakdownLabel: 'Armor Class' },
    initiative: null,
    hp: { text: String(r.hitPoints.total), breakdown: r.hitPoints, breakdownLabel: 'Hit Points' },
    hpMax: r.hitPoints.total,
    speed: r.speed,
    abilities,
    lines,
    ...sections,
  };
}
