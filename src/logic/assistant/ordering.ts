import type { Suggestion, SuggestionCategory, SuggestionContext, SuggestionUrgency } from './types';

/**
 * Deterministic ordering & grouping (ported from PWACharSheet's
 * src/logic/assistant/ordering.ts; the category lists are swapped to D&D
 * topics).
 *
 * - In combat: combat-first (0-HP death saves / broken Concentration matter
 *   most), `health` (low HP / rest) next, then encumbrance, then progression
 *   and reliability nudges last.
 * - Out of combat: progression-first (advancement), then health/encumbrance
 *   review items, then combat and the reliability nudge.
 *
 * Both arrays list ALL categories so none is unranked (the `groupRank`
 * fallback is a safety net, not the placement). Within a group, sort by urgency
 * (critical < recommended < info) then by `id` lexically. Because the sort key
 * is total and the inputs are plain data, identical `(raw, context)` always
 * yield the same ordered list.
 */
const IN_COMBAT_GROUP_ORDER: SuggestionCategory[] = [
  'combat',
  'health',
  'setup',
  'encumbrance',
  'advancement',
  'resource',
];

const OUT_OF_COMBAT_GROUP_ORDER: SuggestionCategory[] = [
  'setup',
  'advancement',
  'health',
  'encumbrance',
  'combat',
  'resource',
];

const URGENCY_RANK: Record<SuggestionUrgency, number> = {
  critical: 0,
  recommended: 1,
  info: 2,
};

/**
 * Tie-break key. The three foundations of a sheet follow the order the PHB 2024 gives for creating a character
 * ("Creating a Character" steps 1 and 2: choose a class, then the origin: background and species), instead of the alphabet, so a blank sheet's first
 * To do item is "Choose class". Every other id sorts by itself.
 */
const FOUNDATION_ORDER: Record<string, string> = { class: '1', background: '2', species: '3' };
function tieKey(id: string): string {
  const m = /^(missing:foundation:)(.+)$/.exec(id);
  return m ? m[1] + (FOUNDATION_ORDER[m[2]] ?? '9') : id;
}

export function orderSuggestions(raw: Suggestion[], context: SuggestionContext): Suggestion[] {
  const groupOrder = context.inCombat ? IN_COMBAT_GROUP_ORDER : OUT_OF_COMBAT_GROUP_ORDER;
  const groupRank = (category: SuggestionCategory): number => {
    const idx = groupOrder.indexOf(category);
    // Unknown categories sort after all known groups, still deterministically.
    return idx === -1 ? groupOrder.length : idx;
  };

  return [...raw].sort((a, b) => {
    const groupDelta = groupRank(a.category) - groupRank(b.category);
    if (groupDelta !== 0) return groupDelta;
    const urgencyDelta = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (urgencyDelta !== 0) return urgencyDelta;
    const priorityDelta = (a.priority ?? 0) - (b.priority ?? 0);
    if (priorityDelta !== 0) return priorityDelta;
    const ka = tieKey(a.id);
    const kb = tieKey(b.id);
    return ka < kb ? -1 : ka > kb ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
