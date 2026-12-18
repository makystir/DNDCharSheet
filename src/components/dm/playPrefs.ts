/**
 * Small per-device layout preferences of the Play page: which collapsible sections are open. Stored in localStorage on
 * this device only (not in the campaign), so a laptop and a phone can differ. Presentation only: no game rule here.
 */
import { useCallback, useState } from 'react';

const PREFIX = 'dm-play-open:';

export function readOpen(id: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(PREFIX + id);
    return raw === null ? fallback : raw === '1';
  } catch {
    return fallback;
  }
}

export function writeOpen(id: string, open: boolean): void {
  try {
    localStorage.setItem(PREFIX + id, open ? '1' : '0');
  } catch {
    // Storage may be full or blocked; the section still opens and closes for this visit.
  }
}

/** Open or closed state of one collapsible section, remembered on this device. */
export function usePersistedOpen(id: string, fallback: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpenState] = useState(() => readOpen(id, fallback));
  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      writeOpen(id, next);
    },
    [id],
  );
  return [open, setOpen];
}
