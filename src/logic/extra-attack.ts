/**
 * Extra Attack: how many attacks the Attack action allows. Display only (the app rolls one attack at a time).
 *
 * RULES (PHB 2024):
 *  - Barbarian, Paladin, Ranger, Monk Level 5 "Extra Attack"; Bard College of Valor Level 6 "Extra Attack":
 *    "You can attack twice instead of once whenever you take the Attack action on your turn."
 *  - Fighter Level 5 "Extra Attack" (2), Level 11 "Two Extra Attacks" (3), Level 20 "Three Extra Attacks" (4).
 *  - "Multiclassing: Extra Attack" (L2112-2116): the feature from more than one class does not stack, and you
 *    cannot make more than two attacks with it unless a feature says so (the Fighter's Two Extra Attacks).
 *    So the total is the highest single source, never a sum.
 *  - Warlock "Thirsting Blade" (Level 5+, Pact of the Blade): Extra Attack for the pact weapon only, and it gives
 *    nothing on top of Extra Attack from a class. "Devouring Blade" (Level 12+) makes it two extra attacks.
 *
 * Attacks come from the `mechanics.attacks` value on the class and subclass feature data.
 */
import type { Character } from '../types/character';
import type { Breakdown, BreakdownComponent } from './breakdown';
import { entrySubclass, resolveClasses } from './classes';
import { hasInvocation, hasPactOfTheBlade } from './pact-tome';

/** One feature that gives extra attacks, at the best level the character has reached. */
export interface ExtraAttackSource {
  label: string;
  /** Attacks per Attack action this feature allows (2, 3 or 4). */
  attacks: number;
  /** Applies to the pact weapon only (Thirsting Blade, Devouring Blade). */
  pactWeaponOnly?: boolean;
}

export interface ExtraAttackSummary {
  /** Attacks per Attack action with any weapon. 1 when no feature applies. */
  attacks: number;
  /** Attacks per Attack action with the pact weapon, only when higher than `attacks`. */
  pactWeaponAttacks?: number;
  sources: ExtraAttackSource[];
  /** 1 (the Attack action) + the extra attacks of the one source that counts; the others show 0. */
  breakdown: Breakdown;
}

/**
 * The attack-count features the character holds. Within one class only the best one counts (Fighter: Extra
 * Attack, Two Extra Attacks, Three Extra Attacks replace each other), so each class or subclass gives one source.
 */
export function extraAttackSources(character: Character): ExtraAttackSource[] {
  const sources: ExtraAttackSource[] = [];
  for (const { entry, data } of resolveClasses(character)) {
    const owners = [
      { name: data.name, features: data.features },
      ...(entrySubclass(entry) ? [{ name: entrySubclass(entry)!.name, features: entrySubclass(entry)!.features }] : []),
    ];
    for (const owner of owners) {
      const held = owner.features
        .filter((f) => f.level <= entry.level && typeof f.mechanics?.attacks === 'number')
        .sort((a, b) => (b.mechanics?.attacks as number) - (a.mechanics?.attacks as number));
      const best = held[0];
      if (best) sources.push({ label: `${owner.name}: ${best.name}`, attacks: best.mechanics?.attacks as number });
    }
  }
  if (hasPactOfTheBlade(character) && hasInvocation(character, 'thirsting-blade')) {
    const devouring = hasInvocation(character, 'devouring-blade');
    sources.push({
      label: devouring ? 'Warlock: Devouring Blade (pact weapon only)' : 'Warlock: Thirsting Blade (pact weapon only)',
      attacks: devouring ? 3 : 2,
      pactWeaponOnly: true,
    });
  }
  return sources;
}

/** The Attack action's attack count with its breakdown, or undefined when nothing gives extra attacks. */
export function extraAttackSummary(character: Character): ExtraAttackSummary | undefined {
  const sources = extraAttackSources(character);
  if (sources.length === 0) return undefined;
  const general = sources.filter((s) => !s.pactWeaponOnly);
  // "Don't stack": the highest single source counts (L2112-2116). The first of equal sources is named.
  const best = general.reduce<ExtraAttackSource | undefined>((top, s) => (!top || s.attacks > top.attacks ? s : top), undefined);
  const attacks = best?.attacks ?? 1;
  const components: BreakdownComponent[] = [{ label: 'Attack action', value: 1 }];
  for (const s of general) {
    components.push(
      s === best
        ? { label: s.label, value: s.attacks - 1 }
        : { label: `${s.label} (does not stack)`, value: 0 },
    );
  }
  const pact = sources.find((s) => s.pactWeaponOnly);
  const pactWeaponAttacks = pact && pact.attacks > attacks ? pact.attacks : undefined;
  const total = components.reduce((n, c) => n + c.value, 0);
  const breakdown: Breakdown = { total, components };
  if (pact) {
    breakdown.note =
      pactWeaponAttacks !== undefined
        ? `${pact.label}: ${pactWeaponAttacks} attacks with your pact weapon only.`
        : `${pact.label} adds nothing on top of Extra Attack from a class.`;
  }
  return { attacks, pactWeaponAttacks, sources, breakdown };
}
