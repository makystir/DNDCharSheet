/**
 * Damage riders for the weapon "Roll damage" button (player UX report O34).
 *
 * `riderOptions` lists the riders (data/damage-riders.ts) this character has reached; the player ticks the
 * ones that apply, and `rollWeaponDamageWithRiders` rolls them with the weapon's dice as one result with a
 * labelled breakdown. Nothing here decides whether a rider's condition is met, and nothing is applied to a
 * target or to hit points.
 *
 * Rules: PHB 2024 "Critical Hit" (Docs/PlayersHandbook.md L20858-20859): a Critical Hit rolls ALL of the
 * attack's damage dice twice, so rider dice are doubled and flat amounts are not.
 */
import type { Character } from '../types/character';
import { DAMAGE_RIDERS } from '../data/damage-riders';
import type { DamageRider } from '../data/damage-riders';
import type { Breakdown, BreakdownComponent } from './breakdown';
import { abilityModifier, proficiencyBonus } from './abilities';
import { martialArtsDieSize, monkLevel, rageDamageForLevel } from './attack-effects';
import { getManeuver } from '../data/maneuvers';
import { hasInvocation } from './pact-tome';
import { entrySubclass, resolveClasses } from './classes';
import { characterFeats, effectiveAbilityScores } from './feats';
import { characterResources } from './resources';
import { trackedEffects } from './combat-effects';
import { rollDice } from './dice';
import type { RNG } from './random';
import { doubleDice, rollWeaponDamage } from './attacks';
import type { WeaponDamage } from './attacks';

export interface RiderOption {
  rider: DamageRider;
  /** Dice to roll for this rider ('' when it only adds a flat amount). */
  dice: string;
  /** Fixed amount added (0 when the rider is dice only). */
  flat: number;
  /** The amount alone, e.g. '3d6' or '2'. */
  amount: string;
  /** Text for the chip, e.g. '+3d6 Sneak Attack'. */
  text: string;
  /** The class level the amount was read at, and which class (for the tooltip). */
  levelNote: string;
  /** Why it cannot be ticked now; absent when it can. */
  disabledReason?: string;
  /** True for a rider that adds no damage and is shown as a note only (Hill's Tumble). */
  noteOnly: boolean;
  /** Names the source of a flat amount for the damage breakdown, e.g. 'Proficiency Bonus (level 5)'. */
  flatLabel?: string;
  /** The side effect printed with the rider (Speed reduced, target Prone). Shown next to the result, never applied. */
  effectNote?: string;
  /** A number the form adds, with its breakdown (Necrotic Shroud save DC, Inner Radiance end-of-turn damage). */
  extra?: { label: string; value: number; breakdown: Breakdown; text: string };
  /** True for a rider whose damage goes to a second creature and is not added to the attack's total (Sweeping Attack). */
  separate: boolean;
  /** Names every part of the amount for the tooltip, e.g. 'Superiority die 1d8 (Fighter level 3)'. Absent for a plain dice amount. */
  amountNote?: string;
  /**
   * Set when ticking spends uses of a resource (decision A4). remaining is what is left now. emptyReason
   * is a plain explanation, present when too few uses are left to spend (the rider is then unavailable unless
   * its use was already spent by ticking it).
   */
  spend?: { resourceId: string; amount: number; name: string; remaining: number; max: number; text: string; emptyReason?: string };
}

function amountAt<T>(rows: ReadonlyArray<readonly [number, T]>, level: number): T | undefined {
  let found: T | undefined;
  for (const [from, value] of rows) if (level >= from) found = value;
  return found;
}

/** The context of the attack the riders are listed for: what kind of attack it is and what is known about the weapon. */
export interface RiderContext {
  attack: 'weapon' | 'unarmed' | 'beast';
  /** The weapon has the Heavy property. */
  heavy?: boolean;
  /** The weapon is the character's Pact of the Blade weapon. */
  pactWeapon?: boolean;
  /** The attack roll uses Strength (not Dexterity or Charisma), for Berserker Frenzy. */
  strength?: boolean;
}

function matchesContext(appliesTo: NonNullable<DamageRider['appliesTo']>, ctx: RiderContext | undefined): boolean {
  if (!ctx) return false;
  if (appliesTo.attack && appliesTo.attack !== ctx.attack) return false;
  if (appliesTo.heavy && !ctx.heavy) return false;
  if (appliesTo.pactWeapon && !ctx.pactWeapon) return false;
  if (appliesTo.strength && !ctx.strength) return false;
  return true;
}

const ABILITY_WORD = { int: 'Intelligence', wis: 'Wisdom', str: 'Strength', dex: 'Dexterity' } as const;
const signed = (n: number) => (n < 0 ? `${n}` : `+${n}`);

/** Where the rider's amount comes from: the owning class (name and level), or text for a feat or invocation. */
interface AmountSource {
  className: string;
  level: number;
  /** Used instead of '<class> level <n>' when there is no class (feat, invocation). */
  levelNote?: string;
}

function option(character: Character, rider: DamageRider, src: AmountSource, active: boolean): RiderOption | null {
  const { className, level } = src;
  let dice = '';
  let flat = 0;
  let flatLabel: string | undefined;
  let amountNote: string | undefined;
  const amount = rider.amount;
  const classLevel = `${className} level ${level}`;
  if (amount.kind === 'dice') {
    const d = amountAt(amount.byLevel, level);
    if (!d) return null;
    dice = d;
  } else if (amount.kind === 'flat') {
    const f = amountAt(amount.byLevel, level);
    if (f === undefined) return null;
    flat = f;
  } else if (amount.kind === 'class-level') {
    flat = level;
  } else if (amount.kind === 'proficiency-bonus') {
    flat = proficiencyBonus(level); // `level` is the total character level for this kind
  } else if (amount.kind === 'half-level-dice') {
    // Zealot Divine Fury (PHB L2645): 1d6 plus half your Barbarian level, rounded down.
    dice = amount.dice;
    flat = Math.floor(level / 2);
    flatLabel = `half of ${className} level ${level}, rounded down`;
    amountNote = `${dice} + ${flat} (half of ${classLevel}, rounded down)`;
  } else if (amount.kind === 'rage-dice') {
    // Berserker Frenzy (PHB L2563): a number of dice equal to your Rage Damage bonus (Barbarian Features table).
    const n = rageDamageForLevel(level);
    dice = `${n}${amount.die}`;
    amountNote = `Rage Damage bonus +${n} = ${dice} (${classLevel})`;
  } else if (amount.kind === 'pool-die') {
    // One die of the pool this rider spends, at its current size (Superiority Die, Psionic Energy Die).
    const pool = characterResources(character).find((r) => r.id === rider.spends?.resourceId);
    if (!pool?.dieSize) return null;
    dice = `1d${pool.dieSize}`;
    const dieName = (pool.uses.unit?.[0] ?? 'Die').replace(/ Die$/, ' die');
    amountNote = `${dieName} ${dice} (${classLevel})`;
    if (amount.ability) {
      flat = abilityModifier(effectiveAbilityScores(character)[amount.ability]);
      flatLabel = `${ABILITY_WORD[amount.ability]} modifier`;
      amountNote += ` ${signed(flat)} (${flatLabel})`;
    }
  } else if (amount.kind === 'martial-arts-die') {
    const size = martialArtsDieSize(monkLevel(character));
    if (size === 0) return null;
    dice = `1d${size}`;
    amountNote = `Martial Arts die ${dice} (Monk level ${monkLevel(character)})`;
    if (amount.ability) {
      flat = abilityModifier(effectiveAbilityScores(character)[amount.ability]);
      flatLabel = `${ABILITY_WORD[amount.ability]} modifier`;
      amountNote += ` ${signed(flat)} (${flatLabel})`;
    }
  }
  const noteOnly = amount.kind === 'note';
  const plus = noteOnly ? '' : `${dice}${dice && flat !== 0 ? signed(flat) : dice ? '' : flat}`;
  return {
    rider,
    dice,
    flat,
    amount: plus,
    text: noteOnly ? rider.label : `+${plus} ${rider.label}`,
    levelNote: src.levelNote ?? (className ? classLevel : amount.kind === 'proficiency-bonus' ? `character level ${level}` : 'the spell text'),
    disabledReason: rider.requires && !active ? rider.requires.hint : undefined,
    noteOnly,
    separate: Boolean(rider.separate),
    ...(amount.kind === 'proficiency-bonus' ? { flatLabel: `Proficiency Bonus (level ${level})` } : flatLabel ? { flatLabel } : {}),
    ...(amountNote ? { amountNote } : {}),
    ...(rider.effectNote ? { effectNote: rider.effectNote } : {}),
  };
}/** The Charisma save DC and the end-of-turn damage printed for the Aasimar forms (PHB L8024-8028), with breakdowns. */
function formExtra(rider: DamageRider, character: Character): RiderOption['extra'] {
  const pb = proficiencyBonus(character.level);
  if (rider.formEffect === 'necrotic-shroud-save') {
    const cha = abilityModifier(effectiveAbilityScores(character).cha);
    const total = 8 + cha + pb;
    return {
      label: 'Frightened save DC',
      value: total,
      text: 'Creatures other than your allies within 10 feet: Charisma save or Frightened until the end of your next turn.',
      breakdown: {
        total,
        components: [
          { label: 'Base', value: 8 },
          { label: 'Charisma modifier', value: cha },
          { label: 'Proficiency Bonus', value: pb },
        ],
      },
    };
  }
  if (rider.formEffect === 'maneuver-save-dc') {
    // Battle Master (PHB L4243): DC 8 + your Strength or Dexterity modifier (your choice) + Proficiency Bonus. The higher one is shown.
    const scores = effectiveAbilityScores(character);
    const str = abilityModifier(scores.str);
    const dex = abilityModifier(scores.dex);
    const useDex = dex > str;
    const mod = useDex ? dex : str;
    const total = 8 + mod + pb;
    const save = rider.maneuverId ? getManeuver(rider.maneuverId)?.save : undefined;
    return {
      label: 'Save DC',
      value: total,
      text: `${save === 'wis' ? 'Wisdom' : 'Strength'} saving throw. You choose Strength or Dexterity for the DC; the higher of the two is shown.`,
      breakdown: {
        total,
        components: [
          { label: 'Base', value: 8 },
          { label: `${useDex ? 'Dexterity' : 'Strength'} modifier (the higher of Strength and Dexterity)`, value: mod },
          { label: 'Proficiency Bonus', value: pb },
        ],
      },
    };
  }
  if (rider.formEffect === 'inner-radiance-aura') {
    return {
      label: 'End of your turn, Radiant damage',
      value: pb,
      text: 'At the end of each of your turns, each creature within 10 feet takes this Radiant damage.',
      breakdown: { total: pb, components: [{ label: 'Proficiency Bonus', value: pb }] },
    };
  }
  return undefined;
}
/** Attach the resource a rider spends, with what is left and a plain reason when it cannot be paid. */
function withSpend(opt: RiderOption, character: Character): RiderOption {
  const spends = opt.rider.spends;
  if (!spends) return opt;
  const state = characterResources(character).find((r) => r.id === spends.resourceId);
  const remaining = state?.remaining ?? 0;
  const max = state?.max ?? 0;
  const uses = spends.amount === 1 ? '1 use' : `${spends.amount} uses`;
  return {
    ...opt,
    spend: {
      resourceId: spends.resourceId,
      amount: spends.amount,
      name: spends.name,
      remaining,
      max,
      text: `Spends ${uses} of ${spends.name} (${remaining} of ${max} left)`,
      ...(remaining < spends.amount
        ? { emptyReason: `No ${spends.name} uses left. They come back after a Long Rest.` }
        : {}),
    },
  };
}
/** The riders this character can tick: reached class, species, feat and invocation features, plus Hex and Hunter's Mark while tracked. */
export function riderOptions(character: Character, ctx?: RiderContext): RiderOption[] {
  const effects = trackedEffects(character);
  const out: RiderOption[] = [];
  const maneuvers = character.classChoices?.['fighter.maneuvers'] ?? [];
  for (const rider of DAMAGE_RIDERS) {
    // A Wild Shape Beast attack takes only the riders that name it (Primal Strike, Improved Lunar Radiance, PHB L3728, L3980).
    if (ctx?.attack === 'beast') {
      if (!rider.appliesTo?.beastForm) continue;
    } else if (rider.appliesTo?.beastForm === 'only') {
      continue;
    } else if (rider.appliesTo && (rider.appliesTo.attack || rider.appliesTo.heavy || rider.appliesTo.pactWeapon || rider.appliesTo.strength) && !matchesContext(rider.appliesTo, ctx)) {
      continue;
    }
    if (rider.maneuverId && !maneuvers.includes(rider.maneuverId)) continue;
    if (rider.classId && rider.featureName) {
      for (const { entry, data } of resolveClasses(character)) {
        if (data.id !== rider.classId) continue;
        const subclass = entrySubclass(entry);
        if (rider.subclassId && subclass?.id !== rider.subclassId) continue;
        // A rider named for a subclass looks only at that subclass, so a base class feature with the same name is not mistaken for it.
        const features = rider.subclassId ? (subclass?.features ?? []) : [...data.features, ...(subclass?.features ?? [])];
        const reached = features.some((f) => f.name === rider.featureName && f.level <= entry.level);
        if (!reached) continue;
        const active = rider.requires?.featureId ? effects.some((e) => e.featureId === rider.requires?.featureId) : true;
        const opt = option(character, rider, { className: data.name, level: entry.level }, active);
        if (opt) {
          const extra = formExtra(rider, character);
          out.push(withSpend({ ...opt, ...(extra ? { extra } : {}) }, character));
        }
        break;
      }
    } else if (rider.species) {
      const sel = character.species;
      if (!sel || sel.id !== rider.species.id || character.level < (rider.species.minLevel ?? 1)) continue;
      if (rider.species.choice && sel[rider.species.choice.field] !== rider.species.choice.value) continue;
      // A form rider shows only while its form is tracked (like Hex), so the other two forms stay out of the list.
      const formActive = rider.requires?.featureId ? effects.some((e) => e.featureId === rider.requires?.featureId) : true;
      if (rider.requires?.featureId && !formActive) continue;
      const opt = option(character, rider, { className: '', level: character.level }, formActive);
      if (!opt) continue;
      const extra = formExtra(rider, character);
      out.push(withSpend({ ...opt, ...(extra ? { extra } : {}) }, character));
    } else if (rider.featId) {
      if (!characterFeats(character).some((f) => f.featId === rider.featId)) continue;
      const opt = option(character, rider, { className: '', level: character.level, levelNote: `the ${rider.label} feat` }, true);
      if (opt) out.push(withSpend(opt, character));
    } else if (rider.invocationId) {
      if (!hasInvocation(character, rider.invocationId)) continue;
      const opt = option(character, rider, { className: '', level: character.level, levelNote: 'the invocation text' }, true);
      if (opt) out.push(withSpend(opt, character));
    } else if (rider.requires?.spellId) {
      if (!effects.some((e) => e.spellId === rider.requires?.spellId)) continue;
      const opt = option(character, rider, { className: '', level: 1 }, true);
      if (!opt) continue;
      // A class feature that changes the spell's die (Foe Slayer: Hunter's Mark d10 at Ranger level 20).
      const up = rider.upgrade;
      const owner = up ? resolveClasses(character).find(({ entry, data }) => data.id === up.classId && [...data.features, ...(entrySubclass(entry)?.features ?? [])].some((f) => f.name === up.featureName && f.level <= entry.level)) : undefined;
      out.push(
        up && owner
          ? { ...opt, dice: up.dice, amount: up.dice, text: `+${up.dice} ${rider.label}`, levelNote: `${owner.data.name} level ${owner.entry.level}: ${up.featureName}` }
          : opt,
      );
    }
  }
  return out;
}
export interface RiderRollPart {
  label: string;
  /** The dice rolled ('' for a flat amount). */
  dice: string;
  rolls: number[];
  flat: number;
  total: number;
  /** Names the flat amount in the breakdown when it is not a plain bonus. */
  flatLabel?: string;
}

export interface RolledWithRiders {
  total: number;
  diceTotal: number;
  parts: RiderRollPart[];
  /** Damage dealt to a second creature (Sweeping Attack). Rolled here but not part of the total. */
  separate: RiderRollPart[];
  breakdown: Breakdown;
  /** One line, e.g. '1d6: 4 + 3 (Dagger) + 3d6: 2 + 5 + 6 (Sneak Attack)'. */
  detail: string;
}

const partLine = (p: RiderRollPart) =>
  `${p.dice ? `${p.dice}: ${p.rolls.join(' + ')}` : ''}${p.flat !== 0 ? `${p.dice ? ' ' : ''}${p.flat > 0 ? '+' : '-'} ${Math.abs(p.flat)}` : ''} (${p.label})`;

/** Roll the weapon's damage and every ticked rider. A Critical Hit doubles all dice (PHB), never flat amounts. */
export function rollWeaponDamageWithRiders(
  weaponName: string,
  damage: WeaponDamage,
  critical: boolean,
  riders: readonly RiderOption[],
  rng: RNG,
): RolledWithRiders {
  const weapon = rollWeaponDamage(damage, critical, rng);
  const parts: RiderRollPart[] = [
    { label: weaponName, dice: weapon.dice, rolls: weapon.rolls, flat: weapon.flat, total: weapon.total },
  ];
  const separate: RiderRollPart[] = [];
  for (const r of riders.filter((o) => !o.noteOnly)) {
    // Damage to a second creature is its own roll, not part of the attack's damage, so a Critical Hit does not double it.
    const dice = r.dice && critical && !r.separate ? doubleDice(r.dice) : r.dice;
    const rolled = dice ? rollDice(dice, rng) : { rolls: [] as number[], total: 0 };
    const part: RiderRollPart = { label: r.rider.label, dice, rolls: rolled.rolls, flat: r.flat, total: rolled.total + r.flat, ...(r.flatLabel ? { flatLabel: r.flatLabel } : {}) };
    (r.separate ? separate : parts).push(part);
  }
  const components: BreakdownComponent[] = [];
  for (const p of parts) {
    const diceTotal = p.total - p.flat;
    const diceLabel = p.rolls.length > 0 ? `${p.dice} [${p.rolls.join(' + ')}]` : p.dice;
    if (p.dice) components.push({ label: `${p.label} ${diceLabel}`, value: diceTotal });
    // A named modifier is shown even when it is 0, so every part of the total stays visible.
    if (p.flat !== 0 || !p.dice || p.flatLabel !== undefined) components.push({ label: `${p.label} ${p.flatLabel ?? (p.dice ? 'bonus' : 'flat')}`, value: p.flat });
  }
  const total = parts.reduce((sum, p) => sum + p.total, 0);
  const diceTotal = parts.reduce((sum, p) => sum + (p.total - p.flat), 0);
  const detail = [...parts.map(partLine), ...separate.map((p) => `second creature: ${partLine(p)}`)].join(' + ');
  return { total, diceTotal, parts, separate, breakdown: { total, components }, detail };
}

const amountForRoll = (r: RiderOption, critical: boolean) =>
  `${r.dice ? (critical && !r.separate ? doubleDice(r.dice) : r.dice) : ''}${r.dice && r.flat > 0 ? '+' : ''}${r.flat !== 0 ? r.flat : ''}`;

/** What to roll with physical dice, e.g. '1d6+3 Slashing + 3d6 Sneak Attack'. */
export function riderRollText(weaponText: string, riders: readonly RiderOption[], critical: boolean): string {
  const live = riders.filter((r) => !r.noteOnly);
  const extra = live.filter((r) => !r.separate).map((r) => `${amountForRoll(r, critical)} ${r.rider.label}`);
  const second = live.filter((r) => r.separate).map((r) => `${amountForRoll(r, critical)} ${r.rider.label} for a second creature`);
  return [[weaponText, ...extra].join(' + '), ...second].join(', and ');
}