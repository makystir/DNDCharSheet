/**
 * Spell damage dice for the "Roll damage" button after a cast (player UX report O32).
 *
 * Reads only src/data/spell-damage.ts, which holds what the PHB 2024 spell text states (dice, type, the
 * extra dice per slot level above the spell's level, and the cantrip tiers at character levels 5, 11 and
 * 17). Spells that are not in that data, or whose scaling cannot be applied without a guess, return null
 * and get no button. Nothing is applied to hit points or targets; the player reads the result.
 *
 * Rules: PHB 2024 "Spell Descriptions": each spell's "Using a Higher-Level Spell Slot" and "Cantrip
 * Upgrade" text (Docs/PlayersHandbook.md); PHB 2024 "Spellcasting" (cantrip tiers use character level).
 */
import { SPELL_DAMAGE, SPELL_DAMAGE_UNPARSED } from '../data/spell-damage';
import { SPELL_DAMAGE_EXTRA } from '../data/spell-damage-extra';
import type { ExtraSpellDamage, ExtraVariant } from '../data/spell-damage-extra';
import type { DamageType } from '../data/damage-types';
import { getSpell } from '../data/spells';
import type { SpellData } from '../data/spells';
import type { Character } from '../types/character';
import { abilityModifier } from './abilities';
import type { Breakdown, BreakdownComponent } from './breakdown';
import { resolveClasses } from './classes';
import { rollDice } from './dice';
import { effectiveAbilityScores } from './feats';
import type { RNG } from './random';
import { classSpellcastingAbility, spellcastingAbility } from './spellcasting';
import { spellDamageModifiers } from './spell-damage-modifiers';
export interface DamagePart {
  /** Where these dice come from, e.g. 'Base' or 'Higher-level slot (level 5) x2'. */
  label: string;
  dice: string;
}
export interface PlanModifier {
  label: string;
  value: number;
  /** Every damage roll of the spell, or one damage roll only. */
  scope: 'every-roll' | 'one-roll';
}
export interface DamageHitPlan {
  type: DamageType;
  /** Names one of several separate rolls of the same spell, e.g. 'Beam 2'. Absent for an ordinary spell. */
  label?: string;
  /** Ability modifiers added to this roll, each its own row (class features, see spell-damage-modifiers.ts). */
  modifiers: PlanModifier[];
  /** Each source of dice, for the breakdown tooltip. */
  parts: DamagePart[];
  /** The dice to roll after merging parts with the same die size, e.g. ['10d6']. */
  dice: string[];
  /** Fixed amount of the spell itself, e.g. the +1 in Magic Missile's 1d4+1 (the modifiers are separate). */
  flat: number;
  /** Display text with the fixed amount and the modifiers, e.g. '10d6 Fire' or '1d10+4 Force'. */
  text: string;
}
/** What the player picks before rolling: the damage type, or the die of Toll the Dead. */
export interface SpellDamageChoices {
  type?: DamageType;
  variantId?: string;
}
/** The choices a plan offers, with the one in use. */
export interface PlanChoices {
  types?: DamageType[];
  type?: DamageType;
  variants?: ExtraVariant[];
  variantId?: string;
}
export interface ProjectilePlan {
  noun: 'beam' | 'dart' | 'ray';
  count: number;
  /** True when each one needs its own attack roll. */
  separateAttackRolls: boolean;
  /** How the count was reached (base plus the cantrip levels or slot levels). */
  breakdown: Breakdown;
}
export interface ExplodePlan {
  face: number;
  /** The most extra dice that may be added (the spellcasting ability modifier, minimum 0). */
  maxExtra: number;
  breakdown: Breakdown;
}
export interface LaterDamage {
  label: string;
  type: DamageType;
  /** The dice, e.g. '2d4 Acid'. */
  text: string;
}

export interface SpellDamagePlan {
  spellId: string;
  spellName: string;
  hits: DamageHitPlan[];
  /** All hits as one line, e.g. '2d10 Bludgeoning + 5d6 Cold'. */
  text: string;
  cite: string;
  /** Several beams, darts or rays, each its own damage roll (Eldritch Blast, Magic Missile, Scorching Ray). */
  projectiles?: ProjectilePlan;
  choices?: PlanChoices;
  /** Every modifier row that qualifies, zeros included: one amount per row, as added to one roll. */
  modifierBreakdown?: Breakdown;
  explode?: ExplodePlan;
  /** A reminder for a rule the roller does not apply (Chromatic Orb leaping). */
  note?: string;
  /** How the damage is delivered, in plain words: the attack roll or saving throw, and what a success does. */
  how?: string;
  /** Damage that comes later (a later turn or another trigger). It is listed but not rolled with the cast. */
  later?: LaterDamage[];
  /** The spellcasting ability modifier the spell adds to its damage (Spiritual Weapon, Flame Blade). */
  abilityMod?: Breakdown;
}
const DICE_TERM = /^(\d+)d(\d+)(?:\+(\d+))?$/;
function parseTerm(term: string): { count: number; sides: number; flat: number } | null {
  const m = DICE_TERM.exec(term);
  return m ? { count: Number(m[1]), sides: Number(m[2]), flat: m[3] ? Number(m[3]) : 0 } : null;
}
/** Merge parts that share a die size; the order of first appearance is kept. */
function mergeParts(parts: DamagePart[]): { dice: string[]; flat: number } | null {
  const counts = new Map<number, number>();
  let flat = 0;
  for (const part of parts) {
    const t = parseTerm(part.dice);
    if (!t) return null;
    counts.set(t.sides, (counts.get(t.sides) ?? 0) + t.count);
    flat += t.flat;
  }
  return { dice: [...counts].map(([sides, count]) => `${count}d${sides}`), flat };
}
/** Add `steps` copies of `extra` (e.g. '1d6') to a hit's parts. */
function scaled(extra: string, steps: number): string {
  const t = parseTerm(extra);
  return t ? `${t.count * steps}d${t.sides}` : extra;
}
function plural(n: number, noun: string): string {
  return n === 1 ? noun : `${noun}s`;
}

function hitText(dice: string[], fixed: number, type: DamageType): string {
  const sign = fixed > 0 ? `+${fixed}` : fixed < 0 ? `${fixed}` : '';
  return `${dice.join(' + ')}${sign} ${type}`;
}

/** The projectile count and how it was reached, from the book's wording (see data/spell-damage-extra.ts). */
function projectilePlan(
  spell: SpellData,
  data: ExtraSpellDamage,
  slotLevel: number,
  characterLevel: number,
): ProjectilePlan | undefined {
  const p = data.projectiles;
  if (!p) return undefined;
  const components: BreakdownComponent[] = [{ label: `Base ${plural(p.base, p.noun)}`, value: p.base }];
  for (const l of p.cantripLevels ?? []) {
    components.push({ label: `Character level ${l}+ (one more)`, value: characterLevel >= l ? 1 : 0 });
  }
  if (p.perSlotLevelAbove) {
    components.push({
      label: `Slot level ${slotLevel} is ${slotLevel - spell.level} above level ${spell.level} (one more each)`,
      value: slotLevel - spell.level,
    });
  }
  const total = components.reduce((s, c) => s + c.value, 0);
  return { noun: p.noun, count: total, separateAttackRolls: p.separateAttackRolls, breakdown: { total, components } };
}

/** The most extra dice Sorcerous Burst may add: the spellcasting ability modifier (minimum 0). */
function explodePlan(data: ExtraSpellDamage, character: Character | undefined): ExplodePlan | undefined {
  if (!data.explode) return undefined;
  let mod = 0;
  let label = 'Spellcasting ability mod';
  if (character) {
    const entry = resolveClasses(character).find((c) => c.data.id === 'sorcerer')?.entry;
    const ability = (entry && classSpellcastingAbility(entry)) ?? 'cha';
    mod = abilityModifier(effectiveAbilityScores(character)[ability]);
    label = `${ability[0].toUpperCase()}${ability.slice(1)} mod (spellcasting ability)`;
  }
  const components: BreakdownComponent[] = [{ label, value: mod }];
  if (mod < 0) components.push({ label: 'Minimum 0', value: -mod });
  return { face: data.explode.face, maxExtra: Math.max(0, mod), breakdown: { total: Math.max(0, mod), components } };
}

/** One damage roll of a spell in data/spell-damage-extra.ts, before the parts are merged. */
interface ExtraHitSpec {
  label?: string;
  dice: string;
  type: DamageType;
  upcast?: { perSlotLevel: string; fromLevel: number };
  later: boolean;
}

/** The spellcasting ability modifier a spell adds to its damage: from the class whose list has the spell. */
function spellAbilityMod(spell: SpellData, character: Character): { label: string; value: number } {
  const scores = effectiveAbilityScores(character);
  const entry = resolveClasses(character).find(
    (c) => (spell.classes as readonly string[]).includes(c.data.id) && classSpellcastingAbility(c.entry) !== undefined,
  )?.entry;
  const ability = (entry && classSpellcastingAbility(entry)) ?? spellcastingAbility(character);
  if (!ability) return { label: 'Spellcasting ability mod', value: 0 };
  return { label: `${ability[0].toUpperCase()}${ability.slice(1)} mod (spellcasting ability)`, value: abilityModifier(scores[ability]) };
}

/** The plan for a spell in data/spell-damage-extra.ts (several projectiles, or a type or die the player picks). */
function extraPlan(
  spell: SpellData,
  data: ExtraSpellDamage,
  slotLevel: number,
  characterLevel: number,
  character: Character | undefined,
  choice: SpellDamageChoices | undefined,
): SpellDamagePlan {
  const cast = Math.max(slotLevel, spell.level);
  const variant = data.variants?.find((v) => v.id === choice?.variantId) ?? data.variants?.[0];
  const type: DamageType =
    data.type ?? (data.typeChoices?.find((t) => t === choice?.type) ?? (data.typeChoices as DamageType[])[0]);
  // Tiers replace the base dice from a level on: the slot level for a spell, the character level for a cantrip.
  const tierLevel = spell.level === 0 ? characterLevel : cast;
  const tier = [...(data.tiers ?? [])].filter((t) => tierLevel >= t.fromLevel).sort((a, b) => b.fromLevel - a.fromLevel)[0];
  const baseDice = variant?.dice ?? tier?.dice ?? data.dice;
  const baseLabel = tier ? `Base (${spell.level === 0 ? `character level ${tier.fromLevel}+` : `level ${tier.fromLevel}+ slot`})` : 'Base';
  const specs: ExtraHitSpec[] = [
    { label: data.label, dice: data.flat ? `${baseDice}+${data.flat}` : baseDice, type, upcast: data.upcast, later: false },
    ...(data.moreHits ?? []).map((h) => ({ ...h, type: h.type === 'same' ? type : h.type, later: h.later === true })),
  ];
  const build = (spec: ExtraHitSpec, first: boolean) => {
    const parts: DamagePart[] = [{ label: first ? baseLabel : 'Base', dice: spec.dice }];
    if (spell.level > 0 && spec.upcast && cast >= spec.upcast.fromLevel) {
      const steps = cast - spec.upcast.fromLevel + 1;
      parts.push({
        label: `Level ${cast} slot (+${spec.upcast.perSlotLevel} x${steps})`,
        dice: scaled(spec.upcast.perSlotLevel, steps),
      });
    }
    if (first && spell.level === 0 && data.cantripScaling) {
      const steps = data.cantripScaling.atLevels.filter((l) => characterLevel >= l).length;
      const step = variant?.dice ?? data.cantripScaling.dicePerStep;
      if (steps > 0) {
        parts.push({ label: `Cantrip upgrade, level ${characterLevel} (+${step} x${steps})`, dice: scaled(step, steps) });
      }
    }
    return { spec, parts, merged: mergeParts(parts) as { dice: string[]; flat: number } };
  };
  const built = specs.map((s, i) => build(s, i === 0));
  const projectiles = projectilePlan(spell, data, cast, characterLevel);
  const count = projectiles?.count ?? 1;
  const noun = data.projectiles ? data.projectiles.noun[0].toUpperCase() + data.projectiles.noun.slice(1) : '';
  const mod = data.abilityMod && character ? spellAbilityMod(spell, character) : undefined;
  const hits: DamageHitPlan[] = [];
  const later: LaterDamage[] = [];
  for (const b of built) {
    if (b.spec.later) {
      later.push({ label: b.spec.label ?? '', type: b.spec.type, text: hitText(b.merged.dice, b.merged.flat, b.spec.type) });
      continue;
    }
    const isFirst = b === built[0];
    for (let i = 0; i < (isFirst ? count : 1); i += 1) {
      const label = projectiles && isFirst ? `${noun} ${i + 1}` : b.spec.label;
      hits.push({
        type: b.spec.type,
        ...(label ? { label } : {}),
        modifiers: isFirst && mod ? [{ label: mod.label, value: mod.value, scope: 'every-roll' }] : [],
        parts: b.parts,
        dice: b.merged.dice,
        flat: b.merged.flat,
        text: hitText(b.merged.dice, b.merged.flat, b.spec.type),
      });
    }
  }
  return {
    spellId: spell.id,
    spellName: spell.name,
    hits,
    text: '',
    cite: data.cite,
    ...(projectiles ? { projectiles } : {}),
    choices: {
      ...(data.typeChoices ? { types: [...data.typeChoices], type } : {}),
      ...(data.variants ? { variants: data.variants, variantId: variant?.id } : {}),
    },
    ...(data.explode ? { explode: explodePlan(data, character) } : {}),
    ...(data.note ? { note: data.note } : {}),
    ...(data.how ? { how: data.how } : {}),
    ...(later.length > 0 ? { later } : {}),
    ...(mod ? { abilityMod: { total: mod.value, components: [{ label: mod.label, value: mod.value }] } } : {}),
  };
}
/** Add the class-feature modifier rows to every hit and rebuild the display text. */
function withModifiers(plan: SpellDamagePlan, character: Character | undefined): SpellDamagePlan {
  if (character) {
    const rows = spellDamageModifiers(character, plan.spellId, plan.hits.map((h) => h.type));
    for (const row of rows) {
      for (const i of row.hitIndexes) plan.hits[i].modifiers.push({ label: row.label, value: row.value, scope: row.scope });
    }
    if (rows.length > 0) {
      const total = rows.reduce((s, r) => s + r.value, 0);
      plan.modifierBreakdown = { total, components: rows.map((r) => ({ label: r.label, value: r.value })) };
    }
  }
  for (const h of plan.hits) {
    const mods = h.modifiers.reduce((s, m) => s + m.value, 0);
    h.text = hitText(h.dice, h.flat + mods, h.type);
  }
  const n = plan.hits.length;
  if (plan.projectiles) {
    // The last roll carries only the modifiers that apply to every roll; the first may carry one-roll amounts.
    const shown = n > 1 ? plan.hits[n - 1] : plan.hits[0];
    plan.text = `${n} ${plural(n, plan.projectiles.noun)}: ${shown.text} each`;
  } else {
    plan.text = plan.hits.map((h) => h.text).join(' + ');
  }
  return plan;
}

/**
 * The plan for one projectile on its own (a beam that needs its own attack roll). Amounts that apply to every
 * roll stay; amounts the book gives to one roll only (Elemental Affinity, Radiant Soul, Empowered Evocation) go
 * to the first projectile rolled, so oneRollTaken says whether an earlier one already took them.
 */
export function singleHitPlan(plan: SpellDamagePlan, index: number, oneRollTaken: boolean): SpellDamagePlan {
  const hit = plan.hits[index];
  const own = hit.modifiers.filter((m) => m.scope === 'every-roll');
  const once = plan.hits[0].modifiers.filter((m) => m.scope === 'one-roll');
  const modifiers = oneRollTaken ? own : [...own, ...once.map((m) => ({ ...m }))];
  const mods = modifiers.reduce((s, m) => s + m.value, 0);
  const single: DamageHitPlan = { ...hit, modifiers, text: hitText(hit.dice, hit.flat + mods, hit.type) };
  return { ...plan, hits: [single], text: single.text, projectiles: undefined, modifierBreakdown: undefined };
}


/**
 * The dice a spell deals when cast with a slot of `slotLevel` (ignored for a cantrip) by a character of
 * `characterLevel`. Null when the spell has no extractable damage or scaling that cannot be placed.
 *
 * With `character`, class-feature modifiers (Agonizing Blast, Potent Spellcasting, Empowered Evocation,
 * Elemental Affinity, Radiant Soul) are added as labelled rows. `choice` picks the damage type of Chromatic Orb
 * and Sorcerous Burst, or the die of Toll the Dead.
 */
export function damageDiceFor(
  spellId: string,
  slotLevel: number,
  characterLevel: number,
  character?: Character,
  choice?: SpellDamageChoices,
): SpellDamagePlan | null {
  const spell = getSpell(spellId);
  if (!spell) return null;
  const extra = SPELL_DAMAGE_EXTRA[spellId];
  if (extra) return withModifiers(extraPlan(spell, extra, slotLevel, characterLevel, character, choice), character);
  const data = SPELL_DAMAGE[spellId];
  if (!data) return null;
  const hits: DamageHitPlan[] = [];
  for (const hit of data.hits) {
    const parts: DamagePart[] = [{ label: 'Base', dice: hit.dice }];
    if (spell.level > 0 && data.upcast && slotLevel >= data.upcast.fromLevel) {
      const target = data.upcast.type ?? (data.hits.length === 1 ? hit.type : undefined);
      if (target === undefined) return null;
      if (target === hit.type) {
        const steps = slotLevel - data.upcast.fromLevel + 1;
        parts.push({
          label: `Level ${slotLevel} slot (+${data.upcast.perSlotLevel} x${steps})`,
          dice: scaled(data.upcast.perSlotLevel, steps),
        });
      }
    }
    if (spell.level === 0 && data.cantripScaling) {
      if (data.hits.length > 1) return null;
      const steps = data.cantripScaling.atLevels.filter((l) => characterLevel >= l).length;
      if (steps > 0) {
        parts.push({
          label: `Cantrip upgrade, level ${characterLevel} (+${data.cantripScaling.dicePerStep} x${steps})`,
          dice: scaled(data.cantripScaling.dicePerStep, steps),
        });
      }
    }
    const merged = mergeParts(parts);
    if (!merged) return null;
    hits.push({
      type: hit.type,
      modifiers: [],
      parts,
      dice: merged.dice,
      flat: merged.flat,
      text: hitText(merged.dice, merged.flat, hit.type),
    });
  }
  return withModifiers({ spellId, spellName: spell.name, hits, text: '', cite: data.cite }, character);
}

/** True when the spell has damage data the roller can use (not absent, not in the unparsed list). */
export function hasSpellDamage(spellId: string): boolean {
  if (spellId in SPELL_DAMAGE_EXTRA) return true;
  return spellId in SPELL_DAMAGE && !SPELL_DAMAGE_UNPARSED.some((u) => u.spellId === spellId);
}

export interface RolledHit {
  type: DamageType;
  label?: string;
  /** The dice faces, or empty when the player typed the dice total from physical dice. */
  rolls: number[];
  /** Sum of the dice, before the fixed amount. */
  diceTotal: number;
  flat: number;
  /** The class-feature modifiers added to this roll. */
  modifiers: PlanModifier[];
  total: number;
}

export interface RolledSpellDamage {
  hits: RolledHit[];
  /** Sum of every die rolled, before fixed amounts. */
  diceTotal: number;
  total: number;
  /** One row per damage roll, then one row per modifier, for the breakdown tooltip. */
  breakdown: Breakdown;
  /** One line for the roll history, e.g. '10d6 Fire: 4 + 2 + ... = 35'. */
  detail: string;
}

/** One hit's result: the faces rolled, or only the dice total when typed from physical dice. */
export interface HitDice {
  rolls?: number[];
  diceTotal: number;
}

const hitName = (h: { label?: string; type: DamageType }): string => `${h.label ? `${h.label} ` : ''}${h.type}`;

/** Build the roll record from the dice of each hit, in plan order (app-rolled faces or typed totals). */
export function resolveSpellDamage(plan: SpellDamagePlan, dice: HitDice[]): RolledSpellDamage {
  const hits: RolledHit[] = plan.hits.map((h, i) => {
    const d = dice[i] ?? { diceTotal: 0 };
    const mods = h.modifiers.reduce((s, m) => s + m.value, 0);
    return {
      type: h.type,
      ...(h.label ? { label: h.label } : {}),
      rolls: d.rolls ?? [],
      diceTotal: d.diceTotal,
      flat: h.flat,
      modifiers: h.modifiers,
      total: d.diceTotal + h.flat + mods,
    };
  });
  const components: BreakdownComponent[] = [];
  plan.hits.forEach((h, i) => {
    const sources = h.parts.map((p) => `${p.label} ${p.dice}`).join(' + ');
    const faces = hits[i].rolls.length > 0 ? `rolled ${hits[i].rolls.join(' + ')}` : `dice total ${hits[i].diceTotal}`;
    components.push({ label: `${hitName(h)}: ${sources} (${faces})`, value: hits[i].diceTotal + hits[i].flat });
    for (const m of h.modifiers) {
      components.push({ label: plan.hits.length > 1 ? `${h.label ?? h.type}: ${m.label}` : m.label, value: m.value });
    }
  });
  const total = hits.reduce((sum, h) => sum + h.total, 0);
  const diceTotal = hits.reduce((sum, h) => sum + h.diceTotal, 0);
  const detail = plan.hits
    .map((h, i) => {
      const fixed = hits[i].total - hits[i].diceTotal;
      const faces = `${hits[i].rolls.length > 0 ? hits[i].rolls.join(' + ') : hits[i].diceTotal}${fixed ? ` ${fixed > 0 ? '+' : '-'}${Math.abs(fixed)}` : ''}`;
      return `${h.label ? `${h.label} ` : ''}${h.text}: ${faces} = ${hits[i].total}`;
    })
    .join('; ');
  return { hits, diceTotal, total, breakdown: { total, components }, detail };
}

/** Roll one hit's dice; with `explode`, a die showing the top face adds another die, up to `maxExtra` extra dice. */
function rollHit(dice: string[], explode: ExplodePlan | undefined, rng: RNG): number[] {
  const rolls = dice.flatMap((d) => rollDice(d, rng).rolls);
  if (!explode) return rolls;
  let pending = rolls.filter((r) => r === explode.face).length;
  let extra = 0;
  while (pending > 0 && extra < explode.maxExtra) {
    const r = rollDice(`1d${explode.face}`, rng).rolls[0];
    rolls.push(r);
    extra += 1;
    pending += r === explode.face ? 0 : -1;
  }
  return rolls;
}

/** Roll every die in the plan with the injected RNG. */
export function rollSpellDamage(plan: SpellDamagePlan, rng: RNG): RolledSpellDamage {
  const dice = plan.hits.map((h) => {
    const rolls = rollHit(h.dice, plan.explode, rng);
    return { rolls, diceTotal: rolls.reduce((a, b) => a + b, 0) };
  });
  return resolveSpellDamage(plan, dice);
}
