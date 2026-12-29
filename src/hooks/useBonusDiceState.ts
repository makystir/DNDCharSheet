import { useCallback, useMemo, useRef, useState } from 'react';
import { cleanBonusLabel, type BonusDie } from '../logic/bonus-dice';
import type { BonusDiceApi } from '../components/shared/bonusDiceContext';
/**
 * State behind the bonus-die chips (improvement program A2): the dice the player added by hand for the next roll.
 * Kept in memory only (no duration or use tracking); `reset` empties it, for example when another character opens.
 */
export function useBonusDiceState(): BonusDiceApi & { reset: () => void } {
  const [pending, setPending] = useState<BonusDie[]>([]);
  const ref = useRef<BonusDie[]>([]);
  const counter = useRef(0);
  const commit = useCallback((next: BonusDie[]) => {
    ref.current = next;
    setPending(next);
  }, []);
  const add = useCallback(
    (sides: number, label: string) => {
      counter.current += 1;
      commit([...ref.current, { id: `bonus-${counter.current}`, sides, label: cleanBonusLabel(label) }]);
    },
    [commit],
  );
  const remove = useCallback((id: string) => commit(ref.current.filter((d) => d.id !== id)), [commit]);
  const take = useCallback(() => {
    const taken = ref.current;
    if (taken.length > 0) commit([]);
    return taken;
  }, [commit]);
  const reset = useCallback(() => commit([]), [commit]);
  return useMemo(() => ({ pending, add, remove, take, reset }), [pending, add, remove, take, reset]);
}