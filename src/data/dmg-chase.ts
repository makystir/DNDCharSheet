/**
 * Chase complication tables, transcribed from the DMG 2024 page image (printed p.54, "Urban Chase
 * Complications" and "Wilderness Chase Complications") and checked against Docs/DungeonMastersGuide.md.
 * Each participant rolls 1d12 at the end of its turn; a complication affects the next participant in the
 * Initiative order (DMG 2024 "Chase Complications", p.53).
 */
export interface ChaseComplicationRow {
  /** First and last d12 result for the row (inclusive). */
  from: number;
  to: number;
  text: string;
}

export type ChaseKind = 'urban' | 'wilderness';

export const CHASE_COMPLICATIONS: Record<ChaseKind, readonly ChaseComplicationRow[]> = {
  urban: [
    { from: 1, to: 1, text: 'A cart or another large obstacle blocks your way. Make a DC 10 Dexterity saving throw to get past the obstacle. On a failed save, the obstacle counts as 10 feet of Difficult Terrain for you.' },
    { from: 2, to: 2, text: 'A crowd blocks your way. Make a DC 10 Strength, Dexterity, or Charisma saving throw (your choice) to navigate through the crowd. On a failed save, the crowd counts as 10 feet of Difficult Terrain for you.' },
    { from: 3, to: 3, text: 'A maze of barrels, crates, or similar obstacles stands in your way. Make a DC 10 Dexterity or Intelligence saving throw (your choice) to navigate the maze. On a failed save, the maze counts as 10 feet of Difficult Terrain for you.' },
    { from: 4, to: 4, text: 'The ground is slippery with rain, spilled oil, or some other liquid. Make a DC 10 Dexterity saving throw. On a failed save, you have the Prone condition.' },
    { from: 5, to: 5, text: 'You encounter a brawl in progress. Make a DC 15 Strength, Dexterity, or Charisma saving throw (your choice) to get past the brawlers unimpeded. On a failed save, you take 2d4 Bludgeoning damage, and the brawlers count as 10 feet of Difficult Terrain for you.' },
    { from: 6, to: 6, text: 'You must make a sharp turn to avoid colliding with something impassable. Make a DC 10 Dexterity saving throw to navigate the turn. On a failed save, you collide with something hard and take 1d4 Bludgeoning damage.' },
    { from: 7, to: 12, text: 'There is no complication.' },
  ],
  wilderness: [
    { from: 1, to: 1, text: 'You pass through a Swarm of Insects (see the Monster Manual, with the DM choosing whichever kind of insects makes the most sense). The swarm uses one of its actions, targeting you.' },
    { from: 2, to: 2, text: 'A stream or ravine blocks your path. Make a DC 10 Strength or Dexterity saving throw (your choice) to cross the impediment. On a failed save, the impediment counts as 10 feet of Difficult Terrain for you.' },
    { from: 3, to: 3, text: 'Make a DC 10 Constitution saving throw. On a failed save, blowing sand, dirt, ash, snow, or pollen causes you to have the Blinded condition until the end of your turn. While you are Blinded in this way, your Speed is halved.' },
    { from: 4, to: 4, text: 'A sudden drop catches you by surprise. Make a DC 10 Dexterity saving throw to navigate the impediment. On a failed save, you fall 10 feet.' },
    { from: 5, to: 5, text: 'Your path takes you near a patch of razorvine (see "Hazards" in this chapter). Make a DC 15 Dexterity saving throw or use 10 feet of movement (your choice) to avoid the razorvine. On a failed save, you take 1d10 Slashing damage.' },
    { from: 6, to: 6, text: 'A creature native to the area notices you. (The DM chooses a creature appropriate for the terrain.) Make a DC 10 Wisdom or Charisma saving throw (your choice). On a failed save, the creature joins the chase, with you as its quarry.' },
    { from: 7, to: 12, text: 'There is no complication.' },
  ],
};

/** The row a d12 result falls in. */
export function complicationFor(kind: ChaseKind, roll: number): ChaseComplicationRow | undefined {
  return CHASE_COMPLICATIONS[kind].find((r) => roll >= r.from && roll <= r.to);
}

/** Escape Factors (DMG 2024 "Ending a Chase", printed p.53): what changes the quarry's Stealth check. */
export const ESCAPE_FACTORS: readonly { factor: string; check: 'Advantage' | 'Disadvantage' }[] = [
  { factor: 'Many things to hide behind', check: 'Advantage' },
  { factor: 'A very crowded area', check: 'Advantage' },
  { factor: 'Few things to hide behind', check: 'Disadvantage' },
  { factor: 'An uncrowded area', check: 'Disadvantage' },
];
