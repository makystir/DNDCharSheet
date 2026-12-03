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
import { entrySubclass, resolveClasses } from './classes';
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
}

function amountAt<T>(rows: ReadonlyArray<readonly [number, T]>, level: number): T | undefined {
  let found: T | undefined;
  for (const [from, value] of rows) if (level >= from) found = value;
  return found;
}

function option(rider: DamageRider, className: string, level: number, active: boolean): RiderOption | null {
  let dice = '';
  let flat = 0;
  const amount = rider.amount;
  if (amount.kind === 'dice') {
    const d = amountAt(amount.byLevel, level);
    if (!d) return null;
    dice = d;
  } else if (amount.kind === 'flat') {
    const f = amountAt(amount.byLevel, level);
    if (f === undefined) return null;
    flat = f;
  } else {
    flat = level;
  }
  const plus = dice || `${flat}`;
  return {
    rider,
    dice,
    flat,
    amount: plus,
    text: `+${plus} ${rider.label}`,
    levelNote: className ? `${className} level ${level}` : 'the spell text',
    disabledReason: rider.requires && !active ? rider.requires.hint : undefined,
  };
}

/** The riders this character can tick: reached class features, plus Hex and Hunter's Mark while tracked. */
export function riderOptions(character: Character): RiderOption[] {
  const effects = trackedEffects(character);
  const out: RiderOption[] = [];
  for (const rider of DAMAGE_RIDERS) {
    if (rider.classId && rider.featureName) {
      for (const { entry, data } of resolveClasses(character)) {
        if (data.id !== rider.classId) continue;
        const subclass = entrySubclass(entry);
        const reached = [...data.features, ...(subclass?.features ?? [])].some(
          (f) => f.name === rider.featureName && f.level <= entry.level,
        );
        if (!reached) continue;
        const active = rider.requires?.featureId ? effects.some((e) => e.featureId === rider.requires?.featureId) : true;
        const opt = option(rider, data.name, entry.level, active);
        if (opt) out.push(opt);
        break;
      }
    } else if (rider.requires?.spellId) {
      if (!effects.some((e) => e.spellId === rider.requires?.spellId)) continue;
      const opt = option(rider, '', 1, true);
      if (opt) out.push(opt);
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
}

export interface RolledWithRiders {
  total: number;
  diceTotal: number;
  parts: RiderRollPart[];
  breakdown: Breakdown;
  /** One line, e.g. '1d6: 4 + 3 (Dagger) + 3d6: 2 + 5 + 6 (Sneak Attack)'. */
  detail: string;
}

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
  for (const r of riders) {
    const dice = r.dice && critical ? doubleDice(r.dice) : r.dice;
    const rolled = dice ? rollDice(dice, rng) : { rolls: [] as number[], total: 0 };
    parts.push({ label: r.rider.label, dice, rolls: rolled.rolls, flat: r.flat, total: rolled.total + r.flat });
  }
  const components: BreakdownComponent[] = [];
  for (const p of parts) {
    const diceTotal = p.total - p.flat;
    const diceLabel = p.rolls.length > 0 ? `${p.dice} [${p.rolls.join(' + ')}]` : p.dice;
    if (p.dice) components.push({ label: `${p.label} ${diceLabel}`, value: diceTotal });
    if (p.flat !== 0 || !p.dice) components.push({ label: `${p.label} ${p.dice ? 'bonus' : 'flat'}`, value: p.flat });
  }
  const total = parts.reduce((sum, p) => sum + p.total, 0);
  const diceTotal = parts.reduce((sum, p) => sum + (p.total - p.flat), 0);
  const detail = parts
    .map((p) => `${p.dice ? `${p.dice}: ${p.rolls.join(' + ')}` : ''}${p.flat !== 0 ? `${p.dice ? ' ' : ''}${p.flat > 0 ? '+' : '-'} ${Math.abs(p.flat)}` : ''} (${p.label})`)
    .join(' + ');
  return { total, diceTotal, parts, breakdown: { total, components }, detail };
}

/** What to roll with physical dice, e.g. '1d6+3 Slashing + 3d6 Sneak Attack'. */
export function riderRollText(weaponText: string, riders: readonly RiderOption[], critical: boolean): string {
  const extra = riders.map((r) => `${r.dice ? (critical ? doubleDice(r.dice) : r.dice) : ''}${r.dice && r.flat ? '+' : ''}${r.flat ? r.flat : ''} ${r.rider.label}`);
  return [weaponText, ...extra].join(' + ');
}
