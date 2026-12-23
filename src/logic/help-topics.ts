/**
 * Content of the "Start here" Help page (Quick tools, Settings, Search and the Welcome screen open it). App help
 * only: it explains how to use this app, not the rules of the game, so no rulebook citation applies.
 * Wording follows the glossary in the simplicity audit: one term per thing.
 */
export const USER_GUIDE_URL = 'https://github.com/makystir/DNDCharSheet/blob/main/USER-GUIDE.md';
export interface HelpTopic {
  id: string;
  title: string;
  /** Short paragraphs, one sentence or two each. */
  body: string[];
}
export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'sheet-at-a-glance',
    title: 'Your sheet at a glance',
    body: [
      'The bar at the top stays on every page. Tap your Hit Points to take damage or heal, and tap Quick tools for rolls, rests and notes.',
      'Character holds who you are and what your class gives you. Combat is for your turn. Inventory holds gear and coins. Spells shows for a spellcaster. Level Up is where you gain levels. Settings has backups and optional rules.',
    ],
  },
  {
    id: 'playing-a-turn',
    title: 'Playing a turn',
    body: [
      'Open Combat. The Fight card lists your attacks, so roll from there. Your Armor Class and Hit Points are next to it.',
      'Need a check or a save? Quick tools, then Roll a check. A mistake? Quick tools, then Undo last change. Rests are in Quick tools too, and they show what recovers before you confirm.',
    ],
  },
  {
    id: 'levelling-up',
    title: 'Levelling up',
    body: [
      'Open Level Up. Choose how you level, Milestone or XP, and the page shows when you can take the next level.',
      'Tap Level up and make the choices the level gives you. Anything you still owe shows in To do. You can change earlier choices from Character, then Class & Features.',
    ],
  },
  {
    id: 'back-up-and-share',
    title: 'Back up and share',
    body: [
      'Open Settings, then Backup and share. Copy a link for your DM, save your characters to a file, or restore from a file.',
      'Your characters live in this browser only. Save a file now and then, and again before you clear your browser data or change device.',
    ],
  },
  {
    id: 'to-do-list',
    title: 'Using the To do list',
    body: [
      'To do is the button at the top with a number. It lists what the sheet still needs from you, such as a skill to pick or a spell to prepare.',
      'Tap the action on an item to go straight to it. Use the More menu on an item to Hide it, or to choose Remind me later.',
    ],
  },
];
export interface GlossaryEntry {
  term: string;
  meaning: string;
}
export const HELP_GLOSSARY: GlossaryEntry[] = [
  { term: 'To do', meaning: 'Things the sheet still needs you to pick or fill in.' },
  { term: 'Quick tools', meaning: 'The button at the top for rolls, rests, undo and notes.' },
  { term: 'Optional rule', meaning: 'A rule from the books you can turn on in Settings. Off by default.' },
  { term: 'Level Up', meaning: 'Where you gain a level and make the choices it gives you.' },
  { term: 'Companions', meaning: 'Pets, mounts, hirelings and allies you keep track of.' },
  { term: 'Backup and share', meaning: 'Save a copy of your characters or send a link to your DM.' },
  { term: 'Hide / Remind me later', meaning: 'Remove a tip from the list now / bring it back next session.' },
];
