/**
 * Extra weapon-damage riders the player can tick before rolling weapon damage (player UX report O34).
 *
 * Only riders whose amount the PHB 2024 class or spell text states are listed. The app never decides
 * whether a rider applies (Advantage, an ally near the target, a hit this turn): the player ticks it.
 * Nothing is applied to a target or to hit points.
 *
 * Not listed, with the reason:
 *  - Rage Damage: the Barbarian's weapon and Unarmed Strike damage already include it while Rage is active (logic/attack-effects.ts, FEAT-004).
 *  - Divine Smite: a spell cast with a spell slot; its damage is rolled from the cast ("Roll damage",
 *    data/spell-damage.ts), not added to a weapon roll.
 *  - Eldritch Smite (Warlock invocation, PHB L6946): the extra damage depends on the level of the Pact Magic slot
 *    spent, and a rider spends a fixed amount, so it is not modelled (see .agents/tasks/attack-entries-audit/ambiguities.md).
 *  - Sear Undead: needs Turn Undead state this list does not model.
 *  - Commander's Strike (PHB L4275): the Superiority Die is added to a companion's damage roll, not to the
 *    character's own, so it is not a rider on the character's attacks.
 *
 * Amounts by class level come from the class feature tables. 1-based PHB lines refer to Docs/PlayersHandbook.md.
 */
import { getManeuver } from './maneuvers';
import { phbPageOfLine } from './phb-pages';

/** How much a rider adds. `byLevel` rows are [class level reached, value]; the highest row at or below the class level applies. */
export type RiderAmount =
  | { kind: 'dice'; byLevel: ReadonlyArray<readonly [number, string]> }
  | { kind: 'flat'; byLevel: ReadonlyArray<readonly [number, number]> }
  /** Extra damage equal to the level in the owning class. */
  | { kind: 'class-level' }
  /** Extra damage equal to the Proficiency Bonus (total character level). */
  | { kind: 'proficiency-bonus' }
  /** No damage: the rider is a printed effect on the target, shown as a note (Hill's Tumble). */
  | { kind: 'note' }
  /** Dice plus half the level in the owning class, rounded down (Zealot Divine Fury). */
  | { kind: 'half-level-dice'; dice: string }
  /** One die of the `spends` pool at its current size (Superiority Die, Psionic Energy Die), plus an ability modifier when `ability` is set. */
  | { kind: 'pool-die'; ability?: 'int' }
  /** One Martial Arts die at the Monk level, plus an ability modifier when `ability` is set. */
  | { kind: 'martial-arts-die'; ability?: 'wis' }
  /** A number of dice of this size equal to the Rage Damage bonus at the Barbarian level (Berserker Frenzy). */
  | { kind: 'rage-dice'; die: string };

export interface DamageRider {
  /** Stable id: `<classId>/<feature slug>` for a class feature, `spell/<spell id>` for a spell, `species/<species id>/<slug>` for a species trait. */
  id: string;
  /** Short name shown to the player, e.g. 'Sneak Attack'. */
  label: string;
  /** Owning class and the feature name exactly as in data/classes.ts. Absent for a spell rider. */
  classId?: string;
  featureName?: string;
  /**
   * A species trait rider (needs no class). choice limits it to the species choice the character made
   * (Goliath Giant Ancestry); minLevel is the character level the trait is gained.
   */
  species?: { id: string; choice?: { field: 'giantAncestry'; value: string }; minLevel?: number };
    /**
   * Ticking the rider spends `amount` uses of the tracker `resourceId` (ids in logic/resources.ts) through
   * spendResource, and un-ticking gives them back through regainResource (decision A4). Absent = free rider.
   * `name` is how the resource is named to the player.
   */
  spends?: { resourceId: string; amount: number; name: string };
  /**
   * A form effect that is a number shown with its breakdown while the rider is available (Celestial Revelation):
   * inner-radiance-aura = Radiant damage equal to your Proficiency Bonus at the end of each of your turns,
   * necrotic-shroud-save = the Charisma save DC 8 + Charisma modifier + Proficiency Bonus against Frightened,
   * maneuver-save-dc = the Battle Master save DC 8 + Strength or Dexterity modifier + Proficiency Bonus (PHB L4243).
   */
  formEffect?: 'inner-radiance-aura' | 'necrotic-shroud-save' | 'maneuver-save-dc';
  /** A printed side effect shown as a note next to the result, never applied (Frost's Chill Speed reduction). */
  effectNote?: string;
  /** Only a subclass feature: the subclass id (data/classes.ts) that owns `featureName` (needed when a base class feature has the same name). */
  subclassId?: string;
  /** A feat rider (needs no class): the feat id in data/feats.ts. */
  featId?: string;
  /** An Eldritch Invocation rider: the invocation id in data/invocations.ts. */
  invocationId?: string;
  /** A Battle Master maneuver rider: shown only when the character chose this maneuver (classChoices['fighter.maneuvers']). */
  maneuverId?: string;
  /** Riders in one group cannot be ticked together ('maneuver': "You can use only one maneuver per attack", PHB L4235). */
  group?: 'maneuver';
  /** The damage is dealt to a second creature, so it is rolled and shown on its own and never added to the total (Sweeping Attack). */
  separate?: boolean;
  /** The kind of attack the rider belongs to. Absent = any attack except a Wild Shape Beast attack. A rider with this is hidden when the attack is unknown. beastForm: 'also' = it adds to a Beast form's attack as well; 'only' = a Beast form's attack and nothing else. */
  appliesTo?: { attack?: 'weapon' | 'unarmed'; heavy?: boolean; pactWeapon?: boolean; strength?: boolean; beastForm?: 'also' | 'only' };
  /** Replaces the dice when the character has this class feature (Foe Slayer changes the Hunter's Mark die). */
  upgrade?: { classId: string; featureName: string; dice: string };
  amount: RiderAmount;
  /** Damage type as printed, e.g. 'the weapon's type' or 'Force'. */
  damageType: string;
  /** What the printed text requires. Shown, never evaluated. */
  condition: string;
  /** The text limits the rider to once on each of your turns. */
  oncePerTurn: boolean;
  /**
   * The rider can be added only while a tracked effect is active (data/feature-active.ts featureId for a
   * class feature such as Rage; a spell id for Hex and Hunter's Mark, which the player tracks after casting).
   */
  requires?: { featureId?: string; spellId?: string; hint: string };
  /** PHB citation (Docs/PlayersHandbook.md, 1-based lines). */
  cite: string;
}

const BASE_RIDERS: DamageRider[] = [
  {
    id: 'rogue/sneak-attack',
    label: 'Sneak Attack',
    classId: 'rogue',
    featureName: 'Sneak Attack',
    amount: {
      kind: 'dice',
      byLevel: [[1, '1d6'], [3, '2d6'], [5, '3d6'], [7, '4d6'], [9, '5d6'], [11, '6d6'], [13, '7d6'], [15, '8d6'], [17, '9d6'], [19, '10d6']],
    },
    damageType: "the weapon's type",
    condition:
      'A Finesse or Ranged weapon hit with Advantage, or with an ally within 5 feet of the target who is not Incapacitated and you have no Disadvantage.',
    oncePerTurn: true,
    cite: 'PHB p. 129, Rogue Features table p. 130',
  },
  {
    id: 'rogue/surprising-strikes',
    label: 'Surprising Strikes',
    classId: 'rogue',
    featureName: 'Assassinate',
    amount: { kind: 'class-level' },
    damageType: "the weapon's type",
    condition: 'Only when your Sneak Attack hits during the first round of a combat.',
    oncePerTurn: false,
    cite: 'PHB p. 134',
  },
  {
    id: 'barbarian/brutal-strike',
    label: 'Brutal Strike',
    classId: 'barbarian',
    featureName: 'Brutal Strike',
    amount: { kind: 'dice', byLevel: [[9, '1d10'], [17, '2d10']] },
    damageType: "the weapon's type",
    condition: 'You forgo the Advantage from Reckless Attack on that attack and it hits.',
    oncePerTurn: false,
    cite: 'PHB p. 53',
  },
  {
    id: 'cleric/divine-strike',
    label: 'Divine Strike',
    classId: 'cleric',
    featureName: 'Blessed Strikes',
    amount: { kind: 'dice', byLevel: [[7, '1d8'], [14, '2d8']] },
    damageType: 'Necrotic or Radiant (your choice)',
    condition: 'Only if you chose Divine Strike (not Potent Spellcasting) for Blessed Strikes. A weapon attack roll that hits.',
    oncePerTurn: true,
    cite: 'PHB p. 71',
  },
  {
    id: 'druid/primal-strike',
    label: 'Primal Strike',
    classId: 'druid',
    featureName: 'Elemental Fury',
    amount: { kind: 'dice', byLevel: [[7, '1d8'], [15, '2d8']] },
    damageType: 'Cold, Fire, Lightning, or Thunder (choose when you hit)',
    condition: 'Only if you chose Primal Strike (not Potent Spellcasting) for Elemental Fury. A weapon or Wild Shape Beast form attack roll that hits.',
    oncePerTurn: true,
    appliesTo: { beastForm: 'also' },
    cite: 'PHB p. 81',
  },
  {
    id: 'druid/improved-lunar-radiance',
    label: 'Improved Lunar Radiance',
    classId: 'druid',
    subclassId: 'moon',
    featureName: 'Lunar Form',
    amount: { kind: 'dice', byLevel: [[14, '2d10']] },
    damageType: 'Radiant',
    condition: 'Circle of the Moon, Lunar Form: a target you hit with a Wild Shape form\u2019s attack.',
    oncePerTurn: true,
    appliesTo: { beastForm: 'only' },
    cite: `PHB p. ${phbPageOfLine(3980)}`,
  },
  {
    id: 'ranger/colossus-slayer',
    label: 'Colossus Slayer',
    classId: 'ranger',
    featureName: "Hunter's Prey",
    amount: { kind: 'dice', byLevel: [[3, '1d8']] },
    damageType: "the weapon's type",
    condition: "Only if you chose Colossus Slayer for Hunter's Prey. A weapon hit on a target that is missing any of its Hit Points.",
    oncePerTurn: true,
    cite: 'PHB p. 127',
  },
  {
    id: 'paladin/radiant-strikes',
    label: 'Radiant Strikes',
    classId: 'paladin',
    featureName: 'Radiant Strikes',
    amount: { kind: 'dice', byLevel: [[11, '1d8']] },
    damageType: 'Radiant',
    condition: 'A hit with a Melee weapon or an Unarmed Strike.',
    oncePerTurn: false,
    cite: 'PHB p. 111',
  },
  {
    id: 'spell/hex',
    label: 'Hex',
    amount: { kind: 'dice', byLevel: [[1, '1d6']] },
    damageType: 'Necrotic',
    condition: 'Whenever you hit the cursed target with an attack roll.',
    oncePerTurn: false,
    requires: { spellId: 'hex', hint: 'Cast Hex and track it first.' },
    cite: 'PHB p. 285',
  },
  {
    id: 'spell/hunter-s-mark',
    label: "Hunter's Mark",
    amount: { kind: 'dice', byLevel: [[1, '1d6']] },
    damageType: 'Force',
    condition: 'Whenever you hit the marked target with an attack roll.',
    oncePerTurn: false,
    upgrade: { classId: 'ranger', featureName: 'Foe Slayer', dice: '1d10' }, // Foe Slayer (L5472-5474): the Hunter's Mark die is a d10 instead of a d6.
    requires: { spellId: 'hunter-s-mark', hint: "Cast Hunter's Mark and track it first." },
    cite: 'PHB p. 287',
  },
  // Goliath Giant Ancestry (PHB 2024 p. 192, Docs/PlayersHandbook.md L8184-8196). The chosen benefit can be used
  // Proficiency Bonus times per Long Rest, one shared pool (tracker species-trait.giant-ancestry).
  {
    id: 'species/goliath/fire-s-burn',
    label: "Fire's Burn",
    species: { id: 'goliath', choice: { field: 'giantAncestry', value: 'fire' } },
    spends: { resourceId: 'species-trait.giant-ancestry', amount: 1, name: 'Giant Ancestry' },
    amount: { kind: 'dice', byLevel: [[1, '1d10']] },
    damageType: 'Fire',
    condition: 'When you hit a target with an attack roll and deal damage to it.',
    oncePerTurn: false,
    cite: 'PHB p. 192',
  },
  {
    id: 'species/goliath/frost-s-chill',
    label: "Frost's Chill",
    species: { id: 'goliath', choice: { field: 'giantAncestry', value: 'frost' } },
    spends: { resourceId: 'species-trait.giant-ancestry', amount: 1, name: 'Giant Ancestry' },
    amount: { kind: 'dice', byLevel: [[1, '1d6']] },
    damageType: 'Cold',
    effectNote: "Frost's Chill: the target's Speed is reduced by 10 feet until the start of your next turn.",
    condition: 'When you hit a target with an attack roll and deal damage to it. Also reduces its Speed by 10 feet until the start of your next turn.',
    oncePerTurn: false,
    cite: 'PHB p. 192',
  },
  {
    id: 'species/goliath/hill-s-tumble',
    label: "Hill's Tumble",
    species: { id: 'goliath', choice: { field: 'giantAncestry', value: 'hill' } },
    spends: { resourceId: 'species-trait.giant-ancestry', amount: 1, name: 'Giant Ancestry' },
    amount: { kind: 'note' },
    damageType: 'no extra damage',
    effectNote: "Hill's Tumble: the target, if Large or smaller, has the Prone condition.",
    condition: 'When you hit a Large or smaller creature with an attack roll and deal damage to it. You can give that target the Prone condition.',
    oncePerTurn: false,
    cite: 'PHB p. 192',
  },
  // Aasimar Celestial Revelation (PHB 2024 p. 186, Docs/PlayersHandbook.md L8018-8030): once on each of your turns
  // while transformed, extra damage equal to your Proficiency Bonus, Necrotic for Necrotic Shroud, Radiant for
  // Heavenly Wings and Inner Radiance. The use is spent when you transform (data/feature-active.ts), not here.
  {
    id: 'species/aasimar/heavenly-wings',
    label: 'Celestial Revelation (Heavenly Wings)',
    species: { id: 'aasimar', minLevel: 3 },
    amount: { kind: 'proficiency-bonus' },
    damageType: 'Radiant',
    condition: 'When you deal damage to a target with an attack or a spell.',
    oncePerTurn: true,
    requires: { featureId: 'aasimar/heavenly-wings', hint: 'Start Heavenly Wings first.' },
    cite: 'PHB p. 186',
  },
  {
    id: 'species/aasimar/inner-radiance',
    label: 'Celestial Revelation (Inner Radiance)',
    species: { id: 'aasimar', minLevel: 3 },
    amount: { kind: 'proficiency-bonus' },
    damageType: 'Radiant',
    condition: 'When you deal damage to a target with an attack or a spell.',
    oncePerTurn: true,
    formEffect: 'inner-radiance-aura',
    requires: { featureId: 'aasimar/inner-radiance', hint: 'Start Inner Radiance first.' },
    cite: 'PHB p. 186',
  },
  {
    id: 'species/aasimar/necrotic-shroud',
    label: 'Celestial Revelation (Necrotic Shroud)',
    species: { id: 'aasimar', minLevel: 3 },
    amount: { kind: 'proficiency-bonus' },
    damageType: 'Necrotic',
    condition: 'When you deal damage to a target with an attack or a spell.',
    oncePerTurn: true,
    formEffect: 'necrotic-shroud-save',
    requires: { featureId: 'aasimar/necrotic-shroud', hint: 'Start Necrotic Shroud first.' },
    cite: 'PHB p. 186',
  },
];

const CLASS_AND_FEAT_RIDERS: DamageRider[] = [
  {
    // Ranger Fey Wanderer, Dreadful Strikes (L5712): 1d4 Psychic on a weapon hit, 1d6 at Ranger level 11, once per turn.
    id: 'ranger/dreadful-strikes',
    label: 'Dreadful Strikes',
    classId: 'ranger',
    subclassId: 'feyWanderer',
    featureName: 'Dreadful Strikes',
    appliesTo: { attack: 'weapon' },
    amount: { kind: 'dice', byLevel: [[3, '1d4'], [11, '1d6']] },
    damageType: 'Psychic',
    condition: 'When you hit a creature with a weapon. The target can take this extra damage only once per turn.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(5712)}`,
  },
  {
    // Ranger Gloom Stalker, Dread Ambusher: Dreadful Strike (L5775) 2d6 Psychic, Wisdom-modifier uses (minimum 1)
    // per Long Rest, once per turn; Stalker's Flurry (L5807) makes it 2d8 at Ranger level 11.
    id: 'ranger/dreadful-strike',
    label: 'Dreadful Strike',
    classId: 'ranger',
    subclassId: 'gloomStalker',
    featureName: 'Dread Ambusher',
    appliesTo: { attack: 'weapon' },
    spends: { resourceId: 'ranger.dread-ambusher', amount: 1, name: 'Dreadful Strike' },
    amount: { kind: 'dice', byLevel: [[3, '2d6'], [11, '2d8']] },
    damageType: 'Psychic',
    condition: 'When you attack a creature and hit it with a weapon. Uses: your Wisdom modifier (minimum of once) per Long Rest.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(5775)}`,
  },
  {
    // Barbarian Zealot, Divine Fury (L2645): first creature hit each turn while raging, 1d6 + half Barbarian level (round down).
    id: 'barbarian/divine-fury',
    label: 'Divine Fury',
    classId: 'barbarian',
    subclassId: 'zealot',
    featureName: 'Divine Fury',
    amount: { kind: 'half-level-dice', dice: '1d6' },
    damageType: 'Necrotic or Radiant (you choose the type each time)',
    condition: 'Your Rage is active and this is the first creature you hit this turn with a weapon or an Unarmed Strike.',
    oncePerTurn: true,
    requires: { featureId: 'barbarian/rage', hint: 'Start Rage first.' },
    cite: `PHB p. ${phbPageOfLine(2645)}`,
  },
  {
    // PHB 2024 Barbarian, Path of the Berserker, Level 3 Frenzy (Docs/PlayersHandbook.md L2563): 'roll a number of d6s equal to your Rage
    // Damage bonus'. The Docs text is OCR-damaged ('das'); the die and wording are confirmed by the owner from the printed page
    // (and match the SRD 5.2.1). Only a Strength-based attack qualifies, so the rider needs appliesTo.strength.
    id: 'barbarian/frenzy',
    label: 'Frenzy',
    classId: 'barbarian',
    subclassId: 'berserker',
    featureName: 'Frenzy',
    amount: { kind: 'rage-dice', die: 'd6' },
    appliesTo: { strength: true },
    damageType: "the weapon's or Unarmed Strike's type",
    condition:
      'Your Rage is active, you used Reckless Attack on this attack (the app does not track Reckless Attack, so tick this only if you did), and this is the first target you hit this turn with a Strength-based attack (a weapon or Unarmed Strike using Strength).',
    oncePerTurn: true,
    requires: { featureId: 'barbarian/rage', hint: 'Start Rage first.' },
    cite: `PHB p. ${phbPageOfLine(2563)}`,
  },
  {
    // Great Weapon Master, Heavy Weapon Mastery (L8722): + Proficiency Bonus with a Heavy weapon as part of the Attack action.
    id: 'feat/great-weapon-master',
    label: 'Great Weapon Master',
    featId: 'great-weapon-master',
    appliesTo: { attack: 'weapon', heavy: true },
    amount: { kind: 'proficiency-bonus' },
    damageType: "the weapon's type",
    condition: 'You hit with a Heavy weapon as part of the Attack action on your turn.',
    oncePerTurn: false,
    cite: `PHB p. ${phbPageOfLine(8722)}`,
  },
  {
    // Fighter Psi Warrior, Psionic Strike (L4441): once per turn after a weapon hit within 30 feet, spend a Psionic Energy Die,
    // Force damage = the die + Intelligence modifier. Die size by Fighter level from the table at L4426-4433.
    id: 'fighter/psionic-strike',
    label: 'Psionic Strike',
    classId: 'fighter',
    subclassId: 'psiWarrior',
    featureName: 'Psionic Power',
    appliesTo: { attack: 'weapon' },
    spends: { resourceId: 'fighter.psionic-energy-dice', amount: 1, name: 'Psionic Energy Dice' },
    amount: { kind: 'pool-die', ability: 'int' },
    damageType: 'Force',
    condition: 'Immediately after you hit a target within 30 feet of yourself with an attack and deal damage to it with a weapon.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(4441)}`,
  },
  {
    // Monk Warrior of Mercy, Hand of Harm (L4683): once per turn on an Unarmed Strike hit, 1 Focus Point,
    // Martial Arts die + Wisdom modifier Necrotic.
    id: 'monk/hand-of-harm',
    label: 'Hand of Harm',
    classId: 'monk',
    subclassId: 'mercy',
    featureName: 'Hand of Harm',
    appliesTo: { attack: 'unarmed' },
    spends: { resourceId: 'monk.focus-points', amount: 1, name: 'Focus Points' },
    amount: { kind: 'martial-arts-die', ability: 'wis' },
    damageType: 'Necrotic',
    condition:
      'You hit a creature with an Unarmed Strike and deal damage. From Monk level 6 you can also give the target the Poisoned condition until the end of your next turn.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(4683)}`,
  },
  {
    // Monk Warrior of the Elements, Elemental Epitome: Empowered Strikes (L4775), once per turn on an Unarmed Strike hit,
    // one Martial Arts die of the strike's own damage type, while Elemental Attunement is active (Monk level 17).
    id: 'monk/empowered-strikes',
    label: 'Empowered Strikes',
    classId: 'monk',
    subclassId: 'elements',
    featureName: 'Elemental Epitome',
    appliesTo: { attack: 'unarmed' },
    amount: { kind: 'martial-arts-die' },
    damageType: "the strike's type",
    condition: 'You hit a target with an Unarmed Strike while your Elemental Attunement is active.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(4775)}`,
  },
  {
    // Warlock invocation Lifedrinker (L7008): once per turn on a pact weapon hit, 1d6 Necrotic, Psychic, or Radiant.
    id: 'warlock/lifedrinker',
    label: 'Lifedrinker',
    invocationId: 'lifedrinker',
    appliesTo: { attack: 'weapon', pactWeapon: true },
    amount: { kind: 'dice', byLevel: [[1, '1d6']] },
    damageType: 'Necrotic, Psychic, or Radiant (your choice)',
    effectNote:
      'Lifedrinker: you can also expend one of your Hit Point Dice, roll it, and regain that many Hit Points plus your Constitution modifier (minimum of 1).',
    condition: 'You hit a creature with your pact weapon.',
    oncePerTurn: true,
    cite: `PHB p. ${phbPageOfLine(7008)}`,
  },
];

/**
 * Battle Master maneuvers that add the Superiority Die to a damage roll (PHB L4279-4309). Each is offered only when the
 * character chose it (classChoices['fighter.maneuvers']), spends one Superiority Die, and shows its saving throw as a note.
 * [maneuver id, name, PHB line, note shown with the result, condition, separate damage to a second creature].
 */
const MANEUVER_ROWS: ReadonlyArray<readonly [string, string, number, string, string, boolean?]> = [
  ['disarming-attack', 'Disarming Attack', 4279, 'Disarming Attack: the target must succeed on a Strength saving throw or drop one object of your choice that it is holding.', 'You hit a creature with an attack roll.'],
  ['distracting-strike', 'Distracting Strike', 4281, 'Distracting Strike: the next attack roll against the target by an attacker other than you has Advantage if it is made before the start of your next turn.', 'You hit a creature with an attack roll.'],
  ['feinting-attack', 'Feinting Attack', 4285, 'Feinting Attack: you spent the die as a Bonus Action to feint, and it is added to damage only if your next attack roll against that target this turn hits.', 'Your next attack roll after the feint hits.'],
  ['goading-attack', 'Goading Attack', 4287, 'Goading Attack: the target must succeed on a Wisdom saving throw or have Disadvantage on attack rolls against targets other than you until the end of your next turn.', 'You hit a creature with an attack roll.'],
  ['lunging-attack', 'Lunging Attack', 4289, 'Lunging Attack: you spent the die as a Bonus Action to take the Dash action, and it is added to damage only if you moved at least 5 feet in a straight line immediately before hitting with a melee attack as part of the Attack action.', 'You hit with a melee attack after moving at least 5 feet in a straight line.'],
  ['maneuvering-attack', 'Maneuvering Attack', 4291, 'Maneuvering Attack: a willing creature who can see or hear you can use its Reaction to move up to half its Speed without provoking an Opportunity Attack from the target.', 'You hit a creature with an attack roll.'],
  ['menacing-attack', 'Menacing Attack', 4293, 'Menacing Attack: the target must succeed on a Wisdom saving throw or have the Frightened condition until the end of your next turn.', 'You hit a creature with an attack roll.'],
  ['pushing-attack', 'Pushing Attack', 4299, 'Pushing Attack: if the target is Large or smaller, it must succeed on a Strength saving throw or be pushed up to 15 feet directly away from you.', 'You hit a creature with an attack roll using a weapon or an Unarmed Strike.'],
  ['riposte', 'Riposte', 4303, 'Riposte: use this on the melee attack you make as a Reaction when a creature misses you with a melee attack roll.', 'You hit with the melee attack you made as a Reaction after a creature missed you.'],
  ['sweeping-attack', 'Sweeping Attack', 4305, 'Sweeping Attack: choose another creature within 5 feet of the original target and within your reach. If the original attack roll would hit it, it takes this roll as damage of the same type. This damage is not added to the attack.', 'You hit a creature with a melee attack roll using a weapon or an Unarmed Strike.', true],
  ['trip-attack', 'Trip Attack', 4309, 'Trip Attack: if the target is Large or smaller, it must succeed on a Strength saving throw or have the Prone condition.', 'You hit a creature with an attack roll using a weapon or an Unarmed Strike.'],
];

const MANEUVER_RIDERS: DamageRider[] = MANEUVER_ROWS.map(([maneuverId, label, line, effectNote, condition, separate]) => ({
  id: `fighter/maneuver/${maneuverId}`,
  label,
  classId: 'fighter',
  subclassId: 'battleMaster',
  featureName: 'Combat Superiority',
  maneuverId,
  group: 'maneuver' as const,
  spends: { resourceId: 'fighter.superiority-dice', amount: 1, name: 'Superiority Dice' },
  amount: { kind: 'pool-die' as const },
  damageType: separate ? "the original attack's type, to a second creature" : 'the damage of the attack',
  effectNote,
  condition: `${condition} You can use only one maneuver per attack.`,
  oncePerTurn: false,
  ...(separate ? { separate: true } : {}),
  ...(getManeuver(maneuverId)?.save ? { formEffect: 'maneuver-save-dc' as const } : {}),
  cite: `PHB p. ${phbPageOfLine(line)}`,
}));

export const DAMAGE_RIDERS: readonly DamageRider[] = [...BASE_RIDERS, ...CLASS_AND_FEAT_RIDERS, ...MANEUVER_RIDERS];