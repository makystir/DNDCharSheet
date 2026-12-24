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
 *  - Frenzy (Path of the Berserker): the die size of "a number of dice equal to your Rage Damage bonus" is not
 *    readable in the checked-in PHB text (Docs/PlayersHandbook.md L2563 prints "d?s" as OCR noise), so it is not guessed.
 *  - Lifedrinker (Warlock invocation, PHB L7008) and Sear Undead: need invocation or Turn Undead state this
 *    list does not model.
 *
 * Amounts by class level come from the class feature tables. 1-based PHB lines refer to Docs/PlayersHandbook.md.
 */

/** How much a rider adds. `byLevel` rows are [class level reached, value]; the highest row at or below the class level applies. */
export type RiderAmount =
  | { kind: 'dice'; byLevel: ReadonlyArray<readonly [number, string]> }
  | { kind: 'flat'; byLevel: ReadonlyArray<readonly [number, number]> }
  /** Extra damage equal to the level in the owning class. */
  | { kind: 'class-level' }
  /** Extra damage equal to the Proficiency Bonus (total character level). */
  | { kind: 'proficiency-bonus' }
  /** No damage: the rider is a printed effect on the target, shown as a note (Hill's Tumble). */
  | { kind: 'note' };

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
   * Ticking the rider spends mount uses of the tracker esourceId (ids in logic/resources.ts) through
   * spendResource, and un-ticking gives them back through regainResource (decision A4). Absent = free rider.
   * 
ame is how the resource is named to the player.
   */
  spends?: { resourceId: string; amount: number; name: string };
  /**
   * A form effect that is a number shown with its breakdown while the rider is available (Celestial Revelation):
   * inner-radiance-aura = Radiant damage equal to your Proficiency Bonus at the end of each of your turns,
   * 
ecrotic-shroud-save = the Charisma save DC 8 + Charisma modifier + Proficiency Bonus against Frightened.
   */
  formEffect?: 'inner-radiance-aura' | 'necrotic-shroud-save';
  /** A printed side effect shown as a note next to the result, never applied (Frost's Chill Speed reduction). */
  effectNote?: string;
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

export const DAMAGE_RIDERS: readonly DamageRider[] = [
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
    cite: 'PHB p. 81',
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