/**
 * Full book text for class options that tooltips and pick lists show in full.
 *
 * The `summary` fields in invocations.ts, maneuvers.ts, metamagic.ts and
 * sidekicks.ts are short paraphrases used for search and compact lists. This file
 * holds the book wording, with OCR line-break hyphens repaired and paragraph
 * breaks kept as blank lines. Prerequisite lines are not repeated: the
 * invocation data carries them as fields.
 *
 * Sources:
 * - Invocations: PHB 2024 Warlock "Eldritch Invocation Options" (Docs/PlayersHandbook.md L6904-L7078)
 * - Maneuvers: PHB 2024 Fighter, Battle Master "Maneuver Options" (Docs/PlayersHandbook.md L4265-L4309)
 * - Metamagic: PHB 2024 Sorcerer "Metamagic Options" (Docs/PlayersHandbook.md L6373-L6428)
 * - Sidekick features: Tasha's 2020 (5e, 2014 rules) "Sidekicks" (Docs/TashasCauldronOfEverything.md L6972-L7275)
 */

export const INVOCATION_FULL_TEXT: Readonly<Record<string, string>> = {
  'agonizing-blast':
    "Choose one of your known Warlock cantrips that deals damage. You can add your Charisma modifier to that spell's damage rolls.\n\nRepeatable. You can gain this invocation more than once. Each time you do so, choose a different eligible cantrip.",
  'armor-of-shadows': 'You can cast Mage Armor on yourself without expending a spell slot.',
  'ascendant-step': 'You can cast Levitate on yourself without expending a spell slot.',
  'devils-sight': 'You can see normally in Dim Light and Darkness (both magical and nonmagical) within 120 feet of yourself.',
  'devouring-blade': 'The Extra Attack of your Thirsting Blade invocation confers two extra attacks rather than one.',
  'eldritch-mind': 'You have Advantage on Constitution saving throws that you make to maintain Concentration.',
  'eldritch-smite':
    'Once per turn when you hit a creature with your pact weapon, you can expend a Pact Magic spell slot to deal an extra 1d8 Force damage to the target, plus another 1d8 per level of the spell slot, and you can give the target the Prone condition if it is Huge or smaller.',
  'eldritch-spear':
    "Choose one of your known Warlock cantrips that deals damage and has a range of 10+ feet. When you cast that spell, its range increases by a number of feet equal to 30 times your Warlock level.\n\nRepeatable. You can gain this invocation more than once. Each time you do so, choose a different eligible cantrip.",
  'fiendish-vigor':
    "You can cast False Life on yourself without expending a spell slot. When you cast the spell with this feature, you don't roll the die for the Temporary Hit Points; you automatically get the highest number on the die.",
  'gaze-of-two-minds':
    "You can use a Bonus Action to touch a willing creature and perceive through its senses until the end of your next turn. As long as the creature is on the same plane of existence as you, you can take a Bonus Action on subsequent turns to maintain this connection, extending the duration until the end of your next turn. The connection ends if you don't maintain it in this way.\n\nWhile perceiving through the other creature's senses, you benefit from any special senses possessed by that creature, and you can cast spells as if you were in your space or the other creature's space if the two of you are within 60 feet of each other.",
  'gift-of-the-depths':
    'You can breathe underwater, and you gain a Swim Speed equal to your Speed.\n\nYou can also cast Water Breathing once without expending a spell slot. You regain the ability to cast it in this way again when you finish a Long Rest.',
  'gift-of-the-protectors':
    "A new page appears in your Book of Shadows when you conjure it. With your permission, a creature can take an action to write its name on that page, which can contain a number of names equal to your Charisma modifier (minimum of one name).\n\nWhen any creature whose name is on the page is reduced to 0 Hit Points but not killed outright, the creature magically drops to 1 Hit Point instead. Once this magic is triggered, no creature can benefit from it until you finish a Long Rest.\n\nAs a Magic action, you can erase a name on the page by touching it.",
  'investment-of-the-chain-master':
    'When you cast Find Familiar, you infuse the summoned familiar with a measure of your eldritch power, granting the creature the following benefits.\n\nAerial or Aquatic. The familiar gains either a Fly Speed or a Swim Speed (your choice) of 40 feet.\n\nQuick Attack. As a Bonus Action, you can command the familiar to take the Attack action.\n\nNecrotic or Radiant Damage. Whenever the familiar deals Bludgeoning, Piercing, or Slashing damage, you can make it deal Necrotic or Radiant damage instead.\n\nYour Save DC. If the familiar forces a creature to make a saving throw, it uses your spell save DC.\n\nResistance. When the familiar takes damage, you can take a Reaction to grant it Resistance against that damage.',
  'lessons-of-the-first-ones':
    'You have received knowledge from an elder entity of the multiverse, allowing you to gain one Origin feat of your choice (see chapter 5).\n\nRepeatable. You can gain this invocation more than once. Each time you do so, choose a different Origin feat.',
  lifedrinker:
    'Once per turn when you hit a creature with your pact weapon, you can deal an extra 1d6 Necrotic, Psychic, or Radiant damage (your choice) to the creature, and you can expend one of your Hit Point Dice to roll it and regain a number of Hit Points equal to the roll plus your Constitution modifier (minimum of 1 Hit Point).',
  'mask-of-many-faces': 'You can cast Disguise Self without expending a spell slot.',
  'master-of-myriad-forms': 'You can cast Alter Self without expending a spell slot.',
  'misty-visions': 'You can cast Silent Image without expending a spell slot.',
  'one-with-shadows': "While you're in an area of Dim Light or Darkness, you can cast Invisibility on yourself without expending a spell slot.",
  'otherworldly-leap': 'You can cast Jump on yourself without expending a spell slot.',
  'pact-of-the-blade':
    "As a Bonus Action, you can conjure a pact weapon in your hand (a Simple or Martial Melee weapon of your choice with which you bond) or create a bond with a magic weapon you touch; you can't bond with a magic weapon if someone else is attuned to it or another Warlock is bonded with it. Until the bond ends, you have proficiency with the weapon, and you can use it as a Spellcasting Focus.\n\nYour bond with the weapon ends if you use this feature's Bonus Action again, if the weapon is more than 5 feet away from you for 1 minute or more, or if you die. A conjured weapon disappears when the bond ends.\n\nWhenever you attack with the bonded weapon, you can use your Charisma modifier for the attack and damage rolls instead of using Strength or Dexterity; and you can cause the weapon to deal Necrotic, Psychic, or Radiant damage or its normal damage type.",
  'pact-of-the-chain':
    "You learn the Find Familiar spell and can cast it as a Magic action without expending a spell slot.\n\nWhen you cast the spell, you choose one of the normal forms for your familiar or one of the following special forms: Imp, Pseudodragon, Quasit, Skeleton, Slaad Tadpole, Sphinx of Wonder, Sprite, or Venomous Snake (see appendix B for the familiar's stat block).\n\nAdditionally, when you take the Attack action, you can forgo one of your own attacks to allow your familiar to make one attack of its own with its Reaction.",
  'pact-of-the-tome':
    'Stitching together strands of shadow, you conjure forth a book in your hand at the end of a Short or Long Rest. This Book of Shadows (you determine its appearance) contains eldritch magic that only you can access, granting you the benefits below. The book disappears if you conjure another book with this feature or if you die.\n\nCantrips and Rituals. When the book appears, choose three cantrips, and choose two level 1 spells that have the Ritual tag. The spells can be from any class\'s spell list, and they must be spells you don\'t already have prepared. While the book is on your person, you have the chosen spells prepared, and they function as Warlock spells for you.\n\nSpellcasting Focus. You can use the book as a Spellcasting Focus.',
  'repelling-blast':
    'Choose one of your known Warlock cantrips that requires an attack roll. When you hit a Large or smaller creature with that cantrip, you can push the creature up to 10 feet straight away from you.\n\nRepeatable. You can gain this invocation more than once. Each time you do so, choose a different eligible cantrip.',
  'thirsting-blade':
    'You gain the Extra Attack feature for your pact weapon only. With that feature, you can attack twice with the weapon instead of once when you take the Attack action on your turn.',
  'visions-of-distant-realms': 'You can cast Arcane Eye without expending a spell slot.',
  'whispers-of-the-grave': 'You can cast Speak with Dead without expending a spell slot.',
  'witch-sight': 'You have Truesight with a range of 30 feet.',
};

export const MANEUVER_FULL_TEXT: Readonly<Record<string, string>> = {
  ambush:
    'When you make a Dexterity (Stealth) check or an Initiative roll, you can expend one Superiority Die and add the die to the roll, unless you have the Incapacitated condition.',
  'bait-and-switch':
    "When you're within 5 feet of a creature on your turn, you can expend one Superiority Die and switch places with that creature, provided you spend at least 5 feet of movement and the creature is willing and doesn't have the Incapacitated condition. This movement doesn't provoke Opportunity Attacks.\n\nRoll the Superiority Die. Until the start of your next turn, you or the other creature (your choice) gains a bonus to AC equal to the number rolled.",
  'commanders-strike':
    "When you take the Attack action on your turn, you can replace one of your attacks to direct one of your companions to strike. When you do so, choose a willing creature who can see or hear you and expend one Superiority Die. That creature can immediately use its Reaction to make one attack with a weapon or an Unarmed Strike, adding the Superiority Die to the attack's damage roll on a hit.",
  'commanding-presence':
    'When you make a Charisma (Intimidation, Performance, or Persuasion) check, you can expend one Superiority Die and add that die to the roll.',
  'disarming-attack':
    "When you hit a creature with an attack roll, you can expend one Superiority Die to attempt to disarm the target. Add the Superiority Die roll to the attack's damage roll. The target must succeed on a Strength saving throw or drop one object of your choice that it's holding, with the object landing in its space.",
  'distracting-strike':
    "When you hit a creature with an attack roll, you can expend one Superiority Die to distract the target. Add the Superiority Die roll to the attack's damage roll. The next attack roll against the target by an attacker other than you has Advantage if the attack is made before the start of your next turn.",
  'evasive-footwork':
    'As a Bonus Action, you can expend one Superiority Die and take the Disengage action. You also roll the die and add the number rolled to your AC until the start of your next turn.',
  'feinting-attack':
    "As a Bonus Action, you can expend one Superiority Die to feint, choosing one creature within 5 feet of yourself as your target. You have Advantage on your next attack roll against that target this turn. If that attack hits, add the Superiority Die to the attack's damage roll.",
  'goading-attack':
    "When you hit a creature with an attack roll, you can expend one Superiority Die to attempt to goad the target into attacking you. Add the Superiority Die to the attack's damage roll. The target must succeed on a Wisdom saving throw or have Disadvantage on attack rolls against targets other than you until the end of your next turn.",
  'lunging-attack':
    "As a Bonus Action, you can expend one Superiority Die and take the Dash action. If you move at least 5 feet in a straight line immediately before hitting with a melee attack as part of the Attack action on this turn, you can add the Superiority Die to the attack's damage roll.",
  'maneuvering-attack':
    "When you hit a creature with an attack roll, you can expend one Superiority Die to maneuver one of your comrades into another position. Add the Superiority Die roll to the attack's damage roll, and choose a willing creature who can see or hear you. That creature can use its Reaction to move up to half its Speed without provoking an Opportunity Attack from the target of your attack.",
  'menacing-attack':
    "When you hit a creature with an attack roll, you can expend one Superiority Die to attempt to frighten the target. Add the Superiority Die to the attack's damage roll. The target must succeed on a Wisdom saving throw or have the Frightened condition until the end of your next turn.",
  parry:
    'When another creature damages you with a melee attack roll, you can take a Reaction and expend one Superiority Die to reduce the damage by the number you roll on your Superiority Die plus your Strength or Dexterity modifier (your choice).',
  'precision-attack':
    'When you miss with an attack roll, you can expend one Superiority Die, roll that die, and add it to the attack roll, potentially causing the attack to hit.',
  'pushing-attack':
    "When you hit a creature with an attack roll using a weapon or an Unarmed Strike, you can expend one Superiority Die to attempt to drive the target back. Add the Superiority Die to the attack's damage roll. If the target is Large or smaller, it must succeed on a Strength saving throw or be pushed up to 15 feet directly away from you.",
  rally:
    'As a Bonus Action, you can expend one Superiority Die to bolster the resolve of a companion. Choose an ally of yours within 30 feet of yourself who can see or hear you. That creature gains Temporary Hit Points equal to the Superiority Die roll plus half your Fighter level (round down).',
  riposte:
    "When a creature misses you with a melee attack roll, you can take a Reaction and expend one Superiority Die to make a melee attack roll with a weapon or an Unarmed Strike against the creature. If you hit, add the Superiority Die to the attack's damage.",
  'sweeping-attack':
    "When you hit a creature with a melee attack roll using a weapon or an Unarmed Strike, you can expend one Superiority Die to attempt to damage another creature. Choose another creature within 5 feet of the original target and within your reach. If the original attack roll would hit the second creature, it takes damage equal to the number you roll on your Superiority Die. The damage is of the same type dealt by the original attack.",
  'tactical-assessment':
    'When you make an Intelligence (History or Investigation) check or a Wisdom (Insight) check, you can expend one Superiority Die and add that die to the ability check.',
  'trip-attack':
    "When you hit a creature with an attack roll using a weapon or an Unarmed Strike, you can expend one Superiority Die and add the die to the attack's damage roll. If the target is Large or smaller, it must succeed on a Strength saving throw or have the Prone condition.",
};

export const METAMAGIC_FULL_TEXT: Readonly<Record<string, string>> = {
  'careful-spell':
    "When you cast a spell that forces other creatures to make a saving throw, you can protect some of those creatures from the spell's full force. To do so, spend 1 Sorcery Point and choose a number of those creatures up to your Charisma modifier (minimum of one creature). A chosen creature automatically succeeds on its saving throw against the spell, and it takes no damage if it would normally take half damage on a successful save.",
  'distant-spell':
    "When you cast a spell that has a range of at least 5 feet, you can spend 1 Sorcery Point to double the spell's range. Or when you cast a spell that has a range of Touch, you can spend 1 Sorcery Point to make the spell's range 30 feet.",
  'empowered-spell':
    "When you roll damage for a spell, you can spend 1 Sorcery Point to reroll a number of the damage dice up to your Charisma modifier (minimum of one), and you must use the new rolls.\n\nYou can use Empowered Spell even if you've already used a different Metamagic option during the casting of the spell.",
  'extended-spell':
    'When you cast a spell that has a duration of 1 minute or longer, you can spend 1 Sorcery Point to double its duration to a maximum duration of 24 hours.\n\nIf the affected spell requires Concentration, you have Advantage on any saving throw you make to maintain that Concentration.',
  'heightened-spell':
    'When you cast a spell that forces a creature to make a saving throw, you can spend 2 Sorcery Points to give one target of the spell Disadvantage on saves against the spell.',
  'quickened-spell':
    "When you cast a spell that has a casting time of an action, you can spend 2 Sorcery Points to change the casting time to a Bonus Action for this casting. You can't modify a spell in this way if you've already cast a level 1+ spell on the current turn, nor can you cast a level 1+ spell on this turn after modifying a spell in this way.",
  'seeking-spell':
    "If you make an attack roll for a spell and miss, you can spend 1 Sorcery Point to reroll the d20, and you must use the new roll.\n\nYou can use Seeking Spell even if you've already used a different Metamagic option during the casting of the spell.",
  'subtle-spell':
    'When you cast a spell, you can spend 1 Sorcery Point to cast it without any Verbal, Somatic, or Material components, except Material components that are consumed by the spell or that have a cost specified in the spell.',
  'transmuted-spell':
    'When you cast a spell that deals a type of damage from the following list, you can spend 1 Sorcery Point to change that damage type to one of the other listed types: Acid, Cold, Fire, Lightning, Poison, Thunder.',
  'twinned-spell':
    "When you cast a spell, such as Charm Person, that can be cast with a higher-level spell slot to target an additional creature, you can spend 1 Sorcery Point to increase the spell's effective level by 1.",
};

/** Tasha's 2020 (5e, 2014 rules). Keyed by sidekick feature id (`<classId>.<slug>`). */
export const SIDEKICK_FEATURE_FULL_TEXT: Readonly<Record<string, string>> = {
  'expert.bonus-proficiencies':
    'The sidekick gains proficiency in one saving throw of your choice: Dexterity, Intelligence, or Charisma.\n\nIn addition, the sidekick gains proficiency in five skills of your choice, and it gains proficiency with light armor. If it is a humanoid or has a simple or martial weapon in its stat block, it also gains proficiency with all simple weapons and with two tools of your choice.',
  'expert.helpful':
    'The sidekick is adept at giving well-timed assistance; the sidekick can take the Help action as a bonus action.',
  'expert.cunning-action':
    "The sidekick's agility or quick thinking allows it to act speedily. On its turn in combat, it can take the Dash, Disengage, or Hide action as a bonus action.",
  'expert.expertise':
    "Choose two of the sidekick's skill proficiencies. The sidekick's proficiency bonus is doubled for any ability check it makes that uses any of the chosen proficiencies.\n\nAt 15th level, choose two more of the sidekick's skill proficiencies to gain this benefit.",
  'expert.ability-score-improvement':
    "At 4th level and again at 8th, 10th, 12th, 16th, and 19th level, the sidekick increases one ability score of your choice by 2, or the sidekick increases two ability scores of your choice by 1. The sidekick can't increase an ability score above 20 using this feature.",
  'expert.coordinated-strike':
    'The sidekick is adept at fighting in concert with a companion. When the sidekick uses its Helpful feature to aid an ally in attacking a creature, that target can be up to 30 feet away from the sidekick, and the sidekick can deal an extra 2d6 damage to it the next time the sidekick hits it with an attack roll before the end of the current turn. The extra damage is the same type of damage dealt by the attack.',
  'expert.evasion':
    "Because of extraordinary good luck, the sidekick is skilled at avoiding danger. When the sidekick is subjected to an effect that allows it to make a Dexterity saving throw to take only half damage, it instead takes no damage if it succeeds on the saving throw, and only half damage if it failed. The sidekick doesn't benefit from this feature while incapacitated.",
  'expert.inspiring-help':
    "When the sidekick takes the Help action, the creature who receives the help also gains a 1d6 bonus to the d20 roll. If that roll is an attack roll, the creature can forgo adding the bonus to it, and then if the attack hits, the creature can add the bonus to the attack's damage roll against one target.\n\nAt 20th level, the bonus increases to 2d6.",
  'expert.reliable-talent':
    'The sidekick has refined its skills to an exceptional degree. Whenever the sidekick makes an ability check that includes its whole proficiency bonus, it can treat a d20 roll of 9 or lower as a 10.',
  'expert.sharp-mind':
    'The sidekick gains proficiency in one of the following saving throws of your choice: Intelligence, Wisdom, or Charisma.',
  'spellcaster.bonus-proficiencies':
    'The sidekick gains proficiency in one saving throw of your choice: Wisdom, Intelligence, or Charisma.\n\nIn addition, the sidekick gains proficiency in two skills of your choice from the following list: Arcana, History, Insight, Investigation, Medicine, Performance, Persuasion, and Religion.\n\nThe sidekick gains proficiency with light armor, and if it is a humanoid or has a simple or martial weapon in its stat block, it also gains proficiency with all simple weapons.',
  'spellcaster.spellcasting':
    "The sidekick gains the ability to cast spells. (If the creature already has the Spellcasting trait, this feature replaces that trait.) Choose the Spellcaster's role: Mage, Healer, or Prodigy. This choice determines the spell list and spellcasting ability used by the sidekick, as shown on the Spellcasting table (Mage: Wizard list, Intelligence; Healer: Cleric and Druid lists, Wisdom; Prodigy: Bard and Warlock lists, Charisma).\n\nSpell Slots. The Spellcaster table shows how many spell slots the sidekick has to cast its Spellcaster spells of 1st level and higher. To cast one of these spells, the sidekick must expend a slot of the spell's level or higher. The sidekick regains all expended spell slots when it finishes a long rest.\n\nSpells Known. The sidekick knows two cantrips and one 1st-level spell of your choice from its spell list. Here are recommendations for a 1st-level spellcaster of each role:\nMage: mage hand, ray of frost, thunderwave\nHealer: cure wounds, guidance, sacred flame\nProdigy: eldritch blast, healing word, light\n\nThe Cantrips Known and Spells Known columns of the Spellcaster table shows when the sidekick learns more spells of your choice. Each of the spells in the Spells Known column must be of a level for which the sidekick has spell slots, as shown on the table. For instance, when the sidekick reaches 5th level in this class, it can learn one new spell of 1st or 2nd level.\n\nAdditionally, when the sidekick gains a level in this class, you can choose one of the spells it knows from this class and replace it with another spell from its spell list. The new spell must be a cantrip or of a level for which the sidekick has spell slots.\n\nSpellcasting Ability. The sidekick's spellcasting ability for these spells depends on the choice you made on the Spellcasting table.\n\nThe sidekick uses its spellcasting ability whenever a spell refers to that ability. In addition, it uses its spellcasting ability modifier when setting the saving throw DC for a spell it casts and when making an attack roll with one.\n\nSpell save DC = 8 + sidekick's proficiency bonus + spellcasting ability modifier\nSpell attack modifier = sidekick's proficiency bonus + spellcasting ability modifier\n\nSpellcasting Focus. The sidekick can use a focus for its spells depending on the choice you made on the Spellcasting table. A Mage can use an arcane focus, a Priest can use a holy symbol, and a Prodigy can use an arcane focus or a musical instrument.",
  'spellcaster.ability-score-improvement':
    "At 4th level and again at 8th, 12th, 16th, and 18th level, the sidekick increases one ability score of your choice by 2, or the sidekick increases two ability scores of your choice by 1. The sidekick can't increase an ability score above 20 using this feature.",
  'spellcaster.potent-cantrips': 'The sidekick can add its spellcasting ability modifier to the damage it deals with any cantrip.',
  'spellcaster.empowered-spells':
    "Choose one school of magic. Whenever the sidekick casts a spell of that school by expending a spell slot, the sidekick can add its spellcasting ability modifier to the spell's damage roll or healing roll, if any.",
  'spellcaster.focused-casting': "Taking damage can't break the sidekick's concentration on a spell.",
  'warrior.bonus-proficiencies':
    'The sidekick gains proficiency in one saving throw of your choice: Strength, Dexterity, or Constitution.\n\nIn addition, the sidekick gains proficiency in two skills of your choice from the following list: Acrobatics, Animal Handling, Athletics, Intimidation, Nature, Perception, and Survival.\n\nThe sidekick gains proficiency with all armor, and if it is a humanoid or has a simple or martial weapon in its stat block, it gains proficiency with shields and all simple and martial weapons.',
  'warrior.martial-role':
    "Each warrior focuses on offense or defense in their training. Choose one of the following options:\n\nAttacker. The sidekick gains a +2 bonus to all attack rolls.\n\nDefender. The sidekick can use its reaction to impose disadvantage on the attack roll of a creature within 5 feet of it whose target isn't the sidekick, provided the sidekick can see the attacker.",
  'warrior.second-wind':
    'The sidekick can use a bonus action on its turn to regain hit points equal to 1d10 + its level in this class. Once it uses this feature, it must finish a short or long rest before it can use it again.\n\nThe sidekick can use this feature twice between rests starting at 20th level.',
  'warrior.improved-critical': "The sidekick's attack rolls score a critical hit on a roll of 19 or 20 on the d20.",
  'warrior.ability-score-improvement':
    "At 4th level and again at 8th, 12th, 14th, 16th, and 19th level, the sidekick increases one ability score of your choice by 2, or the sidekick increases two ability scores of your choice by 1. The sidekick can't increase an ability score above 20 using this feature.",
  'warrior.extra-attack':
    'The sidekick can attack twice, instead of once, whenever it takes the Attack action on its turn.\n\nThe number of attacks increases to three when the sidekick reaches 15th level.\n\nIf the sidekick has the Multiattack action, it can use Extra Attack or Multiattack on a turn, not both.',
  'warrior.battle-readiness': 'The sidekick has advantage on initiative rolls.',
  'warrior.improved-defense': "The sidekick's Armor Class increases by 1.",
  'warrior.indomitable':
    "The sidekick can reroll a saving throw that it fails, but it must use the new roll. When it uses this feature, it can't use the feature again until it finishes a long rest.\n\nThe sidekick can use this feature twice between long rests starting at 18th level.",
};
