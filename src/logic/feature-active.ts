/**
 * Start a class feature as a timed effect (O04, D&D 5.5e / 2024).
 *
 * Starting a feature spends one use of its pool (logic/resources.ts) and adds a tracked effect
 * (logic/combat-effects.ts) whose rounds come from the duration the PHB prints for the feature
 * (data/feature-active.ts). Bookkeeping only: nothing the feature does is applied. The effect
 * ends like any other effect (its rounds run out, or the player removes it); removing it never
 * refunds the use.
 *
 * Pure functions; the caller supplies the new effect id.
 */
import type { Character } from '../types/character';
import { FEATURE_ACTIVE, SPECIES_FEATURE_ACTIVE } from '../data/feature-active';
import type { FeatureActiveEntry, SpeciesFeatureActiveEntry } from '../data/feature-active';
import type { Breakdown } from './breakdown';
import { addEffect, MAX_EFFECT_ROUNDS, trackedEffects } from './combat-effects';
import { appendEvent } from './event-log';
import { entrySubclass, resolveClasses } from './classes';
import { getSpecies } from '../data/species';
import { characterResources, spendResource } from './resources';

/** 1 hour = 600 rounds (6 seconds per round, PHB "The Order of Combat"). */
const ROUNDS_PER_HOUR = 600;

export interface FeatureActiveOption {
  entry: FeatureActiveEntry | SpeciesFeatureActiveEntry;
  /** What the feature does, for the tooltip. */
  effect: string;
  /** Id of the tracker whose use starting it spends (logic/resources.ts). */
  resourceId: string;
  /** Rounds the effect will run, or 0 when the duration cannot be resolved. */
  rounds: number;
  /** Components sum to `rounds` (calculated-totals rule). */
  breakdown: Breakdown;
  /** Uses of the pool left. */
  remaining: number;
  /** True while an effect started from this feature is still tracked. */
  active: boolean;
  /** Why starting is not possible right now; absent when it is. */
  disabledReason?: string;
}

/** The features the character has reached (class, plus the chosen subclass, plus species forms such as Celestial Revelation), with their printed duration. */
export function featureActiveOptions(character: Character): FeatureActiveOption[] {
  const resources = characterResources(character);
  const effects = trackedEffects(character);
  const options: FeatureActiveOption[] = [];
  for (const { entry: classEntry, data } of resolveClasses(character)) {
    const subclass = entrySubclass(classEntry);
    const reached = [...data.features, ...(subclass?.features ?? [])].filter((f) => f.level <= classEntry.level);
    for (const entry of FEATURE_ACTIVE) {
      if (entry.classId !== data.id) continue;
      const feature = reached.find((f) => f.name === entry.featureName);
      if (!feature) continue;
      let rounds: number;
      let breakdown: Breakdown;
      if ('rounds' in entry.duration) {
        rounds = entry.duration.rounds;
        breakdown = { total: rounds, components: [{ label: `${entry.featureName} duration (PHB)`, value: rounds }] };
      } else {
        const hours = Math.floor(classEntry.level / 2); // PHB "Round Down" L255-257
        rounds = hours * ROUNDS_PER_HOUR;
        breakdown = {
          total: rounds,
          components: [
            { label: `Half ${data.name} level ${classEntry.level} (round down) = ${hours} hours x ${ROUNDS_PER_HOUR} rounds`, value: rounds },
          ],
        };
      }
      const resourceId = `${data.id}.${entry.pool}`;
      options.push(buildOption(entry, feature.effect, resourceId, rounds, breakdown, resources, effects));
    }
  }
  // Species forms (Aasimar Celestial Revelation): the species trait's own tracker, `species-trait.<pool>`.
  const species = character.species?.id;
  for (const entry of SPECIES_FEATURE_ACTIVE) {
    if (entry.speciesId !== species) continue;
    const trait = getSpecies(species)?.traits.find((t) => t.name === entry.traitName);
    if (!trait || (trait.minLevel ?? 1) > character.level) continue;
    const rounds = entry.duration.rounds;
    const breakdown: Breakdown = { total: rounds, components: [{ label: `${entry.featureName} duration (PHB)`, value: rounds }] };
    options.push(buildOption(entry, entry.effect, `species-trait.${entry.pool}`, rounds, breakdown, resources, effects));
  }
  return options;
}
function buildOption(
  entry: FeatureActiveEntry | SpeciesFeatureActiveEntry,
  effect: string,
  resourceId: string,
  rounds: number,
  breakdown: Breakdown,
  resources: ReturnType<typeof characterResources>,
  effects: ReturnType<typeof trackedEffects>,
): FeatureActiveOption {
  const state = resources.find((r) => r.id === resourceId);
  const remaining = state?.remaining ?? 0;
  const active = effects.some((e) => e.featureId === entry.featureId);
  let disabledReason: string | undefined;
  if (active) disabledReason = 'Already active. End the effect first.';
  else if (rounds < 1 || rounds > MAX_EFFECT_ROUNDS) disabledReason = 'No usable duration at this level.';
  else if (!state || remaining <= 0) disabledReason = 'No uses left.';
  return { entry, effect, resourceId, rounds, breakdown, remaining, active, ...(disabledReason ? { disabledReason } : {}) };
}

export interface StartFeatureResult {
  character: Character;
  /** False when nothing changed (unknown feature, no uses left, already active). */
  started: boolean;
  /** Why it did not start. */
  reason?: string;
}

/** Spend one use and add the timed effect. Returns the input unchanged (started false) when it cannot start. */
export function startFeatureEffect(character: Character, featureId: string, effectId: string): StartFeatureResult {
  const option = featureActiveOptions(character).find((o) => o.entry.featureId === featureId);
  if (!option) return { character, started: false, reason: 'Feature not available.' };
  if (option.disabledReason) return { character, started: false, reason: option.disabledReason };
  const spent = spendResource(character, option.resourceId);
  const withEffect = addEffect(
    spent,
    { name: option.entry.featureName, rounds: option.rounds, note: option.entry.note, featureId },
    effectId,
  );
  if (withEffect === spent) return { character, started: false, reason: 'The effects list is full.' };
  return {
    character: appendEvent(withEffect, {
      category: 'combat',
      type: 'feature-started',
      summary: `${option.entry.featureName} started (${option.rounds} rounds).`,
      payload: { featureId },
    }),
    started: true,
  };
}
