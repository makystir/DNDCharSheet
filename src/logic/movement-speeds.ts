/**
 * Climb Speed and Swim Speed a character has from permanent features, each "equal to your Speed".
 *
 * Sources (all PHB 2024, checked against Docs/PlayersHandbook.md):
 * - Ranger "Roving", level 6 (L5436): "You also have a Climb Speed and a Swim Speed equal to your Speed." The
 *   Heavy armor condition in that sentence belongs to the +10 ft Speed bonus only (see class-speed.ts).
 * - Barbarian Path of the Wild Heart "Aspect of the Wilds", level 6 (L2597-2599): Panther gives a Climb Speed and
 *   Salmon a Swim Speed, each equal to your Speed (the stored pick, changeable after a Long Rest).
 * - Rogue Thief "Second-Story Work", level 3 (L6187): a Climb Speed equal to your Speed.
 * - Druid Circle of the Sea "Aquatic Affinity", level 6 (L4009): a Swim Speed equal to your Speed.
 * - Athlete feat (L8582): a Climb Speed equal to your Speed.
 * - Warlock invocation "Gift of the Depths" (L6970): a Swim Speed equal to your Speed.
 *
 * "Equal to your Speed" follows the Speed total, so Exhaustion and armor penalties lower it too (PHB 2024 rules
 * glossary "Speed": a reduction to Speed also reduces special speeds). A speed granted by several sources is one
 * speed, not a sum. Not covered: the temporary Climb, Fly and Swim Speeds of Monk Stride of the Elements, Sorcerer
 * and spell effects, and the speeds of magic items.
 * Pure: no React, no storage.
 */
import type { Character } from '../types/character';
import type { Breakdown } from './breakdown';
import { allClasses } from './classes';
import { characterFeats } from './feats';
import { speedBreakdown } from './species';

export type MovementKind = 'Climb' | 'Swim';

export interface MovementSpeed {
  kind: MovementKind;
  /** The same components as Speed (the speed equals it), with a note naming the sources. */
  breakdown: Breakdown;
  /** Where the speed comes from, for the tooltip and the list. */
  sources: string[];
}

/** The sources of each special speed the character has, in a stable order. */
function movementSources(character: Character): Record<MovementKind, string[]> {
  const sources: Record<MovementKind, string[]> = { Climb: [], Swim: [] };
  const choices = character.classChoices ?? {};
  for (const entry of allClasses(character)) {
    if (entry.id === 'ranger' && entry.level >= 6) {
      sources.Climb.push('Ranger Roving');
      sources.Swim.push('Ranger Roving');
    }
    if (entry.id === 'barbarian' && entry.subclassId === 'wildHeart' && entry.level >= 6) {
      const aspect = choices['barbarian.aspectOfTheWilds']?.[0];
      if (aspect === 'panther') sources.Climb.push('Aspect of the Wilds (Panther)');
      if (aspect === 'salmon') sources.Swim.push('Aspect of the Wilds (Salmon)');
    }
    if (entry.id === 'rogue' && entry.subclassId === 'thief' && entry.level >= 3) sources.Climb.push('Thief Second-Story Work');
    if (entry.id === 'druid' && entry.subclassId === 'sea' && entry.level >= 6) sources.Swim.push('Circle of the Sea Aquatic Affinity');
  }
  if (characterFeats(character).some((f) => f.featId === 'athlete')) sources.Climb.push('Athlete feat');
  if ((choices['warlock.invocations'] ?? []).some((e) => e === 'gift-of-the-depths' || e.startsWith('gift-of-the-depths#'))) {
    sources.Swim.push('Gift of the Depths');
  }
  return sources;
}

/** The Climb Speed and Swim Speed the character has (empty when none), each equal to the Speed total. */
export function movementSpeeds(character: Character): MovementSpeed[] {
  const sources = movementSources(character);
  const speed = speedBreakdown(character);
  return (['Climb', 'Swim'] as const)
    .filter((kind) => sources[kind].length > 0)
    .map((kind) => ({
      kind,
      sources: sources[kind],
      breakdown: {
        total: speed.total,
        components: speed.components,
        note: `${kind} Speed equal to your Speed, from ${sources[kind].join(', ')}.${speed.note ? ` ${speed.note}` : ''}`,
      },
    }));
}
