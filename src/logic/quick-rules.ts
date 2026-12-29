/**
 * The Combat page's quick rules: a searchable list of the rules a player looks up
 * mid-fight. Most entries reuse the app's existing, already-cited rules tooltips
 * (turn, attack, hit point and rest rules, conditions, weapon properties and
 * masteries), so the wording matches every other tooltip in the app. A few entries
 * that had no tooltip yet are paraphrased here from the PHB 2024, each with its
 * line citation (rules-compliance rules 5 and 6). Nothing here changes a rule.
 */

import type { TooltipContent } from './tooltip-content';
import {
  ATTACK_RULE_TOOLTIP_KEYS,
  HP_RULE_TOOLTIP_KEYS,
  REST_RULE_TOOLTIP_KEYS,
  TURN_RULE_TOOLTIP_KEYS,
  resolveAttackRuleTooltip,
  resolveConditionTooltip,
  resolveHitPointRuleTooltip,
  resolveRestRuleTooltip,
  resolveTurnRuleTooltip,
  resolveWeaponMasteryTooltip,
  resolveWeaponPropertyTooltip,
} from './tooltip-content';
import { CONDITIONS } from '../data/conditions';
import { PACE_EFFECT, PACE_FEET_PER_MINUTE, PACE_LABEL, PACE_MILES_PER_DAY, PACE_MPH } from '../data/dmg-travel';
import type { TravelPace } from '../data/dmg-travel';
import { phbPageOfLine } from '../data/phb-pages';
import { SITUATIONAL_RULES, type SituationalRule } from '../data/situational-rules';
import type { MasteryProperty, WeaponProperty } from '../data/weapons';
import { WEAPON_MASTERY_TEXT, WEAPON_PROPERTY_TEXT } from '../data/weapons';

export type QuickRuleGroup = 'Combat' | 'Attacks' | 'Movement' | 'Hit points and rests' | 'Conditions' | 'Weapons';

export const QUICK_RULE_GROUPS: readonly QuickRuleGroup[] = [
  'Combat',
  'Attacks',
  'Movement',
  'Hit points and rests',
  'Conditions',
  'Weapons',
];

export interface QuickRule {
  id: string;
  group: QuickRuleGroup;
  content: TooltipContent;
}

const PHB = 'PHB';
/** Source line for a PHB 2024 rules glossary entry; the printed page comes from the line of Docs/PlayersHandbook.md. */
const glossary = (heading: string, line: number) => `PHB 2024 "${heading}" (${PHB} p. ${phbPageOfLine(line)})`;
const PACES: readonly TravelPace[] = ['fast', 'normal', 'slow'];

/** The PHB 2024 actions that had no Quick rules entry (Disengage, Dodge, Influence, Magic, Ready, Search, Study, Utilize). */
const ACTION_RULES: QuickRule[] = [
  {
    id: 'disengage',
    group: 'Combat',
    content: {
      title: 'Disengage [Action]',
      sections: [
        { label: 'Rule', text: "Your movement doesn't provoke Opportunity Attacks for the rest of the current turn." },
        { label: 'Source', text: glossary('Disengage [Action]', 20992) },
      ],
    },
  },
  {
    id: 'dodge',
    group: 'Combat',
    content: {
      title: 'Dodge [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'Until the start of your next turn, any attack roll made against you has Disadvantage if you can see the attacker, and you make Dexterity saving throws with Advantage.',
        },
        { label: 'Lost when', text: 'You have the Incapacitated condition or your Speed is 0.' },
        { label: 'Source', text: glossary('Dodge [Action]', 20996) },
      ],
    },
  },
  {
    id: 'influence',
    group: 'Combat',
    content: {
      title: 'Influence [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'You urge a monster to do something. The DM decides whether it feels willing, unwilling or hesitant. Willing: no check, it does what it prefers. Unwilling: no check, it does not comply.',
        },
        {
          label: 'Hesitant',
          text: "You make an ability check, affected by the monster's attitude (Indifferent, Friendly or Hostile). The DM chooses the check; the default DC is 15 or the monster's Intelligence score, whichever is higher. On a success it does as urged. On a failure you wait 24 hours (or a duration the DM sets) before urging it the same way again.",
        },
        {
          label: 'Which check',
          text: 'Charisma (Deception): deceive a monster that understands you. Charisma (Intimidation): intimidate. Charisma (Performance): amuse. Charisma (Persuasion): persuade a monster that understands you. Wisdom (Animal Handling): gently coax a Beast or Monstrosity.',
        },
        { label: 'Source', text: glossary('Influence [Action]" and "Influence Checks', 21198) },
      ],
    },
  },
  {
    id: 'magic-action',
    group: 'Combat',
    content: {
      title: 'Magic [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'You cast a spell that has a casting time of an action, or use a feature or magic item that requires a Magic action to be activated.',
        },
        {
          label: 'Casting time of 1 minute or longer',
          text: 'You take the Magic action on each turn of the casting and must maintain Concentration. If your Concentration is broken the spell fails, but you do not expend a spell slot.',
        },
        { label: 'Source', text: glossary('Magic [Action]', 21304) },
      ],
    },
  },
  {
    id: 'ready',
    group: 'Combat',
    content: {
      title: 'Ready [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'You wait for a perceivable circumstance you choose, then act with a Reaction before the start of your next turn. Choose the action you will take in response, or to move up to your Speed.',
        },
        { label: 'When it happens', text: 'You can take your Reaction right after the trigger finishes, or ignore the trigger.' },
        {
          label: 'Readying a spell',
          text: 'You cast it as normal (spending the slot and other resources) but hold its energy and release it with your Reaction. The spell must have a casting time of an action. Holding it needs Concentration up to the start of your next turn; if Concentration is broken the spell dissipates without effect.',
        },
        { label: 'Source', text: glossary('Ready [Action]', 21418) },
      ],
    },
  },
  {
    id: 'search',
    group: 'Combat',
    content: {
      title: 'Search [Action]',
      sections: [
        { label: 'Rule', text: "You make a Wisdom check to discern something that isn't obvious." },
        {
          label: 'Skill',
          text: "Insight: a creature's state of mind. Medicine: a creature's ailment or cause of death. Perception: a concealed creature or object. Survival: tracks or food.",
        },
        { label: 'Source', text: glossary('Search [Action]', 21458) },
      ],
    },
  },
  {
    id: 'study',
    group: 'Combat',
    content: {
      title: 'Study [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'You make an Intelligence check to study your memory, a book, a clue or another source of knowledge and call to mind an important piece of information about it.',
        },
        {
          label: 'Skill',
          text: 'Arcana: spells, magic items, eldritch symbols, magical traditions, planes of existence, and Aberrations, Constructs, Elementals, Fey and Monstrosities. History: historic events and people, ancient civilizations, wars, and Giants and Humanoids. Investigation: traps, ciphers, riddles and gadgetry. Nature: terrain, flora, weather, and Beasts, Dragons, Oozes and Plants. Religion: deities, religious hierarchies and rites, holy symbols, cults, and Celestials, Fiends and Undead.',
        },
        { label: 'Source', text: glossary('Study [Action]" and "Areas of Knowledge', 21593) },
      ],
    },
  },
  {
    id: 'utilize',
    group: 'Combat',
    content: {
      title: 'Utilize [Action]',
      sections: [
        {
          label: 'Rule',
          text: 'You normally interact with an object while doing something else, such as drawing a sword as part of the Attack action. When an object requires an action for its use, you take the Utilize action.',
        },
        { label: 'Source', text: glossary('Utilize [Action]', 21717) },
      ],
    },
  },
];
/** Travel pace for the Movement group (backlog A9): the PHB 2024 table, from the same data the DM Travel page uses. */
const TRAVEL_PACE_RULE: QuickRule = {
  id: 'travel-pace',
  group: 'Movement',
  content: {
    title: 'Travel Pace',
    sections: [
      {
        label: 'Rule',
        text: 'Outside combat a group moves at a Fast, Normal or Slow pace. If riding horses or other mounts, the group can move twice that distance for 1 hour, after which the mounts need a Short or Long Rest before they can move at that increased pace again.',
      },
      ...PACES.map((p) => ({
        label: PACE_LABEL[p],
        text: `${PACE_FEET_PER_MINUTE[p]} feet per minute, ${PACE_MPH[p]} miles per hour, ${PACE_MILES_PER_DAY[p]} miles per day. ${PACE_EFFECT[p]}`,
      })),
      {
        label: 'Vehicles',
        text: "Travelers in wagons, carriages or other land vehicles choose a pace as normal. Characters in a waterborne vessel are limited to the vessel's speed and do not choose a pace.",
      },
      { label: 'Source', text: glossary('Travel Pace', 811) },
    ],
  },
};/** Rules with no tooltip elsewhere in the app, paraphrased from the PHB 2024. */
const EXTRA: QuickRule[] = [
  ...ACTION_RULES,
  TRAVEL_PACE_RULE,
  {
    id: 'opportunity-attack',
    group: 'Combat',
    content: {
      title: 'Opportunity Attack',
      sections: [
        {
          label: 'Rule',
          text: 'When a creature you can see leaves your reach, you can take your Reaction to make one melee attack (a weapon or an Unarmed Strike) against it, right before it leaves.',
        },
        {
          label: 'Avoiding one',
          text: "Taking the Disengage action avoids it. So does teleporting, or being moved without using your movement, action, Bonus Action or Reaction (for example being thrown by an explosion).",
        },
        { label: 'Source', text: `PHB 2024 "Opportunity Attacks" (${PHB} pp. 26, 371)` },
      ],
    },
  },
  {
    id: 'unseen',
    group: 'Attacks',
    content: {
      title: 'Unseen Attackers and Targets',
      sections: [
        { label: "Target you can't see", text: "Disadvantage on the attack roll. If the target isn't where you aimed, you miss." },
        { label: "Target can't see you", text: 'Advantage on attack rolls against it.' },
        { label: 'Hidden', text: 'Attacking gives away your location, hit or miss.' },
        { label: 'Source', text: `PHB 2024 "Unseen Attackers and Targets" (${PHB} p. 26)` },
      ],
    },
  },
  {
    id: 'range',
    group: 'Attacks',
    content: {
      title: 'Ranged Attacks',
      sections: [
        {
          label: 'Range',
          text: 'With two ranges (for example a Longbow), attacks past the normal range have Disadvantage, and you cannot attack past the long range.',
        },
        {
          label: 'In close combat',
          text: "A ranged attack roll has Disadvantage while you are within 5 feet of an enemy who can see you and isn't Incapacitated.",
        },
        { label: 'Source', text: `PHB 2024 "Range" and "Ranged Attacks in Close Combat" (${PHB} p. 26)` },
      ],
    },
  },
  {
    id: 'unarmed-strike',
    group: 'Attacks',
    content: {
      title: 'Unarmed Strike: Damage, Grapple or Shove',
      sections: [
        { label: 'Damage', text: 'Attack roll with Strength modifier + Proficiency Bonus. On a hit: 1 + Strength modifier Bludgeoning damage.' },
        {
          label: 'Grapple',
          text: 'The target makes a Strength or Dexterity save (its choice) against 8 + your Strength modifier + Proficiency Bonus, or has the Grappled condition. It must be no more than one size larger than you, and you need a free hand.',
        },
        {
          label: 'Shove',
          text: 'Same save and DC; on a failure you push it 5 feet away or knock it Prone. It must be no more than one size larger than you.',
        },
        { label: 'Source', text: `PHB 2024 "Unarmed Strike" (${PHB} p. 377)` },
      ],
    },
  },
  {
    id: 'help',
    group: 'Combat',
    content: {
      title: 'Help [Action]',
      sections: [
        {
          label: 'Ability check',
          text: 'Pick one of your skill or tool proficiencies and an ally near enough to help: their next check with it has Advantage. Lost if not used before your next turn starts.',
        },
        {
          label: 'Attack roll',
          text: 'Distract an enemy within 5 feet: the next attack roll by one of your allies against it has Advantage. Lost when your next turn starts.',
        },
        { label: 'Source', text: `PHB 2024 "Help [Action]" (${PHB} p. 368)` },
      ],
    },
  },
  {
    id: 'hide',
    group: 'Combat',
    content: {
      title: 'Hide [Action]',
      sections: [
        {
          label: 'Rule',
          text: "Make a DC 15 Dexterity (Stealth) check while Heavily Obscured or behind Three-Quarters or Total Cover, and out of every enemy's line of sight.",
        },
        {
          label: 'On a success',
          text: 'You have the Invisible condition. Your check total is the DC for a Wisdom (Perception) check to find you.',
        },
        {
          label: 'It ends when',
          text: 'You make a sound louder than a whisper, an enemy finds you, you make an attack roll, or you cast a spell with a Verbal component.',
        },
        { label: 'Source', text: `PHB 2024 "Hide [Action]" (${PHB} p. 368)` },
      ],
    },
  },
  {
    id: 'difficult-terrain',
    group: 'Movement',
    content: {
      title: 'Difficult Terrain',
      sections: [
        { label: 'Rule', text: 'Every foot of movement in it costs 1 extra foot (5 feet costs 10). It does not stack.' },
        {
          label: 'Examples',
          text: "A creature that isn't Tiny or your ally, furniture your size or larger, heavy snow, ice, rubble or undergrowth.",
        },
        { label: 'Source', text: `PHB 2024 "Difficult Terrain" (${PHB} p. 366)` },
      ],
    },
  },
  {
    id: 'break-up-move',
    group: 'Movement',
    content: {
      title: 'Breaking Up Your Move',
      sections: [
        {
          label: 'Rule',
          text: 'You can split your movement around your action, Bonus Action or Reaction: with a Speed of 30 feet, move 10, act, then move 20.',
        },
        { label: 'Dropping Prone', text: "Going Prone on your turn costs no action or Speed (not possible while your Speed is 0)." },
        { label: 'Source', text: `PHB 2024 "Breaking Up Your Move" and "Dropping Prone" (${PHB} p. 25)` },
      ],
    },
  },
  {
    id: 'falling',
    group: 'Movement',
    content: {
      title: 'Falling',
      sections: [
        {
          label: 'Rule',
          text: '1d6 Bludgeoning damage for every 10 feet fallen (at most 20d6), and you land Prone unless you take no damage.',
        },
        {
          label: 'Into water',
          text: 'Use your Reaction for a DC 15 Strength (Athletics) or Dexterity (Acrobatics) check to enter feet or head first; on a success the damage is halved.',
        },
        { label: 'Source', text: `PHB 2024 "Falling [Hazard]" (${PHB} p. 367)` },
      ],
    },
  },
];

/** Quick rule group for each situational rule (O07). */
const SITUATIONAL_GROUP: Record<SituationalRule['id'], QuickRuleGroup> = {
  mounted: 'Combat',
  underwater: 'Combat',
  cover: 'Attacks',
};

/**
 * Cover, mounted and underwater combat for the player Quick rules (player UX report O07). The wording comes
 * from data/situational-rules.ts, the same data the DM's Encounter drawer shows, so nothing is copied here.
 */
function situationalQuickRule(rule: SituationalRule): QuickRule {
  const sections = rule.parts.map((p) => ({ label: p.heading, text: p.text }));
  // The Cover rule (degrees and bonuses) already has its own entry above (attack:cover), so this one adds the
  // grid method and says so in its title.
  const title = rule.id === 'cover' ? 'Cover: finding the degree on a grid' : rule.title;
  sections.push({ label: 'Source', text: rule.source });
  return { id: `situational:${rule.id}`, group: SITUATIONAL_GROUP[rule.id], content: { title, sections } };
}

function collect(): QuickRule[] {
  const out: QuickRule[] = [];
  const push = (id: string, group: QuickRuleGroup, content: TooltipContent | null) => {
    if (content) out.push({ id, group, content });
  };
  for (const k of TURN_RULE_TOOLTIP_KEYS) push(`turn:${k}`, 'Combat', resolveTurnRuleTooltip(k));
  for (const k of ATTACK_RULE_TOOLTIP_KEYS) push(`attack:${k}`, 'Attacks', resolveAttackRuleTooltip(k));
  for (const k of HP_RULE_TOOLTIP_KEYS) push(`hp:${k}`, 'Hit points and rests', resolveHitPointRuleTooltip(k));
  for (const k of REST_RULE_TOOLTIP_KEYS) push(`rest:${k}`, 'Hit points and rests', resolveRestRuleTooltip(k));
  for (const c of CONDITIONS) push(`condition:${c.id}`, 'Conditions', resolveConditionTooltip(c.id));
  for (const p of Object.keys(WEAPON_PROPERTY_TEXT) as WeaponProperty[]) {
    push(`property:${p}`, 'Weapons', resolveWeaponPropertyTooltip(p));
  }
  for (const m of Object.keys(WEAPON_MASTERY_TEXT) as MasteryProperty[]) {
    push(`mastery:${m}`, 'Weapons', resolveWeaponMasteryTooltip(m));
  }
  out.push(...EXTRA);
  out.push(...SITUATIONAL_RULES.map(situationalQuickRule));
  const seen = new Set<string>();
  return out.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

let cache: QuickRule[] | undefined;

/** Every quick rule, grouped in QUICK_RULE_GROUPS order, alphabetical by title within a group. */
export function quickRules(): QuickRule[] {
  if (!cache) {
    cache = collect().sort(
      (a, b) =>
        QUICK_RULE_GROUPS.indexOf(a.group) - QUICK_RULE_GROUPS.indexOf(b.group) ||
        a.content.title.localeCompare(b.content.title),
    );
  }
  return cache;
}

/** Rules whose title or text contains every word of the query (case-insensitive). */
export function searchQuickRules(query: string, rules: readonly QuickRule[] = quickRules()): QuickRule[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rules];
  return rules.filter((r) => {
    const hay = `${r.content.title} ${r.content.sections.map((s) => `${s.label} ${s.text}`).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
