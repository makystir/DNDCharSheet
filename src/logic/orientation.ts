/**
 * One-time orientation cards: "Your sheet is ready" (player, after the creation wizard) and "Welcome to the DM side"
 * (Dungeon Master mode). A dismissal is stored on this device only, under its own key. It is not part of any
 * character, DM data, export or share link, so saved data and file formats are unchanged.
 */
export const SHEET_READY_DISMISSED_KEY = 'dnd-orientation-sheet-ready';
export const DM_WELCOME_DISMISSED_KEY = 'dnd-orientation-dm-welcome';

function isDismissed(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'dismissed';
  } catch {
    return false;
  }
}

function dismiss(key: string): void {
  try {
    localStorage.setItem(key, 'dismissed');
  } catch {
    // Private browsing or storage full: the card is hidden for this visit only.
  }
}

export const isSheetReadyDismissed = (): boolean => isDismissed(SHEET_READY_DISMISSED_KEY);
export const dismissSheetReady = (): void => dismiss(SHEET_READY_DISMISSED_KEY);
export const isDmWelcomeDismissed = (): boolean => isDismissed(DM_WELCOME_DISMISSED_KEY);
export const dismissDmWelcome = (): void => dismiss(DM_WELCOME_DISMISSED_KEY);

/** Bring every orientation card back (Settings > Show the welcome tips again). Only the dismissal flags are cleared. */
export function resetOrientationTips(): void {
  for (const key of [SHEET_READY_DISMISSED_KEY, DM_WELCOME_DISMISSED_KEY]) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Private browsing: nothing was stored, so there is nothing to clear.
    }
  }
}
