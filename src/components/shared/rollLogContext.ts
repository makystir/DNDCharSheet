import { createContext, useContext } from 'react';
import type { RollEventPayload } from '../../types/character';

/**
 * Where a resolved d20 roll goes to be recorded in the active character's roll log (UX report P25).
 * The app shell provides the real sink; without a provider (unit tests, isolated components) logging is a
 * no-op, so a roll prompt never needs to know whether a log exists.
 */
export interface RollLogSink {
  logRoll: (payload: RollEventPayload) => void;
}

export const RollLogContext = createContext<RollLogSink>({ logRoll: () => {} });

export function useRollLog(): RollLogSink {
  return useContext(RollLogContext);
}
