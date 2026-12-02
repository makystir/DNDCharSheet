/**
 * Group patrons. Tasha's 2020 (5e, 2014 rules) ch.2 "Group Patrons" (Docs/TashasCauldronOfEverything.md L4495-5293).
 * Shown only when the campaign has the Group patrons optional rule on.
 *
 * Per patron: its name, the book's introduction (quoted, with OCR word breaks mended) and its d6 Quests table
 * (quoted). The perks, contact, and role tables are not copied: the scan scatters some of them across columns
 * (for example the Religious Order's "Divine Service" perk sits before its Contact table), so the UI points to the
 * book for them. The marginal notes in Tasha's voice are left out. Line numbers are 1-based.
 */
export interface GroupPatron {
  id: string;
  name: string;
  intro: readonly string[];
  /** The d6 Quests table, rows 1-6 in order. */
  quests: readonly { title: string; text: string }[];
  /** Line of the patron's heading in the Markdown text. */
  line: number;
}

/** Tasha's ch.2 "Group Assistance" (L4507-4509), quoted. */
export const GROUP_ASSISTANCE =
  'Having a group patron gives an adventuring group a common purpose, which inspires better coordination in the form of guidance and encouragement. As a result of this unity, each member of the party can grant advantage to an ability check, an attack roll, or a saving throw of another member of the party. To grant advantage in this way, a character and the chosen target must be able to see or hear each other, and neither can be incapacitated. Once a party member grants this advantage, that individual can\'t do so again until they finish a long rest.';

/** Tasha's ch.2 "Assignments" (L4517-4521), first paragraph, quoted. */
export const ASSIGNMENTS_TEXT =
  "Your group's patron occasionally offers you an assignment, a mission that provides a springboard for adventure. Of course, it's up to you how you respond to your patron's demands, and interesting stories can result if you decide to refuse an assignment.";

export const PATRON_SOURCE = "Tasha's Cauldron of Everything, ch.2 \"Group Patrons\"";

const q = (title: string, text: string) => ({ title, text });

export const GROUP_PATRONS: readonly GroupPatron[] = [
  {
    id: 'academy',
    name: 'Academy',
    line: 4529,
    intro: [
      "The world's mysteries are innumerable, but you pursue them with vigor. As operatives for an academy, you seek to unravel the secrets of existence and the deeper riddles beyond.",
      'In your work, you brush shoulders with the wisest in the land, travel to places spoken of in myth, and discover truths beyond imagining. Denying ignorance, you pursue wondrous sights and endlessly unearth new facts. Undiscovered creatures, the covetous dead, and jealous rivals impede your work, but in the pursuit of knowledge, no risk is too great.',
    ],
    quests: [
      q('Aberrant Zoology', 'You undertake expeditions to document, capture, and explain beings antithetical to the natural order.'),
      q('Arcanodynamics', 'You investigate the ways magic underpins existence, exploring its flows and seeking ways to harness its nexuses.'),
      q('Forbidden History', "You reveal the lost truths of the world's darkest ages, pursuing the history of purposefully hidden or taboo eras."),
      q('Cryptogeography', "You search for proof of a hidden land or that the world isn't structured as commonly assumed."),
      q('Restorative Antiquarianism', 'You track clues leading to plundered artifacts and then restore them to their rightful owners.'),
      q('Evolutionary Divinity', 'You dare to explore what no mortal was meant to know: the origins of divinity.'),
    ],
  },
  {
    id: 'ancient-being',
    name: 'Ancient Being',
    line: 4623,
    intro: [
      "Your group is bound to the designs of an ancient being of tremendous power and influence. You might serve as the creature's eyes and ears in the world, carrying information back to it. Or perhaps you work as its direct agents, enacting its will. Whether you chose this arrangement or were tricked into it, you can count on the strange resources of your benefactor as long as you serve its purpose.",
    ],
    quests: [
      q('Rescue', 'A wayward agent went missing while gathering information or materials. You must discover their fate and recover them and their findings.'),
      q('Sabotage', "You must destroy an aspect of a rival's organization, either assassinating a key minion or destroying a critical object."),
      q('Artifice', 'Your specialized skills are instrumental to assembling components for a powerful magic ritual or object.'),
      q('Treachery', 'A high-profile minion of another powerful figure is in a position to betray their master, to the benefit of your patron. You must convince them to defect to your organization or extract them from now-hostile territory.'),
      q('Culling', "A respected agent of your patron (possibly an ally or a mentor for your group) has been compromised. Perhaps they are defecting to a rival, attempting to seize the ancient being's power. Whatever the case, you must catch them to end their threat."),
      q('Astral Heist', "A powerful rival of your patron stores their secrets in a mind vault on the Astral Plane. That means they can't be tricked or coerced into revealing anything, nor can their thoughts be read. You must find the vault and travel through the rival's deadly memories to find the knowledge your patron desires."),
    ],
  },
  {
    id: 'aristocrat',
    name: 'Aristocrat',
    line: 4723,
    intro: [
      'Your group serves at the pleasure of a member of the nobility. Motivated by money, power, and politics, your patron uses your group to further their agenda without dirtying their hands, or perhaps they send you to the palaces of their enemies as envoys of peace. In exchange for loyalty and discretion, your patron is a powerful ally whose favor bestows far more than gold.',
    ],
    quests: [
      q('Noble Union', 'You work within multiple noble factions to unite rival families.'),
      q('Business Breakthrough', 'You track down and obtain a wonder your patron believes is the key to their financial fortunes.'),
      q('Sabotage Rival', 'You break into the business or estate of an enemy noble family and undermine their political or professional ventures.'),
      q('Lost Lineage', "You seek evidence of a lost branch of a noble family or proof that individuals don't possess a noble pedigree."),
      q('Origin of Nobility', 'You reveal the secret reason why certain individuals were elevated to noble status and how they will soon fulfill their purpose.'),
      q('The New Nobility', "You recreate the remarkable event that granted today's noble families their special standing, enabling the rise of new nobles."),
    ],
  },
  {
    id: 'criminal-syndicate',
    name: 'Criminal Syndicate',
    line: 4819,
    intro: [
      'A network of criminals employs your group. You could be full-fledged members in good standing with the syndicate or probationary inductees looking to make your mark and earn its trust.',
    ],
    quests: [
      q('Acquisition and Retrieval', 'You acquire assets for the syndicate. You steal important documents or clear out locations for use as hideouts.'),
      q('Heists', 'You plan and execute elaborate robberies that require the combined skills of your team.'),
      q('Gang Warfare', 'You ensure that no other crime syndicate gains a significant foothold in your territory.'),
      q('Enforcement', 'You keep the corrupt, headstrong, and avaricious members of your syndicate in line with the goals and rules of the organization.'),
      q('Assassination', 'You dispatch prominent people, the sort who have numerous bodyguards and elaborate security systems to circumvent.'),
      q('Topple the Powerful', 'Your syndicate is criminal and your methods illegal, but your goals are righteous. You help people who are powerless against exploitation by the powerful.'),
    ],
  },
  {
    id: 'guild',
    name: 'Guild',
    line: 4911,
    intro: [
      "Your group has ties to a powerful consortium of professionals who work together for mutual benefit. You might be long-time members of such a guild, descended from a family of crafters or merchants from which you inherited membership, or perhaps you're working to earn entrance on your own merits. If you serve the guild's interests well, it promises to take care of you.",
    ],
    quests: [
      q('Deliver Goods', 'You need to deliver an order to an important customer or partner of the guild. The delivery must arrive by a critical deadline, regardless of who or what tries to stop you.'),
      q('Acquire Materials', 'Your guild requires materials that are rare and difficult to procure, either for a guild project or for a paying client. Your group must gather the missing components from a dangerous location or a recalcitrant owner while outpacing a rival to the prize.'),
      q('Eliminate a Rival', "A competitor has humiliated the guild one too many times, and it's time for that to stop. Your group is charged with assuring the rival never darkens the guild's reputation again. Can you trick them into permanent disgrace, or must you resort to more direct methods?"),
      q('The Masterpiece', 'An exquisite work of art for an influential client, either created by your guild or acquired through agents, has gone missing. You must track down its whereabouts and secure it before time runs out and the guild suffers a penalty.'),
      q('The Collector', "Your guild is tasked to create or acquire something wondrous for a wealthy but secretive client's collection. Guild members who previously failed to fulfill this assignment ended up missing. The collector promises to return your comrades if you provide what the collector seeks, but if you fail, you'll become part of the collection."),
      q('The Bill Comes Due', "Your guild master achieved their vaunted position by means of an otherworldly bargain. That price has come due, and they are desperate to avoid paying. You must defeat whatever's coming to collect the master's debt or find another acceptable payment."),
    ],
  },
  {
    id: 'military-force',
    name: 'Military Force',
    line: 5005,
    intro: [
      'Your group serves as a team of soldiers in a larger military force, one dedicated to combat missions or other dangerous tasks. You could be a band of mercenaries, a special forces unit, or a squad of regular infantry. Perhaps you protect a nation\'s people from monsters, or you fight secret battles in the wake of a war that has supposedly ended. Or the nation requires military forces at the edges of civilization to protect the frontier and to lead advancement into new territory.',
    ],
    quests: [
      q('Strike Force', 'You undertake a quick, strategic, and devastating attack against an enemy force.'),
      q('Defensive Operations', 'You must preserve the safety of an important location such as a civilian population center, a supply depot, or strategically critical bridge or seaport.'),
      q('Special Forces', 'You are assigned to a covert operation behind enemy lines. This is similar to the work of a spy or an assassin but with a broader scope. You engage in equipment sabotage or execute targeted strikes against high-value targets.'),
      q('Reconnaissance', 'You gather information on enemy troop numbers, placements, movement, or supply caches and routes.'),
      q('Seek and Destroy', 'You are responsible for hunting down specific high-value and dangerous targets, which include deserters, suspected enemy special forces, or magical war machines run amok.'),
      q('Siege', 'You are assigned to initiate a siege on an enemy stronghold or help break a siege in progress on an allied fortress.'),
    ],
  },
  {
    id: 'religious-order',
    name: 'Religious Order',
    line: 5097,
    intro: [
      "Your group acts in the service of a religious institution. The patronage of a religious order isn't simply a matter of each member of your party belonging to the same faith, though. The faith's administration, with its own resources, goals, and leaders, directly sponsors and guides your adventures.",
    ],
    quests: [
      q('Safe Escape', 'A band of the faithful wandered into territory hostile to your order. You must find them and escort them to safety.'),
      q('Relic Recovery', 'You seek a lost symbol of the order discovered in a dangerous place or in the hands of an enemy.'),
      q('Cult Hunt', 'You hunt a cell of zealots dangerous to your order or mortals at large.'),
      q('Desperate Pilgrimage', 'You protect members of the order as they participate in a pilgrimage that takes them through dangerous lands.'),
      q('Expunge Heresy', "You seek out the source of blasphemy that's taken root within the order."),
      q('Prevent Prophecy', 'A rival order stands on the cusp of fulfilling a prophecy with deadly ramifications. You strive to undermine their blasphemous agenda.'),
    ],
  },
  {
    id: 'sovereign',
    name: 'Sovereign',
    line: 5182,
    intro: [
      'A leader without allies is not long a leader. You serve a sovereign, a national figure or otherwise, and work to achieve their goals no matter the cost.',
      'As agents of a sovereign, you serve as diplomats or enforcers, spies or fixers, bringers of aid or executors of justice. You work within the system to uphold the status quo or step beyond the law to prevent war and worse. Politics, espionage, and mystery are facts of your world, as is hope and the fragile promise of peace.',
    ],
    quests: [
      q('International Espionage', 'You attempt to steal intelligence, national symbols, or super weapons from an enemy power.'),
      q('Undermine Rival', "You seek to weaken or remove a rival to the regent's rule, perhaps a general, an archdruid, or a noble with a claim to the throne."),
      q('Expel Corruption', 'You help the sovereign reform their government, rooting out institutional vices.'),
      q('Subvert Blame', 'The sovereign is caught in an embarrassing affair. Make it disappear.'),
      q('Test Heir', "You prepare the sovereign's heir for the challenge of taking the throne."),
      q('Desperate Diplomacy', 'You seek to make peace with a force or entity that could wipe out your nation.'),
    ],
  },
];

/** Plain text for copy and "Add to session note". */
export function patronText(p: GroupPatron): string {
  return [`Group patron: ${p.name}`, ...p.intro, 'Quests (d6):', ...p.quests.map((x, i) => `${i + 1}. ${x.title}. ${x.text}`), `Source: ${PATRON_SOURCE}`].join('\n');
}
