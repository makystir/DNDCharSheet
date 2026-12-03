import type { Character } from '../types/character';
import { slotLevels, pactSlots } from './spell-slot-spend';
import { characterResources } from './resources';

/**
 * Screen-reader text for counter changes (UX report P35): spell slots, Pact
 * Magic slots, class resources and Hit Dice spent. The buttons that change
 * these counters only swap their own label, which a screen reader does not
 * announce, so the shell feeds this text to a shared polite live region.
 *
 * Presentation only, no game mechanics: it reads the same totals the cards show
 * (`slotLevels`, `pactSlots`, `characterResources`). Returns `null` when none of
 * those counters changed.
 */
export function describeCounterChange(prev: Character, next: Character): string | null {
  const parts: string[] = [];

  const before = new Map(slotLevels(prev).map((s) => [s.level, s.expended]));
  for (const slot of slotLevels(next)) {
    if (before.get(slot.level) !== undefined && before.get(slot.level) !== slot.expended) {
      parts.push(`Level ${slot.level} spell slots: ${slot.max - slot.expended} of ${slot.max} left`);
    }
  }

  const pactBefore = pactSlots(prev);
  const pactAfter = pactSlots(next);
  if (pactBefore && pactAfter && pactBefore.expended !== pactAfter.expended) {
    parts.push(`Pact Magic slots: ${pactAfter.max - pactAfter.expended} of ${pactAfter.max} left`);
  }

  const resBefore = new Map(characterResources(prev).map((r) => [r.id, r.remaining]));
  for (const r of characterResources(next)) {
    const was = resBefore.get(r.id);
    if (was !== undefined && was !== r.remaining) {
      parts.push(`${r.name}: ${r.remaining} of ${r.max} left`);
    }
  }

  if (prev.hitDiceSpent !== next.hitDiceSpent) {
    parts.push(`Hit Dice spent: ${next.hitDiceSpent ?? 0}`);
  }

  return parts.length > 0 ? `${parts.join('. ')}.` : null;
}
