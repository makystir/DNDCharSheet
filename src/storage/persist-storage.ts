/**
 * Ask the browser to keep this app's storage from being evicted (UX report P4).
 *
 * Characters live only in the browser (IndexedDB). Safari (iOS/iPadOS) and
 * others can evict site data of sites that are not installed or persistent, so
 * after the first successful save we call `navigator.storage.persist()` once
 * per page load. The browser may grant or deny silently, or show a prompt
 * (Firefox); a denial is not an error. No game mechanics.
 *
 * NOTE: whether iOS grants this can only be confirmed on a real device
 * (flagged in the hand-check list).
 */
export type PersistOutcome = 'granted' | 'already' | 'denied' | 'unsupported';

let attempted = false;

export async function requestPersistentStorage(): Promise<PersistOutcome> {
  if (attempted) return 'already';
  attempted = true;
  if (typeof navigator === 'undefined' || !navigator.storage) return 'unsupported';
  const storage = navigator.storage;
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return 'already';
    if (typeof storage.persist !== 'function') return 'unsupported';
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Test hook: lets unit tests exercise the once-per-load guard. */
export function resetPersistAttemptForTests(): void {
  attempted = false;
}
