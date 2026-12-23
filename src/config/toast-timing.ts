/**
 * How long a toast stays on screen. App behaviour, not a rules matter.
 *
 * An Undo button must outlive the window in which the undo can still run, and a long message needs reading time,
 * so a toast with an action or a long message stays at least this long.
 */
export const UNDO_TIMEOUT_MS = 6000;

/** Messages longer than this many characters count as "long". */
export const LONG_TOAST_CHARS = 60;

/** The shortest time a toast with an Undo action or a long message stays visible. */
export const MIN_READABLE_TOAST_MS = UNDO_TIMEOUT_MS;

/** The time a toast stays visible: the requested duration, raised to the minimum for an action or a long message. */
export function toastDurationMs(requested: number, hasAction: boolean, message: string | null): number {
  const needsMinimum = hasAction || (message?.length ?? 0) > LONG_TOAST_CHARS;
  return needsMinimum ? Math.max(requested, MIN_READABLE_TOAST_MS) : requested;
}
