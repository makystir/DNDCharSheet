import type { Character } from '../../../types/character';
import { advisorSuggestions, type AdvisorSuggestion } from '../../advancement-advisor';
import type { Suggestion, SuggestionUrgency } from '../types';

/**
 * Advancement suggestions: ONE Assistant suggestion per A6c advisor item.
 *
 * REUSES the advisor (`advisorSuggestions`, src/logic/advancement-advisor.ts);
 * it does NOT recompute canLevelUp / feat slots / subclass choice. Each item
 * gets its own id carrying the level and class it concerns, so dismissing or
 * snoozing one never hides another:
 *   advancement:subclass:<classId>
 *   advancement:feat-slot:<level>:<classId>
 *   advancement:level-up:<level>
 *   advancement:level-earned:<level>
 *   advancement:pb-next:<level>
 *
 * Every action NAVIGATES to the Advancement page (the existing,
 * player-confirmed level-up flow). Nothing mutates the character. Owed
 * decisions are `recommended`; the Proficiency Bonus heads-up is `info` and
 * carries a `stateKey` so a dismissal returns when the bonus it reports changes.
 *
 * PHB 2024 "Character Advancement" (Docs/PlayersHandbook.md L1982-2003) +
 * "Gaining a Level" (L2011-2026), all already verified by the A6c advisor.
 */
export function advancementSuggestions(character: Character): Suggestion[] {
  return advisorSuggestions(character).map(toSuggestion);
}

function toSuggestion(item: AdvisorSuggestion): Suggestion {
  const rationale = item.content.sections[0]?.text ?? item.title;
  const base = {
    title: item.title,
    rationale,
    category: 'advancement' as const,
    action: { kind: 'navigate' as const, page: 'advancement' as const },
  };
  const recommended: SuggestionUrgency = 'recommended';
  switch (item.id) {
    case 'choose-subclass':
      return {
        ...base,
        id: `advancement:subclass:${item.classId ?? 'unknown'}`,
        urgency: recommended,
        // PHB 2024 class chapters: "<Class> Subclass" at the subclass level.
        citation: 'PHB 2024 class features: Subclass',
      };
    case 'pending-feat-slot':
      return {
        ...base,
        id: `advancement:feat-slot:${item.level ?? 0}:${item.classId ?? 'unknown'}`,
        urgency: recommended,
        // PHB 2024 class features: "Ability Score Improvement".
        citation: 'PHB 2024 "Ability Score Improvement"',
      };
    case 'can-level-up':
      return {
        ...base,
        id: `advancement:level-up:${item.level ?? 0}`,
        urgency: recommended,
        // PHB 2024 "Character Advancement" table: XP thresholds.
        citation: 'PHB 2024 "Character Advancement"',
      };
    case 'level-earned-unapplied':
      return {
        ...base,
        id: `advancement:level-earned:${item.level ?? 0}`,
        urgency: recommended,
        // PHB 2024 "Gaining a Level": levels are gained one at a time.
        citation: 'PHB 2024 "Gaining a Level"',
      };
    case 'pb-increases-next':
      return {
        ...base,
        id: `advancement:pb-next:${item.level ?? 0}`,
        urgency: 'info',
        stateKey: item.title,
        // PHB 2024 "Character Advancement" table: Proficiency Bonus column.
        citation: 'PHB 2024 "Character Advancement"',
      };
  }
}
