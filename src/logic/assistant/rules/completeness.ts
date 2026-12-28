import type { Character } from '../../../types/character';
import { characterCompleteness } from '../../completeness';
import type { CompletenessItem } from '../../completeness';
import type { Suggestion, SuggestionCategory } from '../types';

/**
 * Completeness suggestions: ONE Assistant suggestion per item of the single
 * completeness model (`characterCompleteness`, src/logic/completeness.ts), the
 * same list that drives the Level Up badge, the Overview "Finish setting up"
 * card and the creation wizard. Nothing is recomputed here; each item already
 * carries its book citation, severity and fix target.
 *
 * - id `missing:<item.id>`, so dismissing or snoozing one item never hides another.
 * - Required and recommended items count in the Level Up badge and are snooze-only
 *   (`dismissible: false`); info items can be dismissed and return when the state
 *   they report changes (`stateKey`).
 * - Urgency stays `recommended` for required and recommended items (the Assistant
 *   reserves `critical` for act-now states); `priority` 0/1/2 keeps required
 *   items above recommended ones, then info, inside a group.
 * - Subclass, feat slots, XP level-ups and the Proficiency Bonus heads-up come
 *   from the model, so rules/advancement.ts no longer emits them (nothing is
 *   reported twice).
 *
 * Rule sources are the per-item citations in completeness.ts (PHB 2024).
 */
const PRIORITY: Record<CompletenessItem['severity'], number> = { required: 0, recommended: 1, info: 2 };

/** Item ids that belong under "Level Up" rather than "To do". */
function categoryOf(item: CompletenessItem): SuggestionCategory {
  return item.id.startsWith('level-up:') || item.id.startsWith('hp-unrecorded') || item.id === 'pb-next'
    ? 'advancement'
    : 'setup';
}

/** The button text: what the player will do when they tap it. */
export function buttonLabel(item: CompletenessItem): string {
  const id = item.id;
  if (id === 'foundation:class') return 'Choose class';
  if (id === 'foundation:species') return 'Choose species';
  if (id === 'foundation:background') return 'Choose background';
  if (id.startsWith('class-skills:')) return 'Choose class skills';
  if (id.startsWith('fighting-style:')) return 'Choose Fighting Style';
  if (id.startsWith('choice:')) return `Choose ${item.label}`;
  if (id.startsWith('multiclass:')) return id.endsWith(':instrument') ? 'Choose instrument' : 'Choose skill';
  if (id === 'mastery') return 'Choose Weapon Mastery';
  if (id === 'expertise') return 'Choose Expertise';
  if (id === 'feature-languages') return 'Choose languages';
  if (id === 'pact-of-the-tome') return 'Pick Pact of the Tome spells';
  if (id.startsWith('subclass:')) return 'Choose subclass';
  if (id.startsWith('slot:feat:')) return 'Choose a feat';
  if (id.startsWith('feat-picks:')) return 'Finish feat picks';
  if (id.startsWith('over:')) return 'Remove extra picks';
  if (id.startsWith('duplicate:')) return 'Choose a replacement';
  if (id === 'multiclass-prerequisites') return 'Review ability scores';
  if (id.startsWith('level-up:') || id === 'pb-next') return 'Open Level Up';
  if (id.startsWith('hp-unrecorded')) return 'Record Hit Points';
  // G-07: the choices that used to fall through to "Fix this" now say what the tap does.
  if (id === 'savant-spells') return 'Add Savant spells';
  if (id === 'magical-discoveries') return 'Choose Magical Discoveries';
  if (id.startsWith('weapon-master:')) return 'Choose weapon kind';
  if (id.startsWith('elemental-adept:')) return 'Choose damage type';
  if (id.startsWith('boon-resistance:') || id === 'fiendish-resilience') return 'Choose damage types';
  if (id.startsWith('feat-spells:')) return 'Pick feat spells';
  if (id.startsWith('invocation-cantrip:')) return 'Choose cantrip';
  if (id.startsWith('lessons-feat:')) return 'Choose Origin feat';
  if (id.startsWith('class-flavor:')) return 'Choose class flavour';
  if (id.startsWith('fighting-style-cantrips')) return 'Pick cantrips';
  if (id.startsWith('spells:cantrips:')) return 'Pick cantrips';
  if (id.startsWith('spells:spellbook:')) return 'Pick spellbook spells';
  if (id.startsWith('spells:prepared:')) return 'Pick prepared spells';
  if (id.startsWith('mystic-arcanum:')) return 'Choose Mystic Arcanum';
  if (id === 'illegal-spells') return 'Review spells';
  if (id === 'primal-companion') return 'Add Primal Companion';
  if (id === 'creation-languages') return 'Choose languages';
  if (id.startsWith('species-versatile')) return 'Choose Versatile feat';
  if (id === 'background-abilities') return 'Choose ability increases';
  if (id === 'background-tool') return 'Choose tool proficiency';
  if (id === 'background-feat-picks') return 'Choose feat picks';
  if (id.startsWith('species-') || id.startsWith('background-')) return 'Open Personal Details';
  if (id === 'dangling:attunement-over-limit') return 'Review Attunement';
  if (id.startsWith('dangling:magic-item-attunement:')) return 'Open Attunement';
  if (id === 'dangling:armor-untrained' || id === 'dangling:shield-untrained') return 'Review worn armor';
  if (item.fix.page === 'inventory') return 'Open Inventory';
  return 'Fix this';
}

/** The numbers an info item reports (levels, Hit Point counts, bonuses), so rewording its text never resurfaces a dismissed item. */
function stateKeyOf(item: CompletenessItem): string {
  // The fixed-Hit-Points note reports no state worth a second look: its key is constant, so a dismissal
  // survives each level-up (the level count in its reason changes every time) (G-20).
  if (item.id === 'hp-unrecorded') return item.id;
  if (item.stateKey) return [item.id, item.stateKey].join('|');
  return [item.id, (item.reason.match(/[+-]?\d+/g) ?? []).join(',')].join('|');
}
/**
 * The key a snooze is remembered against. A counted item is keyed by `have/need`, so a snooze lapses when
 * the need grows (a level up raises it) or a pick is made. Other owed items carry no key (time-limited only) (G-06).
 */
function snoozeKeyOf(item: CompletenessItem): string | undefined {
  if (item.have === undefined || item.need === undefined) return item.stateKey ? [item.id, item.stateKey].join('|') : undefined;
  return [item.id, `${item.have}/${item.need}`].join('|');
}
function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function completenessSuggestions(character: Character): Suggestion[] {
  return characterCompleteness(character).map((item): Suggestion => {
    const counted = item.have !== undefined && item.need !== undefined;
    const title = counted ? `${item.label}: ${item.have} of ${item.need} chosen` : item.label;
    const info = item.severity === 'info';
    return {
      id: `missing:${item.id}`,
      title,
      rationale: `${capitalize(item.reason)}.`,
      category: categoryOf(item),
      urgency: info ? 'info' : 'recommended',
      priority: PRIORITY[item.severity],
      action: {
        kind: 'navigate',
        page: item.fix.page,
        ...(item.fix.subTab ? { subTab: item.fix.subTab } : {}),
        ...(item.fix.anchor ? { anchor: item.fix.anchor } : {}),
        label: buttonLabel(item),
      },
      citation: item.citation,
      dismissible: info,
      severity: item.severity,
      // An info item returns when what it reports changes; a snoozed owed item returns when its need changes.
      ...(info ? { stateKey: stateKeyOf(item) } : snoozeKeyOf(item) !== undefined ? { stateKey: snoozeKeyOf(item) } : {}),
    };
  });
}