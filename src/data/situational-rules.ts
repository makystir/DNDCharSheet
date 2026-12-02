/**
 * Situational rules for the Encounter page drawer: the text is the books' own wording, shortened only by
 * leaving out examples. Nothing is added. Each entry names the book and section it comes from.
 */
export interface SituationalRule {
  id: 'mounted' | 'underwater' | 'cover';
  title: string;
  /** Book and section, e.g. "PHB 2024, Mounted Combat". */
  source: string;
  /** Short heading and text pairs, in the order the book gives them. */
  parts: { heading: string; text: string }[];
  /** A table printed in the book, when there is one. */
  table?: { caption: string; headers: string[]; rows: string[][] };
}

export const SITUATIONAL_RULES: readonly SituationalRule[] = [
  {
    id: 'mounted',
    title: 'Mounted combat',
    // PHB 2024, "Playing the Game", "Combat", "Mounted Combat" (Docs/PlayersHandbook.md L1028-1040).
    source: 'PHB 2024, Mounted Combat',
    parts: [
      {
        heading: 'Mount',
        text: 'A willing creature that is at least one size larger than a rider and that has an appropriate anatomy can serve as a mount.',
      },
      {
        heading: 'Mounting and dismounting',
        text: 'During your move, you can mount a creature that is within 5 feet of you or dismount. Doing so costs an amount of movement equal to half your Speed (round down).',
      },
      {
        heading: 'Controlling a mount',
        text: 'You can control a mount only if it has been trained to accept a rider. The Initiative of a controlled mount changes to match yours when you mount it. It moves on your turn as you direct it, and it has only three action options during that turn: Dash, Disengage, and Dodge. A controlled mount can move and act even on the turn that you mount it. An independent mount retains its place in the Initiative order and moves and acts as it likes.',
      },
      {
        heading: 'Falling off',
        text: "If an effect is about to move your mount against its will while you're on it, you must succeed on a DC 10 Dexterity saving throw or fall off, landing with the Prone condition in an unoccupied space within 5 feet of the mount. While mounted, you must make the same save if you're knocked Prone or the mount is.",
      },
    ],
  },
  {
    id: 'underwater',
    title: 'Underwater combat',
    // PHB 2024, "Playing the Game", "Combat", "Underwater Combat" (Docs/PlayersHandbook.md L1050-1056).
    source: 'PHB 2024, Underwater Combat',
    parts: [
      {
        heading: 'Impeded weapons',
        text: "When making a melee attack roll with a weapon underwater, a creature that lacks a Swim Speed has Disadvantage on the attack roll unless the weapon deals Piercing damage. A ranged attack roll with a weapon underwater automatically misses a target beyond the weapon's normal range, and the attack roll has Disadvantage against a target within normal range.",
      },
      { heading: 'Fire Resistance', text: 'Anything underwater has Resistance to Fire damage.' },
    ],
  },
  {
    id: 'cover',
    title: 'Cover',
    // PHB 2024 "Cover" and its Cover table (Docs/PlayersHandbook.md L975-1000); DMG 2024 "Cover" (L1809) for
    // finding the degree on a grid.
    source: 'PHB 2024, Cover; DMG 2024, Cover',
    parts: [
      {
        heading: 'Cover',
        text: 'A target can benefit from cover only when an attack or other effect originates on the opposite side of the cover. If a target is behind multiple sources of cover, only the most protective degree of cover applies; the degrees are not added together.',
      },
      {
        heading: 'Finding the degree on a grid',
        text: "Choose a corner of the attacker's space or the point of origin of an area of effect. Trace imaginary lines from that corner to every corner of any one square the target occupies. If one or two of those lines are blocked by an obstacle (including a creature), the target has Half Cover. If three or four of those lines are blocked but the attack or effect can still reach the target, the target has Three-Quarters Cover. On hexes, the target has Half Cover if one, two, or three lines are blocked, and Three-Quarters Cover if four or more lines are blocked but the attack or effect can still reach the target.",
      },
    ],
    table: {
      caption: 'Cover (PHB 2024)',
      headers: ['Degree', 'Benefit to Target', 'Offered By ...'],
      rows: [
        ['Half', '+2 bonus to AC and Dexterity saving throws', 'Another creature or an object that covers at least half of the target'],
        ['Three-Quarters', '+5 bonus to AC and Dexterity saving throws', 'An object that covers at least three-quarters of the target'],
        ['Total', "Can't be targeted directly", 'An object that covers the whole target'],
      ],
    },
  },
];
