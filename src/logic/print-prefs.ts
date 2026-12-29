/**
 * Print preferences (C3): a per-device choice kept in localStorage, not on the character.
 * "Print the portrait" is off by default so a printout stays light on ink.
 */
export const PRINT_PORTRAIT_KEY = 'dnd-print-portrait';

/** Synchronously read whether the portrait should appear on the printout. */
export function getPrintPortrait(): boolean {
  try {
    return localStorage.getItem(PRINT_PORTRAIT_KEY) === '1';
  } catch {
    return false;
  }
}

/** Persist the choice. Safe in private-browsing / quota states. */
export function setPrintPortrait(on: boolean): void {
  try {
    localStorage.setItem(PRINT_PORTRAIT_KEY, on ? '1' : '0');
  } catch {
    // Ignore: the preference simply will not persist.
  }
}
