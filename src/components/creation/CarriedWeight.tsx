import type { Character } from '../../types/character';
import { carriedWeightBreakdown, carryingCapacityBreakdown } from '../../logic/encumbrance';
import { CalculatedValue } from '../shared/CalculatedValue';

/**
 * "Carried X / capacity Y lb" with the same breakdown tooltips the Inventory page uses.
 * PHB 2024 "Carrying Capacity" (Strength x 15) and chapter 6 item weights (FLOW-27).
 * A pack counts at its printed pack weight (PHB 2024 p.223 Adventuring Gear table).
 */
export function CarriedWeight({ character, className }: { character: Character; className?: string }) {
  const carried = carriedWeightBreakdown(character);
  const capacity = carryingCapacityBreakdown(character);
  return (
    <span className={className} data-testid="carried-weight">
      Carried{' '}
      <CalculatedValue label="Carried weight" breakdown={carried}>
        {carried.total} lb
      </CalculatedValue>{' '}
      / capacity{' '}
      <CalculatedValue label="Carrying capacity" breakdown={capacity}>
        {capacity.total} lb
      </CalculatedValue>
    </span>
  );
}
