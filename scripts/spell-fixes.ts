/**
 * Effect-text corrections for spells whose PHB 2024 prose the two-column OCR
 * scrambled (paragraphs spliced into the wrong spell, dropped across a page
 * break, duplicated, or replaced by an illustration caption) or left with a
 * misread glyph. Merged into SPELL_OVERRIDES by scripts/spell-overrides.ts.
 *
 * Every entry restores the verbatim PHB 2024 "Spell Descriptions" text (page
 * cited per entry). Nothing is invented (rules-compliance rule 1): replacement
 * text comes from the readable PHB PDF text layer and the page image, and each
 * single-word fix repairs an OCR glyph whose correct reading is fixed by the
 * surrounding sentence. `effectEdits` throws if its anchor text is not found, so
 * a change in the source markdown cannot silently skip a fix.
 */
import type { SpellOverride } from './spell-overrides.ts';
import type { ParsedSpell } from './spell-extract.ts';

const P = (text: string): string => text.replace(/\n(?!- )/g, '\n\n');


/**
 * Spells the markdown parser cannot see on their own: the OCR fused the
 * "DAYLIGHT ..." and "MAGIC WEAPON ..." headings into the preceding spell's text
 * (Darkvision, Magic Mouth), so no block starts for them. They were hand-added
 * to src/data/spells.ts in commit 17eae25, which left `gen:spells:check` failing.
 * Declaring them here makes the generator reproduce them. Fields were checked
 * against the PHB 2024 text (Daylight p.260, Magic Weapon p.293).
 */
export const EXTRA_SPELLS: ParsedSpell[] = [
  {
    name: 'Daylight',
    level: 3,
    school: 'evocation',
    classes: ['cleric', 'druid', 'paladin', 'ranger', 'sorcerer'],
    castingTime: 'Action',
    range: '60 feet',
    components: { verbal: true, somatic: true },
    duration: '1 hour',
    concentration: false,
    ritual: false,
    effect:
      "For the duration, sunlight spreads from a point within range and fills a 60-foot-radius Sphere. The sunlight's area is Bright Light and sheds Dim Light for an additional 60 feet.\n\nAlternatively, you cast the spell on an object that isn't being worn or carried, causing the sunlight to fill a 60-foot Emanation originating from that object. Covering that object with something opaque, such as a bowl or helm, blocks the sunlight.\n\nIf any of this spell's area overlaps with an area of Darkness created by a spell of level 3 or lower, that other spell is dispelled.",
    flags: ['override:PHB 2024 p.260: Daylight heading was fused into Darkvision by OCR; declared explicitly.'],
  },
  {
    name: 'Magic Weapon',
    level: 2,
    school: 'transmutation',
    classes: ['paladin', 'ranger', 'sorcerer', 'wizard'],
    castingTime: 'Bonus Action',
    range: 'Touch',
    components: { verbal: true, somatic: true },
    duration: '1 hour',
    concentration: false,
    ritual: false,
    effect:
      'You touch a nonmagical weapon. Until the spell ends, that weapon becomes a magic weapon with a +1 bonus to attack rolls and damage rolls. The spell ends early if you cast it again.\n\nUsing a Higher-Level Spell Slot. The bonus increases to +2 with a level 3-5 spell slot. The bonus increases to +3 with a level 6+ spell slot.',
    flags: ['override:PHB 2024 p.293: Magic Weapon heading was fused into Magic Mouth by OCR; declared explicitly.'],
  },
];
export const SPELL_FIX_OVERRIDES: Record<string, SpellOverride> = {
  // PHB 2024 p.322-323: the Summon spell text carried another spirit's stat block; the blocks live in src/data/summon-spirits.ts.
  'summon-beast': {
    patch: {
      effect: P(
        "You call forth a bestial spirit. It manifests in an unoccupied space that you can see within range and uses the Bestial Spirit stat block. When you cast the spell, choose an environment: Air, Land, or Water. The creature resembles an animal of your choice that is native to the chosen environment, which determines certain details in its stat block. The creature disappears when it drops to 0 Hit Points or when the spell ends.\nThe creature is an ally to you and your allies. In combat, the creature shares your Initiative count, but it takes its turn immediately after yours. It obeys your verbal commands (no action required by you). If you don't issue any, it takes the Dodge action and uses its movement to avoid danger.\nUsing a Higher-Level Spell Slot. Use the spell slot's level for the spell's level in the stat block.",
      ),
    },
    reason:
      'PHB 2024 p.322-323: the OCR spliced another spirit stat block into this spell; restored the printed spell text only (stat blocks are in src/data/summon-spirits.ts).',
  },
  // PHB 2024 p.323: the Summon spell text carried another spirit's stat block; the blocks live in src/data/summon-spirits.ts.
  'summon-celestial': {
    patch: {
      effect: P(
        "You call forth a Celestial spirit. It manifests in an angelic form in an unoccupied space that you can see within range and uses the Celestial Spirit stat block. When you cast the spell, choose Avenger or Defender. Your choice determines certain details in its stat block. The creature disappears when it drops to 0 Hit Points or when the spell ends.\nThe creature is an ally to you and your allies. In combat, the creature shares your Initiative count, but it takes its turn immediately after yours. It obeys your verbal commands (no action required by you). If you don't issue any, it takes the Dodge action and uses its movement to avoid danger.\nUsing a Higher-Level Spell Slot. Use the spell slot's level for the spell's level in the stat block.",
      ),
    },
    reason:
      'PHB 2024 p.323: the OCR spliced another spirit stat block into this spell; restored the printed spell text only (stat blocks are in src/data/summon-spirits.ts).',
  },
  // PHB 2024 p.324: the Summon spell text carried another spirit's stat block; the blocks live in src/data/summon-spirits.ts.
  'summon-dragon': {
    patch: {
      effect: P(
        "You call forth a Dragon spirit. It manifests in an unoccupied space that you can see within range and uses the Draconic Spirit stat block. The creature disappears when it drops to 0 Hit Points or when the spell ends.\nThe creature is an ally to you and your allies. In combat, the creature shares your Initiative count, but it takes its turn immediately after yours. It obeys your verbal commands (no action required by you). If you don't issue any, it takes the Dodge action and uses its movement to avoid danger.\nUsing a Higher-Level Spell Slot. Use the spell slot's level for the spell's level in the stat block.",
      ),
    },
    reason:
      'PHB 2024 p.324: the OCR spliced another spirit stat block into this spell; restored the printed spell text only (stat blocks are in src/data/summon-spirits.ts).',
  },
  // PHB 2024 p.326-327: the Summon spell text carried another spirit's stat block; the blocks live in src/data/summon-spirits.ts.
  'summon-fiend': {
    patch: {
      effect: P(
        "You call forth a fiendish spirit. It manifests in an unoccupied space that you can see within range and uses the Fiendish Spirit stat block. When you cast the spell, choose Demon, Devil, or Yugoloth. The creature resembles a Fiend of the chosen type, which determines certain details in its stat block. The creature disappears when it drops to 0 Hit Points or when the spell ends.\nThe creature is an ally to you and your allies. In combat, the creature shares your Initiative count, but it takes its turn immediately after yours. It obeys your verbal commands (no action required by you). If you don't issue any, it takes the Dodge action and uses its movement to avoid danger.\nUsing a Higher-Level Spell Slot. Use the spell slot's level for the spell's level in the stat block.",
      ),
    },
    reason:
      'PHB 2024 p.326-327: the OCR spliced another spirit stat block into this spell; restored the printed spell text only (stat blocks are in src/data/summon-spirits.ts).',
  },
  // PHB 2024 p.328: the Summon spell text carried another spirit's stat block; the blocks live in src/data/summon-spirits.ts.
  'summon-undead': {
    patch: {
      effect: P(
        "You call forth an Undead spirit. It manifests in an unoccupied space that you can see within range and uses the Undead Spirit stat block. When you cast the spell, choose the creature's form: Ghostly, Putrid, or Skeletal. The spirit resembles an Undead creature with the chosen form, which determines certain details in its stat block. The creature disappears when it drops to 0 Hit Points or when the spell ends.\nThe creature is an ally to you and your allies. In combat, the creature shares your Initiative count, but it takes its turn immediately after yours. It obeys your verbal commands (no action required by you). If you don't issue any, it takes the Dodge action and uses its movement to avoid danger.\nUsing a Higher-Level Spell Slot. Use the spell slot's level for the spell's level in the stat block.",
      ),
    },
    reason:
      'PHB 2024 p.328: the OCR spliced another spirit stat block into this spell; restored the printed spell text only (stat blocks are in src/data/summon-spirits.ts).',
  },
  darkvision: {
    patch: { effect: 'For the duration, a willing creature you touch has Darkvision with a range of 150 feet.' },
    reason: 'PHB 2024 p.260: the Daylight spell text had been fused onto Darkvision; trimmed to Darkvision only.',
  },
  'magic-mouth': {
    patch: {
      effect:
        "You implant a message within an object in range-a message that is uttered when a trigger condition is met. Choose an object that you can see and that isn't being worn or carried by another creature. Then speak the message, which must be 25 words or fewer, though it can be delivered over as long as 10 minutes. Finally, determine the circumstance that will trigger the spell to deliver your message.\n\nWhen that trigger occurs, a magical mouth appears on the object and recites the message in your voice and at the same volume you spoke. If the object you chose has a mouth or something that looks like a mouth (for example, the mouth of a statue), the magical mouth appears there, so the words appear to come from the object's mouth. When you cast this spell, you can have the spell end after it delivers its message, or it can remain and repeat its message whenever the trigger occurs.\n\nThe trigger can be as general or as detailed as you like, though it must be based on visual or audible conditions that occur within 30 feet of the object. For example, you could instruct the mouth to speak when any creature moves within 30 feet of the object or when a silver bell rings within 30 feet of it.",
    },
    reason: 'PHB 2024 p.293: the Magic Weapon spell text had been fused onto Magic Mouth; trimmed to Magic Mouth only.',
  },  // PHB 2024 p.318-319: the page break dropped the second half of the text.
  'spiritual-weapon': {
    patch: {
      effect: P(
        "You create a floating, spectral force that resembles a weapon of your choice and lasts for the duration. The force appears within range in a space of your choice, and you can immediately make one melee spell attack against one creature within 5 feet of the force. On a hit, the target takes Force damage equal to 1d8 plus your spellcasting ability modifier.\nAs a Bonus Action on your later turns, you can move the force up to 20 feet and repeat the attack against a creature within 5 feet of it.\nUsing a Higher-Level Spell Slot. The damage increases by 1d8 for every slot level above 2.",
      ),
    },
    reason:
      'PHB 2024 p.318-319: Spiritual Weapon lost its attack, movement and upcast text at a page break (it landed in Steel Wind Strike); restored verbatim.',
  },
  // PHB 2024 p.298: the d6 duplicate rule landed in Minor Illusion.
  'minor-illusion': {
    patch: {
      effect: P(
        "You create a sound or an image of an object within range that lasts for the duration. See the descriptions below for the effects of each. The illusion ends if you cast this spell again.\nIf a creature takes a Study action to examine the sound or image, the creature can determine that it is an illusion with a successful Intelligence (Investigation) check against your spell save DC. If a creature discerns the illusion for what it is, the illusion becomes faint to the creature.\nSound. If you create a sound, its volume can range from a whisper to a scream. It can be your voice, someone else's voice, a lion's roar, a beating of drums, or any other sound you choose. The sound continues unabated throughout the duration, or you can make discrete sounds at different times before the spell ends.\nImage. If you create an image of an object\u2014such as a chair, muddy footprints, or a small chest\u2014it must be no larger than a 5-foot Cube. The image can't create sound, light, smell, or any other sensory effect. Physical interaction with the image reveals it to be an illusion, since things can pass through it.",
      ),
    },
    reason:
      "PHB 2024 p.297: Minor Illusion carried Mirror Image's duplicate paragraph and a misread 'intelligence' / 'what it is'; restored verbatim.",
  },
  // PHB 2024 p.307-308: Prismatic Wall's table spliced into Produce Flame.
  'produce-flame': {
    patch: {
      effect: P(
        "A flickering flame appears in your hand and remains there for the duration. While there, the flame emits no heat and ignites nothing, and it sheds Bright Light in a 20-foot radius and Dim Light for an additional 20 feet. The spell ends if you cast it again.\nUntil the spell ends, you can take a Magic action to hurl fire at a creature or an object within 60 feet of you. Make a ranged spell attack. On a hit, the target takes 1d8 Fire damage.\nCantrip Upgrade. The damage increases by 1d8 when you reach levels 5 (2d8), 11 (3d8), and 17 (4d8).",
      ),
    },
    reason:
      "PHB 2024 p.307: Produce Flame carried the Prismatic Wall layer table from the next page; removed.",
  },
  // PHB 2024 p.306: Prismatic Spray's table and an illustration caption were spliced into Prestidigitation.
  prestidigitation: {
    patch: {
      effect: P(
        "You create a magical effect within range. Choose the effect from the options below. If you cast this spell multiple times, you can have up to three of its non-instantaneous effects active at a time.\nSensory Effect. You create an instantaneous, harmless sensory effect, such as a shower of sparks, a puff of wind, faint musical notes, or an odd odor.\nFire Play. You instantaneously light or snuff out a candle, a torch, or a small campfire.\nClean or Soil. You instantaneously clean or soil an object no larger than 1 cubic foot.\nMinor Sensation. You chill, warm, or flavor up to 1 cubic foot of nonliving material for 1 hour.\nMagic Mark. You make a color, a small mark, or a symbol appear on an object or a surface for 1 hour.\nMinor Creation. You create a nonmagical trinket or an illusory image that can fit in your hand. It lasts until the end of your next turn. A trinket can deal no damage and has no monetary worth.",
      ),
    },
    reason:
      'PHB 2024 p.306: Prestidigitation interleaved Prismatic Spray table rows and a caption; restored the six options in order.',
  },
  'prismatic-spray': {
    patch: {
      effect: P(
        "Eight rays of light flash from you in a 60-foot Cone. Each creature in the Cone makes a Dexterity saving throw. For each target, roll 1d8 to determine which color ray affects it, consulting the Prismatic Rays table.\n- 1 Red. Failed Save: 12d6 Fire damage. Successful Save: Half as much damage.\n- 2 Orange. Failed Save: 12d6 Acid damage. Successful Save: Half as much damage.\n- 3 Yellow. Failed Save: 12d6 Lightning damage. Successful Save: Half as much damage.\n- 4 Green. Failed Save: 12d6 Poison damage. Successful Save: Half as much damage.\n- 5 Blue. Failed Save: 12d6 Cold damage. Successful Save: Half as much damage.\n- 6 Indigo. Failed Save: The target has the Restrained condition and makes a Constitution saving throw at the end of each of its turns. If it successfully saves three times, the condition ends. If it fails three times, it has the Petrified condition until it is freed by an effect like the Greater Restoration spell. The successes and failures needn't be consecutive; keep track of both until the target collects three of a kind.\n- 7 Violet. Failed Save: The target has the Blinded condition and makes a Wisdom saving throw at the start of your next turn. On a successful save, the condition ends. On a failed save, the condition ends, and the creature teleports to another plane of existence (DM's choice).\n- 8 Special. The target is struck by two rays. Roll twice, rerolling any 8.",
      ),
    },
    reason:
      'PHB 2024 p.306: Prismatic Spray repeated its opening paragraph and lost rays 1-5 and 8 to Prestidigitation; restored the full Prismatic Rays table.',
  },
  // PHB 2024 p.310: Rary's text sat in Ray of Sickness, Ray of Frost took Ray of Sickness's upcast line.
  'ray-of-sickness': {
    patch: {
      effect: P(
        'You shoot a greenish ray at a creature within range. Make a ranged spell attack against the target. On a hit, the target takes 2d8 Poison damage and has the Poisoned condition until the end of your next turn.\nUsing a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 1.',
      ),
    },
    reason:
      "PHB 2024 p.310: Ray of Sickness carried Rary's Telepathic Bond text and lacked its upcast sentence; restored.",
  },
  'rary-s-telepathic-bond': {
    patch: {
      effect: P(
        "You forge a telepathic link among up to eight willing creatures of your choice within range, psychically linking each creature to all the others for the duration. Creatures that can't communicate in any languages aren't affected by this spell.\nUntil the spell ends, the targets can communicate telepathically through the bond whether or not they share a language. The communication is possible over any distance, though it can't extend to other planes of existence.",
      ),
    },
    reason:
      "PHB 2024 p.310: Rary's Telepathic Bond lacked its second paragraph (it sat in Ray of Sickness); restored.",
  },
  'ray-of-frost': {
    effectEdits: [
      ['\n\nUsing a Higher-Level Spell Slot. The damage increases by ld8 for each spell slot level above 1.', ''],
    ],
    reason:
      "PHB 2024 p.310: Ray of Frost is a cantrip; removed Ray of Sickness's upcast sentence that was spliced onto it.",
  },
  // PHB 2024 p.277 and p.309: Geas / Gentle Repose / Raise Dead / Purify Food and Drink text was shuffled.
  geas: {
    patch: {
      effect: P(
        "You give a verbal command to a creature that you can see within range, ordering it to carry out some service or refrain from an action or a course of activity as you decide. The target must succeed on a Wisdom saving throw or have the Charmed condition for the duration. The target automatically succeeds if it can't understand your command.\nWhile Charmed, the creature takes 5d10 Psychic damage if it acts in a manner directly counter to your command. It takes this damage no more than once each day.\nYou can issue any command you choose, short of an activity that would result in certain death. Should you issue a suicidal command, the spell ends.\nA Remove Curse, Greater Restoration, or Wish spell ends this spell.\nUsing a Higher-Level Spell Slot. If you use a level 7 or 8 spell slot, the duration is 365 days. If you use a level 9 spell slot, the spell lasts until it is ended by one of the spells mentioned above.",
      ),
    },
    reason: "PHB 2024 p.277: Geas's opening paragraph sat in Gentle Repose; restored in book order.",
  },
  'gentle-repose': {
    patch: {
      effect: P(
        "You touch a corpse or other remains. For the duration, the target is protected from decay and can't become Undead.\nThe spell also effectively extends the time limit on raising the target from the dead, since days spent under the influence of this spell don't count against the time limit of spells such as Raise Dead.",
      ),
    },
    reason: "PHB 2024 p.277: Gentle Repose carried Geas's opening paragraph and OCR typos; restored.",
  },
  'raise-dead': {
    patch: {
      effect: P(
        "With a touch, you revive a dead creature if it has been dead no longer than 10 days and it wasn't Undead when it died.\nThe creature returns to life with 1 Hit Point. This spell also neutralizes any poisons that affected the creature at the time of death.\nThis spell closes all mortal wounds, but it doesn't restore missing body parts. If the creature is lacking body parts or organs integral for its survival\u2014its head, for instance\u2014the spell automatically fails.\nComing back from the dead is an ordeal. The target takes a -4 penalty to D20 Tests. Every time the target finishes a Long Rest, the penalty is reduced by 1 until it becomes 0.",
      ),
    },
    reason: "PHB 2024 p.309: Raise Dead's -4 penalty paragraph sat in Purify Food and Drink; restored.",
  },
  'purify-food-and-drink': {
    patch: {
      effect:
        'You remove poison and rot from nonmagical food and drink in a 5-foot-radius Sphere centered on a point within range.',
    },
    reason: "PHB 2024 p.309: Purify Food and Drink carried Raise Dead's penalty paragraph; removed.",
  },
  // PHB 2024 p.319: Steel Wind Strike's body was replaced by Spiritual Weapon's.
  'steel-wind-strike': {
    patch: {
      effect: P(
        'You flourish the weapon used in the casting and then vanish to strike like the wind. Choose up to five creatures you can see within range. Make a melee spell attack against each target. On a hit, a target takes 6d10 Force damage. You then teleport to an unoccupied space you can see within 5 feet of one of the targets.',
      ),
    },
    reason: "PHB 2024 p.319: Steel Wind Strike carried Spiritual Weapon's text and lacked its own attack and damage; restored.",
  },
  // PHB 2024 p.262-263: Disintegrate held only an illustration caption; its text sat in Dispel Evil and Good.
  disintegrate: {
    patch: {
      effect: P(
        'You launch a green ray at a target you can see within range. The target can be a creature, a nonmagical object, or a creation of magical force, such as the wall created by Wall of Force.\nA creature targeted by this spell makes a Dexterity saving throw. On a failed save, the target takes 10d6 + 40 Force damage. If this damage reduces it to 0 Hit Points, it and everything nonmagical it is wearing and carrying are disintegrated into gray dust. The target can be revived only by a True Resurrection or a Wish spell.\nThis spell automatically disintegrates a Large or smaller nonmagical object or a creation of magical force. If such a target is Huge or larger, this spell disintegrates a 10-foot-Cube portion of it.\nUsing a Higher-Level Spell Slot. The damage increases by 3d6 for each spell slot level above 6.',
      ),
    },
    reason:
      "PHB 2024 p.262: Disintegrate's text was replaced by an illustration caption (it sat in Dispel Evil and Good). The upcast die is smudged in the scan (reads '3' then a blur); 3d6 follows the 10d6 base and is on the owner list to confirm.",
  },
  'dispel-evil-and-good': {
    patch: {
      effect: P(
        "For the duration, Celestials, Elementals, Fey, Fiends, and Undead have Disadvantage on attack rolls against you. You can end the spell early by using either of the following special functions.\nBreak Enchantment. As a Magic action, you touch a creature that is possessed by or has the Charmed or Frightened condition from one or more creatures of the types above. The target is no longer possessed, Charmed, or Frightened by such creatures.\nDismissal. As a Magic action, you target one creature you can see within 5 feet of you that has one of the creature types above. The target must succeed on a Charisma saving throw or be sent back to its home plane if it isn't there already. If they aren't on their home plane, Undead are sent to the Shadowfell, and Fey are sent to the Feywild.",
      ),
    },
    reason: "PHB 2024 p.263: Dispel Evil and Good carried Disintegrate's text; restored.",
  },
  // PHB 2024 p.336-337: Vitriolic Sphere / Wall of Fire were cut and spliced at the page break.
  'vitriolic-sphere': {
    patch: {
      effect: P(
        'You point at a location within range, and a glowing, 1-foot-diameter ball of acid streaks there and explodes in a 20-foot-radius Sphere. Each creature in that area makes a Dexterity saving throw. On a failed save, a creature takes 10d4 Acid damage and another 5d4 Acid damage at the end of its next turn. On a successful save, a creature takes half the initial damage only.\nUsing a Higher-Level Spell Slot. The initial damage increases by 2d4 for each spell slot level above 4.',
      ),
    },
    reason:
      "PHB 2024 p.336-337: Vitriolic Sphere's save, damage and upcast text was replaced by Wall of Fire's tail; restored.",
  },
  'wall-of-fire': {
    patch: {
      effect: P(
        "You create a wall of fire on a solid surface within range. You can make the wall up to 60 feet long, 20 feet high, and 1 foot thick, or a ringed wall up to 20 feet in diameter, 20 feet high, and 1 foot thick. The wall is opaque and lasts for the duration.\nWhen the wall appears, each creature in its area makes a Dexterity saving throw, taking 5d8 Fire damage on a failed save or half as much damage on a successful one.\nOne side of the wall, selected by you when you cast this spell, deals 5d8 Fire damage to each creature that ends its turn within 10 feet of that side or inside the wall. A creature takes the same damage when it enters the wall for the first time on a turn or ends its turn there. The other side of the wall deals no damage.\nUsing a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 4.",
      ),
    },
    reason: "PHB 2024 p.337: Wall of Fire ended mid-sentence and lost its upcast line; restored.",
  },
  blight: {
    patch: {
      effect: P(
        "A creature that you can see within range makes a Constitution saving throw, taking 8d8 Necrotic damage on a failed save or half as much damage on a successful one. A Plant creature automatically fails the save.\nAlternatively, target a nonmagical plant that isn't a creature, such as a tree or shrub. It doesn't make a save; it simply withers and dies.\nUsing a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 4.",
      ),
    },
    reason: 'PHB 2024 p.246: Blight repeated three of its sentences with OCR debris; de-duplicated.',
  },
  // Small repairs.
  sanctuary: {
    effectEdits: [
      ['\n\nUsing a Higher-Level Spell Slot. You create one additional ray for each spell slot level above 2.', ''],
    ],
    reason: "PHB 2024 p.312: Sanctuary has no upcast; removed Scorching Ray's sentence spliced onto it.",
  },
  'tasha-s-hideous-laughter': {
    effectEdits: [
      [
        'Dneee e e oe et e yo e hin range makes a Wisdom saving throw.',
        'One creature of your choice that you can see within range makes a Wisdom saving throw.',
      ],
      ['for each spell slot level about 1.', 'for each spell slot level above 1.'],
    ],
    reason: "PHB 2024 p.330: Tasha's Hideous Laughter's first sentence was garbled; restored (and 'about' -> 'above').",
  },
  'detect-thoughts': {
    effectEdits: [['Asa ett r n nty to probe deeper', 'As a Magic action on your next turn, you can try to probe deeper']],
    reason: 'PHB 2024 p.261: Detect Thoughts had a garbled sentence start; restored.',
  },
  'glyph-of-warding': {
    effectEdits: [
      [
        "## BONUS ACTIONS\n\nVenomous Spew (Centipede Only). Constitution Saving Throw: Your spell save DC, one creature the insect can see within 1\u00ba feet. Failure: The target has the Poisoned condition untii the start of the insect's next turn.\n\n",
        '',
      ],
    ],
    reason: "PHB 2024 p.278: Glyph of Warding began with a stray Giant Insect stat-block line; removed.",
  },
  'spare-the-dying': {
    effectEdits: [['\n\nA HUMAN DRUID USES SPEAK WITH ANIMALS TO CHAT WITH HIS BEST BEAR FRIENO.', '']],
    reason: 'PHB 2024 p.274: removed an illustration caption from the effect text.',
  },
  'feign-death': {
    effectEdits: [['\n\nSPIRITS SUMMONED BY FIND FAMILIAR TAKE FORMS INSPIREO BY THE MAGES WHO CONJURE THEM.', '']],
    reason: 'PHB 2024 p.271: removed an illustration caption from the effect text.',
  },
  'expeditious-retreat': {
    effectEdits: [['Comnerents:V.S\n\n', '']],
    reason: 'PHB 2024 p.269: removed a mangled Components echo from the effect text.',
  },
  'false-life': {
    effectEdits: [['fiigher-Level', 'Higher-Level']],
    reason: 'PHB 2024 p.270: OCR typo in the upcast heading.',
  },
  'ice-knife': {
    effectEdits: [['O a hit, the target takes ld10 Piercing damage. Hit niss, the', 'On a hit, the target takes 1d10 Piercing damage. Hit or miss, the']],
    reason: 'PHB 2024 p.286: Ice Knife had OCR typos in its hit sentence (damage die 1d10).',
  },
  'inflict-wounds': {
    effectEdits: [
      ['Spell Siot', 'Spell Slot'],
      ['spe\u00dfl', 'spell'],
    ],
    reason: 'PHB 2024 p.288: OCR typos in the upcast sentence.',
  },
  'witch-bolt': {
    effectEdits: [['Lightningdamage', 'Lightning damage']],
    reason: 'PHB 2024 p.340: OCR typo.',
  },
  'arcane-vigor': {
    effectEdits: [['rol\u00ec', 'roll']],
    reason: 'PHB 2024 p.244: OCR typo.',
  },
  'call-lightning': {
    effectEdits: [
      ['increases by idlO).', 'increases by 1d10.'],
      ['spel\u00ec', 'spell'],
    ],
    reason: "PHB 2024 p.249: the storm bonus die was misread ('idlO)'); the upcast sentence gives the same 1d10.",
  },
  clairvoyance: {
    patch: { duration: 'Concentration, up to 10 minutes' },
    effectEdits: [['Invisible sensorwihin range in a location familiar to you (a plaee yana have visited', 'Invisible sensor within range in a location familiar to you (a place you have visited']],
    reason: 'PHB 2024 p.253: OCR garble.',
  },
  cloudkill: {
    effectEdits: [['into its sace', 'into its space']],
    reason: 'PHB 2024 p.250: OCR typo.',
  },
  'conjure-elemental': {
    effectEdits: [
      ['until the spet! ends', 'until the spell ends'],
      ["isn't Restrained by the spiri.", "isn't Restrained by the spirit."],
      ["Speil Slot. T'he", 'Spell Slot. The'],
      ['leve! above', 'level above'],
      ['On failed save, the target takes 8d8', 'On a failed save, the target takes 8d8'],
    ],
    reason: 'PHB 2024 p.255: OCR typos and a missing word (a) against the printed text.',
  },
  'flame-strike': {
    effectEdits: [
      ['slot lavel', 'slot level'],
      ['40-foothigh', '40-foot-high'],
    ],
    reason: 'PHB 2024 p.272: OCR typos.',
  },
  'hunger-of-hadar': {
    effectEdits: [
      ['must cceed', 'must succeed'],
      ['starts its tur in', 'starts its turn in'],
    ],
    reason: 'PHB 2024 p.283: OCR typos.',
  },
  'jallarzi-s-storm-of-radiance': {
    effectEdits: [['once perturn', 'once per turn']],
    reason: 'PHB 2024 p.288: OCR typo.',
  },
  'bigby-s-hand': {
    effectEdits: [
      ['The hand an object', 'The hand is an object'],
      ['Hit Points equai', 'Hit Points equal'],
    ],
    reason: 'PHB 2024 p.245: OCR dropped "is" and misread "equal".',
  },
  'meld-into-stone': {
    effectEdits: [
      ['the store, you', 'the stone, you'],
      ['any Wisdo (Perception) checks you make to hear sound:', 'any Wisdom (Perception) checks you make to hear sounds'],
    ],
    reason: 'PHB 2024 p.296: OCR typos.',
  },
  'speak-with-dead': {
    effectEdits: [['the speii ends', 'the spell ends']],
    reason: 'PHB 2024 p.319: OCR typo.',
  },
  'transport-via-plants': {
    effectEdits: [
      ['into the targe plant', 'into the target plant'],
      ['by usingeet of movement', 'by using 5 feet of movement'],
    ],
    reason: 'PHB 2024 p.334: OCR garble ("using 5 feet of movement").',
  },
  'wall-of-force': {
    effectEdits: [['blocks ethereai travel', 'blocks ethereal travel']],
    reason: 'PHB 2024 p.337: OCR typo.',
  },
  forbiddance: {
    effectEdits: [['password whevi you', 'password when you']],
    reason: 'PHB 2024 p.276: OCR typo.',
  },
  'drawmij-s-instant-summons': {
    effectEdits: [['invisibly ines the', 'invisibly inscribes the']],
    reason: 'PHB 2024 p.266: OCR garble.',
  },
  'swift-quiver': {
    effectEdits: [
      [
        "When you cast the spell and as a Bonus Action until it ends, you can make two attacks with a weapon that fires Arrows or Bolts, such as a Longbow or a Light Crossbow. The spell magically creates the ammunition needed for each attack. Each Arrow or Bolt created by the spell deals damage like a nonmagical piece of ammunition of its kind and disinteWhen you cast",
        'When you cast',
      ],
    ],
    reason: 'PHB 2024 p.325: the effect text was duplicated; removed the first, truncated copy.',
  },
  'otiluke-s-freezing-sphere': {
    effectEdits: [
      ['the glo\u00f5e strikes', 'the globe strikes'],
      ['to a cepth of', 'to a depth of'],
    ],
    reason: 'PHB 2024 p.302: OCR typos.',
  },
  'word-of-recall': {
    effectEdits: [['as a sancttary', 'as a sanctuary']],
    reason: 'PHB 2024 p.340: OCR typo.',
  },
  'planar-ally': {
    effectEdits: [['otherworldiy', 'otherworldly']],
    reason: 'PHB 2024 p.304: OCR typo.',
  },
  telekinesis: {
    effectEdits: [
      ['at any TASHA USEST SWHSVI time If you', 'at any time. If you'],
      ['exert fne control', 'exert fine control'],
    ],
    reason: 'PHB 2024 p.326: OCR garble from an illustration credit; restored.',
  },
  'mordenkainen-s-magnificent-mansion': {
    effectEdits: [["\n\nTHE WIZARO MORDENKAINEN WELCOMES GUESTS TO HIS MAGICAL DWELLING, MORDENKAINEN'S MAGNIFICENT MANSION.", '']],
    reason: 'PHB 2024 p.298: removed an illustration caption from the middle of the effect text.',
  },
  'wall-of-stone': {
    effectEdits: [['10-footby-20-foot', '10-foot-by-20-foot']],
    reason: 'PHB 2024 p.337: OCR dropped a hyphen.',
  },
};
