import { createContext, useContext } from 'react';
import type { BonusDie } from '../../logic/bonus-dice';
/**
 * The bonus dice waiting for the next d20 roll (improvement program A2). The app shell provides the real
 * state; without a provider (unit tests, isolated components) there are none and nothing is taken.
 */
export interface BonusDiceApi {
  pending: readonly BonusDie[];
  add: (sides: number, label: string) => void;
  remove: (id: string) => void;
  /** Remove and return every waiting die; called once by the roll that spends them. */
  take: () => BonusDie[];
}
export const BonusDiceContext = createContext<BonusDiceApi>({
  pending: [],
  add: () => {},
  remove: () => {},
  take: () => [],
});
export function useBonusDice(): BonusDiceApi {
  return useContext(BonusDiceContext);
}