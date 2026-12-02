/** The last results of a generator tab, newest first, kept so a roll made by accident can be brought back. */
export const MAX_PREVIOUS_RESULTS = 3;

/** Put `item` at the front of the list and keep the newest MAX_PREVIOUS_RESULTS. */
export function pushPrevious<T>(list: readonly T[], item: T): T[] {
  return [item, ...list].slice(0, MAX_PREVIOUS_RESULTS);
}

/**
 * Bring back the entry at `index` as the current result. The result that was current
 * goes into its place in the list, so nothing is lost. An index outside the list
 * changes nothing.
 */
export function swapPrevious<T>(list: readonly T[], current: T | null, index: number): { current: T | null; list: T[] } {
  const picked = list[index];
  if (picked === undefined) return { current, list: [...list] };
  const rest = list.filter((_, i) => i !== index);
  return { current: picked, list: current === null ? rest : [...rest.slice(0, index), current, ...rest.slice(index)].slice(0, MAX_PREVIOUS_RESULTS) };
}
