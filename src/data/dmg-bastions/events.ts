/**
 * Bastion Events (DMG 2024 chapter 8, "Bastion Events", printed pp.350-352). Table and event text read from the
 * page images (the Markdown text has OCR damage such as "S1-55", "77-19" and "vd100").
 */
export interface BastionSubRow {
  /** Lowest and highest roll on the sub-table. */
  from: number;
  to: number;
  text: string;
}
export interface BastionSubTable {
  /** Number of sides of the die rolled (8 for 1d8, 4 for 1d4, 100 for 1d100). */
  sides: number;
  title: string;
  rows: readonly BastionSubRow[];
}
export interface BastionEvent {
  id: string;
  name: string;
  /** Range on the 1d100 Bastion Events table ("00" counts as 100). */
  from: number;
  to: number;
  /** The event's text as the book prints it. */
  text: string;
  /** Printed page of the event description. */
  page: number;
  subTable?: BastionSubTable;
}
/** Printed page of the Bastion Events table. */
export const BASTION_EVENTS_TABLE_PAGE = 350;
export const BASTION_EVENTS: readonly BastionEvent[] = [
  {
    id: 'all-is-well',
    name: 'All Is Well',
    from: 1,
    to: 50,
    page: 350,
    text: 'Nothing significant happens. Roll on the following table, fleshing out the details as you see fit.',
    subTable: {
      sides: 8,
      title: '1d8 Details',
      rows: [
        { from: 1, to: 1, text: 'Accident reports are way down.' },
        { from: 2, to: 2, text: 'The leak in the roof has been fixed.' },
        { from: 3, to: 3, text: 'No vermin infestations to report.' },
        { from: 4, to: 4, text: 'You-Know-Who lost their spectacles again.' },
        { from: 5, to: 5, text: 'One of your hirelings adopted a stray dog.' },
        { from: 6, to: 6, text: 'You received a lovely letter from a friend.' },
        { from: 7, to: 7, text: "Some practical joker has been putting rotten eggs in people's boots." },
        { from: 8, to: 8, text: 'Someone thought they saw a ghost.' },
      ],
    },
  },
  {
    id: 'attack',
    name: 'Attack',
    from: 51,
    to: 55,
    page: 350,
    text:
      "A hostile force attacks your Bastion but is defeated. Roll 6d6; for each die that rolls a 1, one Bastion Defender dies. Remove these Bastion Defenders from your Bastion's roster. If the Bastion has zero Bastion Defenders, one of the Bastion's special facilities (determined randomly) is damaged and forced to shut down. A special facility that shuts down can't be used on your next Bastion turn, after which it is repaired and made operational again at no cost to you.",
  },
  {
    id: 'criminal-hireling',
    name: 'Criminal Hireling',
    from: 56,
    to: 58,
    page: 350,
    text:
      "One of your Bastion's hirelings has a criminal past that comes to light when officials or bounty hunters visit your Bastion with a warrant for the hireling's arrest. You can retain the hireling by paying a bribe of 1d6 \u00d7 100 GP. Otherwise, the hireling is arrested and taken away. If this loss leaves one of your facilities without any hirelings, that facility can't be used on your next Bastion turn. The hireling is then replaced at no cost to you.",
  },
  {
    id: 'extraordinary-opportunity',
    name: 'Extraordinary Opportunity',
    from: 59,
    to: 63,
    page: 351,
    text:
      "Your Bastion is given the opportunity to host an important festival or celebration, fund the research of a powerful spellcaster, or appease a domineering noble. Work with the DM to determine the details. If you seize the opportunity, you must pay 500 GP to cover costs. In return, your Bastion gains a sudden influx of recognition or attention, prompting the DM to roll again on the Bastion Events table (rerolling this result if it comes up again). If you decline the opportunity, you don't pay the money and nothing else happens.",
  },
  {
    id: 'friendly-visitors',
    name: 'Friendly Visitors',
    from: 64,
    to: 72,
    page: 351,
    text:
      "Friendly visitors come to your Bastion, seeking to use one of your special facilities. They offer 1d6 \u00d7 100 GP for the brief use of that facility. For example, a knight might want your Smithy to replace a horseshoe or repair a damaged weapon or suit of armor, or sages might need your Arcane Study to help them settle a dispute. Their use of the facility doesn't interrupt any orders you've issued to it.",
  },
  {
    id: 'guest',
    name: 'Guest',
    from: 73,
    to: 76,
    page: 351,
    text: 'A Friendly guest comes to stay at your Bastion. Determine the guest by rolling on the following table, and work with your DM to flesh out the details.',
    subTable: {
      sides: 4,
      title: '1d4 Guest',
      rows: [
        {
          from: 1,
          to: 1,
          text: 'The guest is an individual of great renown who stays for 7 days. At the end of their stay, the guest gives you a letter of recommendation (see "Marks of Prestige" in chapter 3).',
        },
        {
          from: 2,
          to: 2,
          text: 'The guest requests sanctuary while avoiding persecution for their beliefs or crimes. They depart 7 days later, but not before offering you a gift of 1d6 \u00d7 100 GP.',
        },
        {
          from: 3,
          to: 3,
          text: "The guest is a mercenary, giving you one additional Bastion Defender. The guest doesn't require a facility to house them, and they stay until you send them away or they're killed.",
        },
        {
          from: 4,
          to: 4,
          text: 'The guest is a Friendly monster, such as a brass dragon or a treant. If your Bastion is attacked while this monster is your guest, it defends your Bastion, and you lose no Bastion Defenders. The monster leaves after it defends your Bastion once or when you send it away.',
        },
      ],
    },
  },
  {
    id: 'lost-hirelings',
    name: 'Lost Hirelings',
    from: 77,
    to: 79,
    page: 352,
    text:
      "One of your Bastion's special facilities (determined randomly) loses its hirelings. The cause of their departure is up to you. The facility can't be used on your next Bastion turn, but the hirelings are replaced at no cost to you at that point.",
  },
  {
    id: 'magical-discovery',
    name: 'Magical Discovery',
    from: 80,
    to: 83,
    page: 352,
    text:
      'Your hirelings discover or accidentally create an Uncommon magic item of your choice at no cost to you. The magic item must be a Potion or Scroll.',
  },
  {
    id: 'refugees',
    name: 'Refugees',
    from: 84,
    to: 91,
    page: 352,
    text:
      'A group of 2d4 refugees fleeing from a monster attack, a natural disaster, or some other calamity seeks refuge in your Bastion. If your Bastion lacks a basic facility large enough to house them, the refugees camp right outside the Bastion. The refugees offer you 1d6 \u00d7 100 GP as payment for your hospitality and protection. They stay until you find them a new home or a hostile force attacks your Bastion.',
  },
  {
    id: 'request-for-aid',
    name: 'Request for Aid',
    from: 92,
    to: 98,
    page: 352,
    text:
      'Your Bastion is called on to help a local leader. Perhaps there\'s a search on for a missing person, or brigands are plaguing the area. If you help, you must dispatch one or more Bastion Defenders. Roll 1d6 for each Bastion Defender you send. If the total is 10 or higher, the problem is solved and you earn a reward of 1d6 \u00d7 100 GP. If the total is less than 10, the problem is still solved, but the reward is halved and one of your Bastion Defenders is killed. Remove that Bastion Defender from your Bastion\'s roster.',
  },
  {
    id: 'treasure',
    name: 'Treasure',
    from: 99,
    to: 100,
    page: 352,
    text:
      "Your Bastion acquires an art object or a magic item determined by rolling on the table below and then rolling on the specified table in chapter 7. How the Bastion acquires this treasure is up to you. It might represent an inheritance, a gift from a guest or an admirer, a theft, or a fortunate discovery. If you're in the Bastion, you can claim the treasure immediately; otherwise, it is placed in storage until you can claim it.",
    subTable: {
      sides: 100,
      title: '1d100 Treasure',
      rows: [
        { from: 1, to: 40, text: 'Roll on the 25 GP Art Objects table.' },
        { from: 41, to: 63, text: 'Roll on the 250 GP Art Objects table.' },
        { from: 64, to: 73, text: 'Roll on the 750 GP Art Objects table.' },
        { from: 74, to: 75, text: 'Roll on the 2,500 GP Art Objects table.' },
        { from: 76, to: 90, text: 'Roll on a Common Magic Items table of your choice (Arcana, Armaments, Implements, or Relics).' },
        { from: 91, to: 98, text: 'Roll on an Uncommon Magic Items table of your choice (Arcana, Armaments, Implements, or Relics).' },
        { from: 99, to: 100, text: 'Roll on a Rare Magic Items table of your choice (Arcana, Armaments, Implements, or Relics).' },
      ],
    },
  },
];
/**
 * Fall of a Bastion (DMG 2024 p.352): the three ways a character can lose a Bastion. Shown as text; the app does not
 * decide when one happens.
 */
export const FALL_OF_A_BASTION: readonly { name: string; text: string }[] = [
  {
    name: 'Divestiture',
    text: "A character can give up their Bastion anytime, releasing the Bastion's hirelings and abandoning the location. The divested Bastion is quickly vacated, is eventually looted, and might even be burned to the ground.",
  },
  {
    name: 'Neglect',
    text: "If a character issues no orders to their Bastion for a number of consecutive Bastion turns equal to the character's level (typically because the character is dead or otherwise out of commission), the hirelings abandon the Bastion and the site is eventually looted. If the character returns later, they can start a new Bastion, perhaps building it amid the ruins of the old one.",
  },
  {
    name: 'Ruination',
    text: 'Drawing the Ruin card from the Deck of Many Things (as described in chapter 7) instantly deprives a character of their Bastion. When such an event occurs, the player can decide what terrible fate befalls the Bastion. The Bastion might be sacked by enemies or destroyed by an earthquake, for example.',
  },
];
